import {add, cross, DIM, dot, len, lerp3, LIMITS, mul, solve, sub, unit} from './rig';
import type {FingerPose, Pose, Side, Skel, V3} from './rig';

export const MEDIAPIPE_REFERENCE_SCHEMA = 'wasat.mediapipe-reference.v1';
export type BodyPoint = readonly [number, number, number, number];
type HandReference = {readonly score:number; readonly points:readonly Readonly<V3>[]};
type BodyReference = Readonly<Record<string, BodyPoint>>;
type Hands = Readonly<Partial<Record<Side, HandReference>>>;
export type MediaPipeSample = {readonly tMs:number; readonly pose:BodyReference|null; readonly hands:Hands};
export type MediaPipeReference = {
  readonly schema:typeof MEDIAPIPE_REFERENCE_SCHEMA;
  readonly frames:readonly MediaPipeSample[];
};
type SampleOpts = {maxGapMs?:number; minVisibility?:number; minHandScore?:number};
export type RetargetOptions = SampleOpts & {
  phase:'free'|'authored-contact';
  fingerCurls?:boolean;
  ankleGuides?:boolean;
};
export type MediaPipeRetarget = {
  pose:Pose;
  skeleton:Skel;
  status:'tracked'|'authored-contact'|'outside-or-gap'|'low-confidence';
  trackedSides:readonly Side[];
  // Relative source coordinates divided by source torso length: for visual timing reference only.
  ankleGuides:Readonly<Partial<Record<Side, Readonly<V3>>>>;
};

const SIDES = ['L', 'R'] as const;
const BODIES = Array.from({length:22}, (_, i) => String(i + 11));
const ARM = {L:[11, 13, 15], R:[12, 14, 16]} as const;
const ANKLE = {L:27, R:28} as const;
const probability = (value:unknown):value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
const record = (value:unknown):value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const shape = (value:Record<string, unknown>, keys:readonly string[]) =>
  Object.keys(value).length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(value, k));
const tuple = (value:unknown, length:number):value is number[] => Array.isArray(value) &&
  value.length === length && Array.from(value).every(x => Number.isFinite(x));
const fail = (path:string):never => {throw new TypeError('Invalid MediaPipe reference: ' + path);};
const asFreeV3 = (p:readonly number[]):V3 => [p[0], p[1], p[2]];

/** Validate and copy this untrusted local JSON before passing it to the drawing rig. */
export function parseMediaPipeReference(value:unknown):MediaPipeReference {
  if (!record(value) || !shape(value, ['schema','frames']) || value.schema !== MEDIAPIPE_REFERENCE_SCHEMA ||
      !Array.isArray(value.frames) || value.frames.length === 0)
    return fail('expected a nonempty v1 frames array');
  let previous = -1;
  const frames = Array.from(value.frames, (raw:unknown, i):MediaPipeSample => {
    const path = `frames[${i}]`;
    if (!record(raw) || !shape(raw, ['tMs','pose','hands'])) return fail(path);
    const {tMs, pose, hands} = raw;
    if (typeof tMs !== 'number' || !Number.isSafeInteger(tMs) || tMs <= previous || (i === 0 && tMs !== 0))
      return fail(path + '.tMs must start at zero and strictly increase in integer milliseconds');
    previous = tMs;
    let body:null|BodyReference = null;
    if (pose !== null) {
      if (!record(pose) || !shape(pose, BODIES)) return fail(path + '.pose must contain exactly indices 11–32');
      body = Object.freeze(Object.fromEntries(BODIES.map(id => {
        const xyzv = pose[id];
        if (!tuple(xyzv, 4) || !probability(xyzv[3])) return fail(path + '.pose.' + id);
        return [id, Object.freeze([xyzv[0], xyzv[1], xyzv[2], xyzv[3]] as BodyPoint)];
      })));
    }
    if (!record(hands) || Object.keys(hands).some(key => key !== 'L' && key !== 'R') ||
      (body === null && Object.keys(hands).length)) return fail(path + '.hands');
    const handEntries = SIDES.filter(side => Object.prototype.hasOwnProperty.call(hands, side)).map(side => {
      const hand = hands[side];
      if (!record(hand) || !shape(hand, ['score','points']) || !probability(hand.score) ||
          !Array.isArray(hand.points) || hand.points.length !== 21) return fail(path + '.hands.' + side);
      const points = Array.from(hand.points, (point:unknown) => {
        if (!tuple(point, 3)) return fail(path + '.hands.' + side + '.points');
        return Object.freeze(asFreeV3(point));
      });
      return [side, Object.freeze({score:hand.score, points:Object.freeze(points)})];
    });
    return Object.freeze({tMs, pose:body, hands:Object.freeze(Object.fromEntries(handEntries))});
  });
  return Object.freeze({schema:MEDIAPIPE_REFERENCE_SCHEMA, frames:Object.freeze(frames)});
}

