import {add, dot, HAND_POSES, len, lerp3, lerpFingers, mul, solve, sub, unit} from './rig';
import type {HandSkel, Pose, Side, Skel, V3} from './rig';

export type ProjectedPoint = readonly [number, number];
export type ActorProfile = {width: number; height: number};

/** Art-directed SCREEN silhouettes, not different 3D bone lengths. Never scale individual SVG body parts. */
export const FACELESS_PROFILES = {
  regular: {width: 1, height: 1},
  tall: {width: 0.87, height: 1.10},
  stocky: {width: 1.16, height: 0.92},
} as const satisfies Record<string, ActorProfile>;

export function profileSpace(profile: ActorProfile, fixedGround: ProjectedPoint) {
  const {width: sx, height: sy} = profile;
  const [x, y] = fixedGround;
  if (![sx, sy, x, y].every(Number.isFinite) || sx < 0.8 || sx > 1.2 || sy < 0.85 || sy > 1.15)
    throw new Error('Faceless actor profile must be a moderate finite affine transform');
  const tx = x * (1 - sx), ty = y * (1 - sy);
  return {
    transform: `matrix(${sx} 0 0 ${sy} ${tx} ${ty})`,
    project: ([a, b]: ProjectedPoint): ProjectedPoint => [x + (a - x) * sx, y + (b - y) * sy],
  };
}

export type PropFrame = {position: V3; yaw: number}; // yaw about +Z; degrees are not accepted here (radians only)
export type Grip = {
  point: V3; // prop-local location of the palm face, not the wrist
  forward: V3; // prop-local wrist → fingers direction
  palmNormal?: V3; // supplied contact-facing direction; rejected if the hand cannot align
};
export type PropBeat = 'lift' | 'insert' | 'rotate' | 'carry';
export type PropKey = {time: number; to: PropFrame; beat: PropBeat};
export type TwoHandSpec = {
  initial: PropFrame;
  grips: Record<Side, Grip>;
  reachAt: number;
  contactAt: number;
  reactAt: number;
  keys: readonly PropKey[];
  release?: {at: number; end: number};
};
type Planned = Omit<TwoHandSpec, 'initial' | 'grips' | 'keys' | 'release'> & {
  readonly initial: PropFrame;
  readonly grips: Readonly<Record<Side, Grip>>;
  readonly keys: readonly PropKey[];
  readonly release?: Readonly<{at: number; end: number}>;
};
type HandTargets = Record<Side, Grip>;

const SIDES = ['L', 'R'] as const;
const EPS = 1e-4; // kit units; this is a geometric anchor tolerance, not a visual review tolerance
const finiteVec = (p: V3) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const checkedVector = (v: V3) => finiteVec(v) && len(v) > EPS;
const phaseEase = (x: number) => {
  const q = Math.max(0, Math.min(1, x));
  return q ** 2 * (3 - 2 * q);
};
const rotate = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const copy = (p: V3): V3 => [...p];
const copyProp = (p: PropFrame): PropFrame => ({position: copy(p.position), yaw: p.yaw});
const copyGrip = (g: Grip): Grip => ({point: copy(g.point), forward: unit(g.forward), palmNormal: g.palmNormal && unit(g.palmNormal)});
const isProp = (p: PropFrame) => !!p && finiteVec(p.position) && Number.isFinite(p.yaw);

export function propPoint(frame: PropFrame, point: V3): V3 {
  return add(frame.position, rotate(point, frame.yaw));
}

function targetsAt(grips: Readonly<Record<Side, Grip>>, frame: PropFrame): HandTargets {
  const target = ({point,forward,palmNormal}:Grip): Grip => ({
    point: propPoint(frame, point), forward: rotate(forward, frame.yaw), palmNormal: palmNormal && rotate(palmNormal, frame.yaw),
  });
  return {L: target(grips.L), R: target(grips.R)};
}

/** Palm face midpoint, using the same palm extrusion in character.ts (surface +1.1 along the normal). */
export function palmContact(h: HandSkel): V3 {
  return add(add(h.wrist, mul(h.fwd, 3.5)), mul(h.n, 1.1));
}

