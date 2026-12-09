import {DIM, FOOT, LIMITS, bodyFrame, lerp3, solve, type Pose, type Side, type V3} from './rig';

type XY = readonly [number, number];
export type GroundTread = { min: XY; max: XY; z: number };
export type GroundFootfall = { xy: XY; yaw: number; t: readonly [number, number] };
export type GroundContactPlan = {
  floorZ: number;
  treads?: readonly GroundTread[];
  /** A flat locked sole throughout each closed stance interval; intervening time is swing. */
  stances: Record<Side, readonly GroundFootfall[]>;
  swingClearance?: number;
  /** Pitch in radians at mid-transfer, zero at heel/sole lock; optional, defaults to level. */
  swingPitch?: number;
  transferSeconds?: number;
  maxShift?: number;
  maxRise?: number;
  maxLean?: number;
};
type LockedStance = { begin: number; end: number; sole: V3; yaw: number };
type Swing = { ceiling: number };
type Track = { stances: LockedStance[]; swings: Swing[] };
type Prepared = {
  start: number; end: number; floorZ: number;
  tracks: Record<Side, Track>;
  clearance: number; pitch: number; transfer: number;
  maxShift: number; maxRise: number; maxLean: number;
};
type Foot = { ankle: V3; yaw: number; pitch: number; locked: boolean; load: number };
type Failure = { ok: false; reason: string };
export type GroundContactSample = Failure | {
  ok: true;
  pose: Pose; feet: Record<Side, Foot>; rootOffset: V3; supportWeights: Record<Side, number>;
};
const reject = (reason: string): Failure => ({ok: false, reason});
const sides = ['L', 'R'] as const;
const finite = (...n: number[]) => n.every(Number.isFinite);
const ease = (p: number) => {const t = Math.max(0, Math.min(1, p)); return t * t * (3 - 2 * t);};
const cap = (x: number, max: number) => Math.max(-max, Math.min(max, x));
const yawDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

type Box = { min: XY; max: XY };
const overlaps = (a: Box, b: Box) => a.min[0] <= b.max[0] && b.min[0] <= a.max[0] &&
  a.min[1] <= b.max[1] && b.min[1] <= a.max[1];
const contains = (a: Box, b: Box) => a.min[0] <= b.min[0] && a.min[1] <= b.min[1] &&
  a.max[0] >= b.max[0] && a.max[1] >= b.max[1];
const footprint = (xy: XY, yaw: number): Box => {
  const {f} = bodyFrame(yaw);
  const x = [xy[0] - f[0] * FOOT.heel, xy[0] + f[0] * FOOT.tip];
  const y = [xy[1] - f[1] * FOOT.heel, xy[1] + f[1] * FOOT.tip];
  return {min: [Math.min(...x), Math.min(...y)], max: [Math.max(...x), Math.max(...y)]};
};

/** Preflight for horizontal surfaces only. Conservative box tests may reject a usable diagonal stance. */
export function prepareGroundContact(plan: GroundContactPlan): Failure | {ok: true; plan: Prepared} {
  const {floorZ, treads = [], swingClearance: clearance = 1.5, swingPitch: pitch = 0,
    transferSeconds: transfer = 0.18, maxShift = 5, maxRise = 8, maxLean = 0.16} = plan;
  if (!finite(floorZ, clearance, pitch, transfer, maxShift, maxRise, maxLean) || clearance <= 0 ||
    transfer <= 0 || maxShift < 0 || maxRise < 0 || maxLean < 0 ||
    pitch < LIMITS.footPitch[0] || pitch > LIMITS.footPitch[1]) return reject('invalid contact settings');
  if (treads.some((r) => !finite(...r.min, ...r.max, r.z) || r.z < floorZ ||
    r.min[0] >= r.max[0] || r.min[1] >= r.max[1])) return reject('invalid tread; expected a level rectangle above floor');
  const tracks: Record<Side, Track> = {L: {stances: [], swings: []}, R: {stances: [], swings: []}};
  const top = (box: Box) => treads.reduce((z, r) => overlaps(box, r) ? Math.max(r.z, z) : z, floorZ);
  for (const side of sides) {
    const track = tracks[side];
    for (const {xy, yaw, t: [begin, end]} of plan.stances[side]) {
      const prior = track.stances[track.stances.length - 1];
      if (!finite(...xy, yaw, begin, end) || begin >= end || (prior && prior.end >= begin))
        return reject(`${side}: unordered, touching or empty stance intervals`);
      const box = footprint(xy, yaw);
      const z = top(box);
      if (z > floorZ && !treads.some((r) => r.z === z && contains(r, box)))
        return reject(`${side}: stance straddles a tread edge`);
      const sole: V3 = [xy[0], xy[1], z];
      track.stances.push({begin, end, sole, yaw});
      if (prior) {
        const [ax, ay] = prior.sole;
        const [bx, by] = sole;
        // Conservative bound for the entire rotating sole, including toe/heel pitch.
        const radius = Math.hypot(FOOT.tip, DIM.ankle);
        const box2: Box = {min: [Math.min(ax, bx) - radius, Math.min(ay, by) - radius],
          max: [Math.max(ax, bx) + radius, Math.max(ay, by) + radius]};
        const pitchDrop = FOOT.tip * Math.abs(Math.sin(pitch));
        track.swings.push({ceiling: top(box2) + clearance + pitchDrop});
      }
    }
    if (!track.stances.length) return reject(`${side}: missing stance track`);
  }
  const [l, r] = sides.map((side) => tracks[side].stances);
  const start = l[0].begin, end = l[l.length - 1].end;
  if (start !== r[0].begin || end !== r[r.length - 1].end) return reject('stance tracks must share start/end');
  const gaps = (s: LockedStance[]) => s.slice(1).map((next, i) => [s[i].end, next.begin]);
  if (gaps(l).some(([a, b]) => gaps(r).some(([c, d]) => a <= d && c <= b)))
    return reject('single-support mode prohibits overlapping or touching swing intervals');
  return {ok: true, plan: {start, end, floorZ, tracks, clearance, pitch, transfer, maxShift, maxRise, maxLean}};
}

