import {sdf} from '../../src/vendor/anatomy/audit.mjs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {tsImport} from 'tsx/esm/api';

const vector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
const norm = (v) => Math.hypot(...v);
const turnDelta = (a,b) => Math.atan2(Math.sin(a-b),Math.cos(a-b));
const epsilon = 1e-6;
const unit = (v) => vector(v) && Math.abs(norm(v) - 1) < epsilon;
const world = (b, v) => b.origin.map((x, i) => x + b.x[i] * v[0] + b.y[i] * v[1] + b.z[i] * v[2]);
const local = (b, v) => [dot(v, b.x), dot(v, b.y), dot(v, b.z)];
const rows = (x) => (Array.isArray(x) ? x : []);

// Body frames are in kit space, before projection. A mount must be seated in
// the actual solids used by the renderer, even for an allowed collision pair.
function sampleEnd(end, pose) {
  const b = pose.bodies?.[end.part];
  if (
    !vector(b?.origin) ||
    !unit(b.x) ||
    !unit(b.y) ||
    Math.abs(dot(b.x, b.y)) > epsilon ||
    !vector(end.anchor) ||
    !end.shape
  )
    throw Error('missing or non-rigid frame for ' + end.part);
  const basis = {...b, z: cross(b.x, b.y)};
  const at = world(basis, end.anchor);
  const shapes = [
    ...rows(pose.assembly?.R?.solids).filter((s) => s.name === end.shape),
    ...rows(pose.extra)
      .filter((d) => d.name === end.shape || d.name.startsWith(end.shape + ':'))
      .flatMap((d) => rows(d.shapes)),
  ];
  const seated = (p) =>
    shapes.some((s) => {
      const d = sdf(s, p);
      return Number.isFinite(d) && d <= epsilon;
    });
  if (!seated(at)) throw Error('anchor off solid ' + end.shape);
  return {...basis, at, seated};
}

// Fixed-centre external gears. Check the actual axes as well as unwrapped angles.
const angleMatches = (start, body, angle) =>
  Math.abs(dot(start, body.x) - Math.cos(body.angle - angle)) <= epsilon &&
  Math.abs(dot(cross(start, body.x), body.z) - Math.sin(body.angle - angle)) <= epsilon;

export function jointTracker(joints) {
  const initial = new Map();
  return (pose) => {
    for (const j of joints) {
      try {
        if (
          !j.child.part ||
          !j.parent.part ||
          j.child.part === j.parent.part ||
          j.child.shape === j.parent.shape
        )
          throw Error('expected two distinct bodies and solids');
        const a = sampleEnd(j.parent, pose),
          b = sampleEnd(j.child, pose);
        const delta = local(a, minus(b.at, a.at));
        const basis = [...local(a, b.x), ...local(a, b.y)];
        if (!initial.has(j))
          initial.set(j, {
            basis,
            line: minus(b.at, a.at),
            angleA: a.angle,
            angleB: b.angle,
            xA: [...a.x],
            xB: [...b.x],
            z: a.z,
            screwHeight: local(a, minus(b.origin,a.origin))[2],
            screwPrevious: Math.atan2(basis[1],basis[0]),
            screwTurns: 0,
          });
        const first = initial.get(j);
        if (j.kind === 'mesh') {
          const [r, s] = j.radii;
          if (
            ![r, s, a.angle, b.angle].every(Number.isFinite) ||
            r <= 0 ||
            s <= 0 ||
            Math.abs(norm(delta) - r - s) > epsilon ||
            norm(minus(first.line, minus(b.at, a.at))) > epsilon ||
            norm(minus(first.z, a.z)) > epsilon ||
            !angleMatches(first.xA, a, first.angleA) ||
            !angleMatches(first.xB, b, first.angleB) ||
            Math.abs(delta[2]) > epsilon ||
            norm(minus(a.z, b.z)) > epsilon ||
            Math.abs((a.angle - first.angleA) * r + (b.angle - first.angleB) * s) > epsilon
          )
            throw Error('gear spacing, axes or rolling ratio');
        } else if (j.kind === 'screw') {
          // A separate frame-level witness complements the actual
          // shaft/bore, rigid geometry and full travel proof in the ordered
          // craft trajectory. Do not infer a physical thread from a frame.
          const q = local(a, minus(b.origin,a.origin));
          const angle = Math.atan2(basis[1],basis[0]);
          const increment = turnDelta(angle,first.screwPrevious);
          if (!Number.isFinite(j.lead) || Math.abs(j.lead)<.001 ||
              ![j.min,j.max].every(Number.isFinite) || j.min>=j.max || j.min>0 || j.max<0 ||
              norm(minus(a.z,b.z))>epsilon || Math.hypot(q[0],q[1])>epsilon ||
              Math.abs(increment)>=Math.PI-epsilon)
            throw Error('screw lead, coaxial frames, bounded travel or ambiguous half-turn');
          first.screwTurns+=increment;
          first.screwPrevious=angle;
          const relativeHeight=q[2]-first.screwHeight;
          if(relativeHeight<j.min-epsilon||relativeHeight>j.max+epsilon||
              Math.abs(relativeHeight-j.lead*first.screwTurns/(2*Math.PI))>epsilon)
            throw Error('screw advance disagrees with visible rotation, signed lead or travel stops');
        } else if (j.kind === 'slide') {
          const d = dot(delta, j.axis);
          if (
            !unit(j.axis) ||
            ![j.min, j.max].every(Number.isFinite) ||
            j.min >= j.max ||
            d < j.min - epsilon ||
            d > j.max + epsilon ||
            norm(cross(delta, j.axis)) > epsilon ||
            !a.seated(b.at)
          )
            throw Error('off guide or beyond travel');
        } else if (j.kind === 'fixed' || j.kind === 'hinge') {
          if (norm(delta) > epsilon) throw Error('open joint');
          if (j.kind === 'hinge' && norm(minus(a.z, b.z)) > epsilon) throw Error('hinge axis tilted');
        } else throw Error('unsupported joint');
        if (['fixed', 'slide'].includes(j.kind) && norm(minus(basis, first.basis)) > epsilon)
          throw Error('unexpected relative rotation');
      } catch (e) {
        throw Error((j?.child?.part ?? '?') + ' / ' + (j?.parent?.part ?? '?') + ' — ' + e.message);
      }
    }
  };
}

