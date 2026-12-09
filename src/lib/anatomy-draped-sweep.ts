import * as K from "../vendor/anatomy/iso-kit";
import {add, cross, dot, len, lerp3, mul, sub, unit, type V3} from "./rig";

export type DrapedStation = {point: V3; radius: number; aspect?: number};

const EPS = 1e-7;
const LIGHT = unit([-0.48, -0.30, 0.83]);
const circles = new Map<number, readonly K.Flat[]>();

function ringSamples(sides: number): readonly K.Flat[] {
  let points = circles.get(sides);
  if (!points) {
    points = Array.from({length: sides}, (_, j) => {
      const angle = 2 * Math.PI * j / sides;
      return [Math.cos(angle), Math.sin(angle)];
    });
    circles.set(sides, points);
  }
  return points;
}

/** Round the fabric over a solved elbow/knee without moving the skeleton's endpoints. */
export function drapeStations(start: V3, joint: V3, end: V3, radii: readonly [number, number, number]): DrapedStation[] {
  const l0 = len(sub(joint, start));
  const l1 = len(sub(end, joint));
  const round = Math.min(l0, l1) * 0.23;
  if (round < EPS) return [{point: start, radius: radii[0]}, {point: end, radius: radii[2]}];
  const t0 = round / l0;
  const t1 = round / l1;
  const before = lerp3(joint, start, t0);
  const after = lerp3(joint, end, t1);
  const r0 = radii[1] + (radii[0] - radii[1]) * t0;
  const r1 = radii[1] + (radii[2] - radii[1]) * t1;
  return [
    {point: start, radius: radii[0]},
    ...[0, 0.25, 0.5, 0.75, 1].map((t) => ({
      point: lerp3(lerp3(before, joint, t), lerp3(joint, after, t), t),
      radius: (1 - t) ** 2 * r0 + 2 * t * (1 - t) * radii[1] + t ** 2 * r1,
    })),
    {point: end, radius: radii[2]},
  ];
}

const reject = (u: V3, t: V3) => sub(u, mul(t, dot(u, t)));
const leastParallel = (t: V3): V3 => {
  const [x, y, z] = t.map(Math.abs);
  return x! <= y! && x! <= z! ? [1, 0, 0] : y! <= z! ? [0, 1, 0] : [0, 0, 1];
};