function footAt(track: Track, plan: Prepared, t: number): Foot {
  const i = track.stances.findIndex((s) => t <= s.end);
  const next = track.stances[i];
  if (t >= next.begin) {
    const up = i > 0 ? ease((t - next.begin) / plan.transfer) : 1;
    const down = i < track.swings.length ? ease((next.end - t) / plan.transfer) : 1;
    return {ankle: [next.sole[0], next.sole[1], next.sole[2] + DIM.ankle],
      yaw: next.yaw, pitch: 0, locked: true, load: Math.min(up, down)};
  }
  const from = track.stances[i - 1];
  const p = (t - from.end) / (next.begin - from.end);
  const flight = ease((p - 0.25) / 0.5);
  const height = track.swings[i - 1].ceiling;
  const ankle = lerp3(from.sole, next.sole, flight);
  const lift = p < 0.25 ? ease(p / 0.25) : p > 0.75 ? ease((1 - p) / 0.25) : 1;
  ankle[2] += (height - ankle[2]) * lift + DIM.ankle;
  const turn = from.yaw + yawDelta(from.yaw, next.yaw) * flight;
  const pitch = plan.pitch * Math.sin(Math.PI * flight);
  return {ankle, yaw: turn, pitch, locked: false, load: 0};
}

/** Pure at any time. Returns a rejected sample rather than stretching, slipping or moving an unreachable anchor. */
export function sampleGroundContact(plan: Prepared, base: Pose, seconds: number): GroundContactSample {
  if (!finite(seconds, ...base.root, base.yaw, base.lean) || seconds < plan.start || seconds > plan.end)
    return reject('time outside authored range or non-finite pose');
  const feet = {L: footAt(plan.tracks.L, plan, seconds), R: footAt(plan.tracks.R, plan, seconds)};
  const total = feet.L.load + feet.R.load;
  if (total <= 0) return reject('no loaded support');
  const L = feet.L.load / total, R = feet.R.load / total;
  const support = lerp3(feet.L.ankle, feet.R.ankle, R);
  const dx = support[0] - base.root[0], dy = support[1] - base.root[1];
  const norm = Math.hypot(dx, dy), scale = norm > 0 ? Math.min(1, plan.maxShift / norm) : 0;
  const rootOffset: V3 = [dx * scale, dy * scale, cap(support[2] - DIM.ankle - plan.floorZ, plan.maxRise)];
  const f = bodyFrame(base.yaw).f;
  const leanDelta = cap((dx * f[0] + dy * f[1]) / DIM.torso, plan.maxLean);
  const pose: Pose = {...base, root: [base.root[0] + rootOffset[0], base.root[1] + rootOffset[1], base.root[2] + rootOffset[2]],
    lean: Math.max(LIMITS.lean[0], Math.min(LIMITS.lean[1], base.lean + leanDelta)),
    footL: feet.L.ankle, footR: feet.R.ankle, pitchL: feet.L.pitch, pitchR: feet.R.pitch,
    footYawL: feet.L.yaw, footYawR: feet.R.yaw, toeL: 0, toeR: 0};
  const solved = solve(pose);
  for (const side of sides) {
    const a = solved.ankle[side];
    const b = feet[side].ankle;
    if (!finite(...a) || !solved.reached[`leg${side}`] || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 1e-4)
      return reject(`${side}: ${feet[side].locked ? 'locked stance' : 'swing'} outside rig reach at ${seconds}s`);
  }
  return {ok: true, pose, feet, rootOffset, supportWeights: {L, R}};
}