function settings({maxGapMs=100, minVisibility=.65, minHandScore=.70}:SampleOpts) {
  if (!Number.isFinite(maxGapMs) || maxGapMs <= 0 ||
      !probability(minVisibility) || !probability(minHandScore)) {
    throw new TypeError('Invalid MediaPipe gap or confidence thresholds');
  }
  return {maxGapMs, minVisibility, minHandScore};
}

/** Sample source-local time in milliseconds: never extrapolate or bridge missing observations. */
export function sampleMediaPipeReference(reference:MediaPipeReference, tMs:number, opts:SampleOpts = {}):MediaPipeSample|null {
  if (!Number.isFinite(tMs)) throw new TypeError('MediaPipe sample time must be finite');
  const {maxGapMs, minHandScore} = settings(opts);
  const frames = reference.frames;
  if (tMs < frames[0].tMs || tMs > frames[frames.length - 1].tMs) return null;
  let left = 0, right = frames.length - 1;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (frames[middle].tMs < tMs) left = middle + 1;
    else right = middle;
  }
  const hi = frames[left];
  if (hi.tMs === tMs) return hi;
  const lo = frames[left - 1];
  if (hi.tMs - lo.tMs > maxGapMs || !lo.pose || !hi.pose) return null;
  const k = (tMs - lo.tMs) / (hi.tMs - lo.tMs);
  const poseA = lo.pose, poseB = hi.pose;
  const pose = Object.fromEntries(BODIES.map(id => {
    const a = poseA[id], b = poseB[id];
    return [id, [...lerp3(asFreeV3(a), asFreeV3(b), k), Math.min(a[3], b[3])] as BodyPoint];
  }));
  const hands: Partial<Record<Side, HandReference>> = {};
  for (const side of SIDES) {
    const a = lo.hands[side], b = hi.hands[side];
    if (a && b && Math.min(a.score, b.score) >= minHandScore) {
      hands[side] = {
        score:Math.min(a.score, b.score),
        points:a.points.map((p, i) => lerp3(asFreeV3(p), asFreeV3(b.points[i]), k)),
      };
    }
  }
  return {tMs, pose, hands};
}

const midpoint = (a:V3, b:V3):V3 => mul(add(a, b), .5);
const direction = (v:V3):V3|null => Number.isFinite(len(v)) && len(v) > 1e-5 ? unit(v) : null;
const clamp = (x:number, lo:number, hi:number) => Math.min(hi, Math.max(lo, x));
type Basis = {forward:V3; left:V3; up:V3; origin:V3; scale:number};

function basis(origin:V3, upVector:V3, leftVector:V3):Basis|null {
  const up = direction(upVector), rawLeft = direction(leftVector);
  if (!up || !rawLeft || Math.abs(dot(up, rawLeft)) > .95) return null;
  const forward = unit(cross(rawLeft, up));
  const left = unit(cross(up, forward));
  return {origin, scale:len(upVector), forward, left, up};
}
const toLocal = (v:V3, b:Basis):V3 => [dot(v, b.forward), dot(v, b.left), dot(v, b.up)];
const fromLocal = (v:V3, b:Basis):V3 =>
  add(add(mul(b.forward, v[0]), mul(b.left, v[1])), mul(b.up, v[2]));