/** One closed fabric shell projected with the Anatomy camera, not stacked 2D joint sleeves. */
export function drapedSweep(
  stations: readonly DrapedStation[],
  projection: K.Projection,
  referenceSide: V3,
  sides = 14,
  options: {buriedStart?: boolean; proximalOcclusion?: {rings: number; sdf: (point: V3) => number}} = {},
): K.SolidPaths {
  const clean = stations.filter((s, i) => i === 0 || len(sub(s.point, stations[i - 1]!.point)) > EPS);
  const shades = Array.from({length: K.SHADES}, () => "");
  if (clean.length < 2) return {fill: "", outline: "", crease: "", top: "", shades};
  const n = Number.isFinite(sides) ? Math.min(32, Math.max(6, Math.round(sides))) : 14;
  const samples = ringSamples(n);
  const vertices: V3[] = [];
  const flats: K.Flat[] = [];
  const c = K.cameraOf(projection);
  const project = ([x, y, z]: V3): K.Flat => [
    projection.origin[0] + (x * c.sinA - y * c.cosA) * c.k,
    projection.origin[1] + ((x * c.cosA + y * c.sinA) * c.sinE - z * c.cosE) * c.k,
  ];
  const view: V3 = [c.cosA * c.cosE, c.sinA * c.cosE, c.sinE];
  let side = referenceSide;
  for (let i = 0; i < clean.length; i++) {
    const {point, radius, aspect = 1} = clean[i]!;
    const prev = clean[i - 1]?.point;
    const next = clean[i + 1]?.point;
    const a = prev ? unit(sub(point, prev)) : undefined;
    const b = next ? unit(sub(next, point)) : undefined;
    let tangent = a && b ? unit(add(a, b)) : (a ?? b)!;
    if (len(tangent) < EPS) tangent = (a ?? b)!;
    let u = reject(side, tangent);
    if (len(u) < EPS) u = reject(leastParallel(tangent), tangent);
    side = unit(u);
    const v = cross(tangent, side);
    const r = Math.max(EPS, radius);
    for (const [x, y] of samples) {
      const p = add(point, add(mul(side, x * r), mul(v, y * r * Math.max(EPS, aspect))));
      vertices.push(p);
      flats.push(project(p));
    }
  }

  // Neighbouring visible faces contribute opposite half-edges; cancellation removes every internal ring/spoke.
  const edges = new Map<number, [number, number]>();
  let fill = "";
  function face(ids: number[]) {
    const p = vertices[ids[0]!]!;
    let normal: V3 = [0, 0, 0];
    for (let j = 1; j < ids.length - 1; j++) {
      normal = add(normal, cross(sub(vertices[ids[j]!]!, p), sub(vertices[ids[j + 1]!]!, p)));
    }
    if (dot(normal, view) <= EPS) return;
    const d = K.pathOf(ids.map((id) => flats[id]!), true);
    fill += d;
    const light = Math.max(0, Math.min(1, (dot(unit(normal), LIGHT) + 1) / 2));
    const shade = Math.min(K.SHADES - 1, Math.floor(light * K.SHADES));
    shades[shade] += d;
    for (let j = 0; j < ids.length; j++) {
      const a = ids[j]!;
      const b = ids[(j + 1) % ids.length]!;
      const reverse = b * vertices.length + a;
      if (!edges.delete(reverse)) edges.set(a * vertices.length + b, [a, b]);
    }
  }
  for (let i = 0; i < clean.length - 1; i++) {
    const a = i * n;
    const b = a + n;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      face([a + j, a + k, b + k, b + j]);
    }
  }
  face(Array.from({length: n}, (_, j) => n - 1 - j));
  face(Array.from({length: n}, (_, j) => vertices.length - n + j));

  const outgoing = new Map<number, number[]>();
  const localMask = options.proximalOcclusion;
  const hiddenDepth = localMask && vertices.slice(0, localMask.rings * n).map(localMask.sdf);
  for (let [a, b] of edges.values()) {
    // A sleeve's first ring lives inside the jacket. Its end cap is required for the
    // filled shape, but must never draw a visible transverse line over the chest.
    if (options.buriedStart && a < n && b < n) continue;
    // Clip the dark stroke at the physical chest/garment intersection;
    // buried shoulder edges must not look like loose scratches on the chest.
    const da = hiddenDepth?.[a] ?? 1;
    const db = hiddenDepth?.[b] ?? 1;
    if (da <= 0 && db <= 0) continue;
    if ((da <= 0) !== (db <= 0)) {
      const clipped = flats.push(project(lerp3(vertices[a]!, vertices[b]!, da / (da - db)))) - 1;
      if (da <= 0) a = clipped;
      else b = clipped;
    }
    const targets = outgoing.get(a);
    if (targets) targets.push(b);
    else outgoing.set(a, [b]);
  }
  let outline = "";
  // Open boundaries should start at the true endpoint, not halfway along the edge;
  // that's important when a ring is deliberately uninked.
  const entered = new Set([...outgoing.values()].flat());
  const starts = [...outgoing.keys()].sort((a, b) => Number(entered.has(a)) - Number(entered.has(b)));
  for (const a of starts) {
    const targets = outgoing.get(a)!;
    while (targets.length) {
      const line = [flats[a]!];
      let next = targets.pop()!;
      while (next !== a) {
        line.push(flats[next]!);
        const step = outgoing.get(next)?.pop();
        if (step === undefined) break;
        next = step;
      }
      outline += K.pathOf(line, next === a);
    }
  }
  return {fill, outline, crease: "", top: "", shades, seamless: true};
}