const id = (p) => p.layer + '/' + p.part;
const kinds = {fixed: 'fixed', seated: 'fixed', slide: 'slide', hinge: 'hinge', mesh: 'mesh', drive: 'drive'};
export async function mechanicalProblems({register, timeline, manifest, slug, load}) {
  const errors = [];
  let specs;
  for (const shot of rows(timeline?.scenes)) {
    const s = register?.scenes?.[shot.id];
    const parts = rows(s?.constructionDetail?.parts);
    const mechanical =
      s?.mode === 'mechanism' ||
      s?.mechanism ||
      rows(s?.visualLayers).some((l) => l.kind === 'mechanism') ||
      rows(manifest?.scenes).some((c) => c.id === shot.id && c.action?.kind === 'actuate');
    const required = parts.filter(
      (p) =>
        Object.hasOwn(kinds, p.mount?.relation) &&
        (mechanical || ['slide', 'hinge', 'mesh', 'drive'].includes(p.mount.relation) || p.dynamic === true),
    );
    if (!mechanical && !required.length) continue;
    const fail = (msg) => errors.push(shot.id + ': ' + msg);
    if (!required.length) {
      fail('no mechanical mounts in constructionDetail');
      continue;
    }
    try {
      specs ??= load
        ? await load()
        : (
            await tsImport(
              pathToFileURL(resolve('src/projects', slug, 'scenes.motion.ts')).href,
              import.meta.url,
            )
          ).MOTION;
      const matches = rows(specs).filter((v) => v.id === shot.id);
      const spec = matches[0];
      if (
        matches.length !== 1 ||
        !Number.isSafeInteger(spec.frames) ||
        spec.frames < 1 ||
        spec.frames !== shot.durationInFrames ||
        spec.fps !== timeline.fps
      )
        throw Error('need one matching MOTION spec with the full scene duration and fps');
      const inventory = new Map(parts.map((p) => [id(p), p]));
      const verifyBinding = (end) => {
        const item = inventory.get(end.part);
        if (!item) throw Error('missing part ' + end.part);
        const names = rows(item.modelParts);
        if (names.length && !names.some((n) => end.shape === n || end.shape.endsWith('.' + n)))
          throw Error('unregistered solid ' + end.shape + ' for ' + end.part);
      };
      for (const p of required) {
        const mount = p.mount,
          kind = kinds[mount.relation];
        const found = rows(spec.joints).filter(
          (j) =>
            j.child?.part === id(p) &&
            j.parent?.part === mount.target &&
            (kind === 'drive' || kind === j.kind),
        );
        if (found.length !== 1) throw Error('missing or duplicate joint for ' + id(p) + ' → ' + mount.target);
        verifyBinding(found[0].parent);
        verifyBinding(found[0].child);
      }
      const track = jointTracker(spec.joints);
      const moving = required.filter((p) => p.dynamic === true).map(id);
      const start = new Map(),
        changed = new Set();
      for (let f = 0; f < spec.frames; f++) {
        try {
          const pose = spec.pose(f);
          track(pose);
          for (const name of moving) {
            const b = pose.bodies[name],
              values = [...b.origin, ...b.x, ...b.y];
            if (f === 0) start.set(name, values);
            else if (norm(minus(values, start.get(name))) > epsilon) changed.add(name);
          }
        } catch (e) {
          throw Error('frame ' + f + ' (timeline ' + (shot.from + f) + ') ' + e.message);
        }
      }
      for (const name of moving) if (!changed.has(name)) fail('stationary dynamic part ' + name);
    } catch (e) {
      fail(e.message);
    }
  }
  return errors;
}