const fingersFrom = (hand:HandReference, fallback:FingerPose):FingerPose => {
  const curl:FingerPose['curl'] = [...fallback.curl];
  for (let finger = 0; finger < 5; finger++) {
    const i = 1 + finger * 4;
    const points = hand.points.slice(i, i + 4).map(asFreeV3);
    const first = direction(sub(points[1], points[0]));
    const middle = direction(sub(points[2], points[1]));
    const last = direction(sub(points[3], points[2]));
    if (!first || !middle || !last) continue;
    const bend = Math.acos(clamp(dot(first, middle), -1, 1)) + Math.acos(clamp(dot(middle, last), -1, 1));
    curl[finger] = clamp(bend / 2.75, 0, 1);
  }
  return {curl, spread:fallback.spread};
};

/**
 * Retarget free gestures only. Source axes are left/right anatomical IDs and
 * the orthonormal torso basis here (left = right shoulder to left shoulder,
 * up = hip midpoint to shoulder midpoint, forward = left × up in the
 * raw right-handed MediaPipe camera-oriented coordinates). The unmirrored
 * extractor boundary is assumed. The same F/L/U semantic axes are built
 * from the authored SVG rig (Z up, authored yaw/lean/twist preserved).
 * We retarget bone directions, not absolute scale, depth, camera path or contacts.
 */
export function retargetMediaPipeReference(
  reference:MediaPipeReference, authored:Pose, tMs:number, options:RetargetOptions,
):MediaPipeRetarget {
  const baseline = solve(authored);
  const fallback = (status:MediaPipeRetarget['status']):MediaPipeRetarget => ({
    pose:authored, skeleton:baseline, status, trackedSides:[], ankleGuides:{},
  });
  if (options.phase === 'authored-contact') return fallback('authored-contact');
  if (options.phase !== 'free') throw new TypeError('Explicit MediaPipe free or authored-contact phase required');
  const {minVisibility, minHandScore} = settings(options);
  const sample = sampleMediaPipeReference(reference, tMs, options);
  if (!sample) return fallback('outside-or-gap');
  const body = sample.pose;
  if (!body) return fallback('low-confidence');
  const trusted = (id:number):V3|null => body[id][3] >= minVisibility ? asFreeV3(body[id]) : null;
  const sl = trusted(11), sr = trusted(12), hl = trusted(23), hr = trusted(24);
  if (!sl || !sr || !hl || !hr) return fallback('low-confidence');
  const h = midpoint(hl, hr), s = midpoint(sl, sr);
  const source = basis(h, sub(s, h), sub(sl, sr));
  const twist = clamp(authored.twist, ...LIMITS.twist);
  const rigLeft = add(mul(baseline.l, Math.cos(twist)), mul(baseline.f, Math.sin(twist)));
  const target = basis(baseline.pelvis, baseline.axis, rigLeft);
  if (!source || !target) return fallback('low-confidence');

  const pose = {...authored};
  const trackedSides:Side[] = [];
  const ankleGuides:Partial<Record<Side,V3>> = {};
  for (const side of SIDES) {
    const ankle = options.ankleGuides ? trusted(ANKLE[side]) : null;
    if (ankle) ankleGuides[side] = mul(toLocal(sub(ankle, source.origin), source), 1 / source.scale);
    const [sh, el, wr] = ARM[side].map(trusted);
    if (!sh || !el || !wr) continue;
    const u = direction(sub(el, sh));
    const f = direction(sub(wr, el));
    if (!u || !f) continue;
    const kitUpper = mul(fromLocal(toLocal(u, source), target), DIM.upper);
    const kitFore = mul(fromLocal(toLocal(f, source), target), DIM.fore);
    const goal = add(add(baseline.shoulder[side], kitUpper), kitFore);
    // solve supplies clavicle limits/collision handling and the actual bend;
    // a source elbow direction influences the wrist goal, not an IK bypass.
    if (side === 'L') pose.handL = goal;
    else pose.handR = goal;
    const hand = options.fingerCurls ? sample.hands[side] : undefined;
    if (hand && hand.score >= minHandScore) {
      if (side === 'L') pose.fingersL = fingersFrom(hand, authored.fingersL);
      else pose.fingersR = fingersFrom(hand, authored.fingersR);
    }
    trackedSides.push(side);
  }
  if (!trackedSides.length) return {...fallback('low-confidence'), ankleGuides};
  return {pose, skeleton:solve(pose), status:'tracked', trackedSides, ankleGuides};
}