function buildPose(base: Pose, goals: HandTargets, wrists: Record<Side, V3>, reach: number): Pose {
  return {
    ...base,
    handL: lerp3(base.handL, wrists.L, reach), handR: lerp3(base.handR, wrists.R, reach),
    aimL: reach > 0 ? {dir: goals.L.forward, k: reach} : base.aimL,
    aimR: reach > 0 ? {dir: goals.R.forward, k: reach} : base.aimR,
    fingersL: lerpFingers(base.fingersL, HAND_POSES.hold, reach),
    fingersR: lerpFingers(base.fingersR, HAND_POSES.hold, reach),
  };
}

function fitTwoHands(base: Pose, goals: HandTargets, reach: number, requireContact: boolean, t: number) {
  if (reach <= 0 && !requireContact) return solve(base);
  const estimate = (g: Grip) => sub(g.point, mul(g.forward, 3.5));
  const wrist = {L: estimate(goals.L), R: estimate(goals.R)};
  // Respect the original rig's wrist/arm limits and collision pushes. Never snap visible hands externally.
  const goalSkel = () => solve(buildPose(base, goals, wrist, 1));
  let skel = goalSkel();
  for (let i = 0; i < 14; i++) {
    const delta = {L: sub(goals.L.point, palmContact(skel.hand.L)), R: sub(goals.R.point, palmContact(skel.hand.R))};
    if (SIDES.every(side => len(delta[side]) < EPS / 2)) break;
    for (const side of SIDES) wrist[side] = add(wrist[side], delta[side]);
    skel = goalSkel();
  }
  if (requireContact) {
    for (const side of SIDES) {
      const h = skel.hand[side], g = goals[side];
      if (!skel.reached[side === 'L' ? 'armL' : 'armR'] || !finiteVec(palmContact(h)) || len(sub(palmContact(h), g.point)) > EPS)
        throw new Error(`Two-hand action: ${side} palm cannot reach its grip at ${t.toFixed(3)}s`);
      if (dot(h.fwd, g.forward) < 0.985 || (g.palmNormal && dot(h.n, g.palmNormal) < 0.985))
        throw new Error(`Two-hand action: ${side} grip orientation is incompatible at ${t.toFixed(3)}s`);
    }
    return skel;
  }
  // An actor may begin far from the prop; only the held interval claims contact. Relaxed rest is exact.
  return solve(reach > 0 ? buildPose(base, goals, wrist, reach) : base);
}

function check(spec: TwoHandSpec): Planned {
  const {reachAt, contactAt, reactAt, keys, release} = spec;
  if (![reachAt, contactAt, reactAt].every(Number.isFinite) || reachAt < 0 || !(reachAt < contactAt && contactAt <= reactAt))
    throw new Error('Two-hand action: require reachAt < contactAt <= reactAt');
  if (!isProp(spec.initial) || !Array.isArray(keys) || keys.length === 0)
    throw new Error('Two-hand action: provide a finite initial pose and at least one motion key');
  for (const side of SIDES) {
    const g = spec.grips?.[side];
    if (!g || !finiteVec(g.point) || !checkedVector(g.forward) ||
      (g.palmNormal !== undefined && (!checkedVector(g.palmNormal) || Math.abs(dot(unit(g.forward), unit(g.palmNormal))) > 0.05)))
      throw new Error(`Two-hand action: ${side} requires a finite point and compatible nonzero grip directions`);
  }
  if (len(sub(spec.grips.L.point, spec.grips.R.point)) < 7)
    throw new Error('Two-hand action: the two palm anchors are too close for this rig');
  let lastTime = reactAt;
  let previous = spec.initial;
  for (const k of keys) {
    if (!Number.isFinite(k.time) || k.time <= lastTime || !isProp(k.to) || !['lift', 'insert', 'rotate', 'carry'].includes(k.beat))
      throw new Error('Two-hand action: prop motion keys must be finite and ordered after reactAt');
    const movement = sub(k.to.position, previous.position), turn = Math.abs(angle(k.to.yaw - previous.yaw));
    if ((k.beat === 'lift' && !(movement[2] > EPS)) ||
        (k.beat === 'rotate' && (!(turn > EPS) || len(movement) > EPS)) ||
        (k.beat === 'insert' && (!(len(movement) > EPS) || turn > EPS)) ||
        (k.beat === 'carry' && !(len(movement) > EPS)))
      throw new Error(`Two-hand action: ${k.beat} key has incompatible motion`);
    lastTime = k.time;
    previous = k.to;
  }
  if (release && (![release.at, release.end].every(Number.isFinite) || release.at < lastTime || release.end <= release.at))
    throw new Error('Two-hand action: release must start after prop movement and end later');
  return {
    reachAt, contactAt, reactAt, release: release && {...release},
    initial: copyProp(spec.initial), keys: keys.map(k => ({...k, to: copyProp(k.to)})),
    grips: {L: copyGrip(spec.grips.L), R: copyGrip(spec.grips.R)},
  };
}

export type TwoHandState = {
  skeleton: Skel;
  prop: PropFrame;
  grips: HandTargets;
  contact: Readonly<Record<Side, boolean>>;
  stage: 'idle' | 'reach' | 'contact' | PropBeat | 'settled' | 'release';
};

/** Authored rigid grip choreography on the existing rig. Local grip pairs, planar yaw (no pitch/roll), real palm
 * anchors, independently evaluated per time. It does NOT infer grip sites, test mesh/finger/fixture collisions,
 * or solve for body path, footwork or placement depth: author those and inspect the occlusion at phone size. */
export function twoHandAction(spec: TwoHandSpec, actorAt: (t: number) => Pose) {
  const plan = check(spec);
  const end = plan.release?.end ?? plan.keys[plan.keys.length - 1].time;
  function sample(t: number): TwoHandState {
    if (!Number.isFinite(t)) throw new Error('Two-hand action: finite time required');
    let prop = copyProp(plan.initial), prev = plan.initial, from = plan.reactAt;
    let stage: TwoHandState['stage'] = t < plan.reachAt ? 'idle' : t < plan.contactAt ? 'reach' : 'contact';
    if (t >= plan.reactAt) {
      stage = 'settled';
      for (const k of plan.keys) {
        if (t < k.time) {
          const s = phaseEase((t - from) / (k.time - from));
          prop = {position: lerp3(prev.position, k.to.position, s), yaw: prev.yaw + angle(k.to.yaw - prev.yaw) * s};
          stage = t === plan.reactAt ? 'contact' : k.beat;
          break;
        }
        prop = copyProp(k.to); prev = k.to; from = k.time;
      }
    }
    const grips = targetsAt(plan.grips, prop);
    const held = t >= plan.contactAt && (!plan.release || t <= plan.release.at);
    const release = plan.release;
    let reach = phaseEase((t - plan.reachAt) / (plan.contactAt - plan.reachAt));
    if (release && t > release.at) {
      stage = t < release.end ? 'release' : 'settled';
      reach = 1 - phaseEase((t - release.at) / (release.end - release.at));
    }
    return {skeleton: fitTwoHands(actorAt(t), grips, reach, held, t), prop, grips, contact: {L: held, R: held}, stage};
  }

  /** Preflight actual render samples and exact choreography boundaries. Sparse probes do not prove continuous clearance. */
  function preflight(fps: number): void {
    if (!Number.isFinite(fps) || fps <= 0 || fps > 240) throw new Error('Two-hand action: fps must be in (0, 240]');
    const count = Math.ceil(end * fps);
    if (!Number.isSafeInteger(count) || count > 288_000) throw new Error('Two-hand action: preflight duration exceeds limit');
    for (const t of [plan.reachAt, plan.contactAt, plan.reactAt, ...plan.keys.map(k => k.time), end, ...(plan.release ? [plan.release.at] : [])])
      sample(t);
    for (let f = Math.floor(plan.reachAt * fps); f <= count; f++) sample(f / fps);
  }
  return {sample, preflight, end};
}
