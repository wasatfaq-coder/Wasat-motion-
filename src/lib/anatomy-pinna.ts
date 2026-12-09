import {add, cross, DIM, dot, mul, sub, unit, type V3} from './rig';

export type PinnaPoint = [forward: number, up: number];
export type Pinna = {
  center: V3;
  normal: V3;
  up: V3;
  forward: V3;
  /** Contour and crease points in the same pinna-local coordinate system. */
  contour: PinnaPoint[];
  creases: PinnaPoint[][];
  /** Total depth; renderer should extrude about the center, not entirely above it. */
  thickness: number;
};

// A broad upper helix, taper into the lobule, and a small notch below the tragus.
// Positive local x faces forward on both sides of the head.
const OUTLINE: readonly PinnaPoint[] = [
  [-0.17, 1.37], [0.14, 1.31], [0.37, 1.15], [0.49, 0.9], [0.5, 0.63],
  [0.43, 0.37], [0.43, 0.19], [0.56, 0.06], [0.54, -0.13], [0.37, -0.23],
  [0.32, -0.39], [0.38, -0.59], [0.33, -0.91], [0.16, -1.17], [-0.08, -1.29],
  [-0.29, -1.24], [-0.46, -1.04], [-0.57, -0.78], [-0.69, -0.45], [-0.78, -0.08],
  [-0.82, 0.29], [-0.79, 0.64], [-0.68, 0.95], [-0.48, 1.2], [-0.33, 1.32],
];

const RELIEF: readonly (readonly PinnaPoint[])[] = [
  // Helix folds inward toward the concha; the lobe has no cartilage lines.
  [[0.24, 0.84], [0.11, 1.05], [-0.1, 1.13], [-0.34, 1.03], [-0.49, 0.82],
    [-0.56, 0.53], [-0.55, 0.23], [-0.5, -0.05], [-0.39, -0.34], [-0.27, -0.58]],
  // Antihelix and conchal bowl below it.
  [[0.15, 0.56], [-0.06, 0.74], [-0.27, 0.64], [-0.31, 0.44], [-0.19, 0.25],
    [-0.06, 0.1], [-0.13, -0.12], [-0.16, -0.3], [0, -0.46], [0.19, -0.4]],
  // Short tragus mark, not an open circular hole or a dark bolt.
  [[0.32, 0.11], [0.21, 0.02], [0.23, -0.12]],
];

/** Ear attachment follows the solved head frame. Flex is optional, bounded and in radians. */
export function pedestrianPinna(head: V3, headUp: V3, headFwd: V3, side: -1 | 1, flex = 0): Pinna {
  const vertical = unit(headUp);
  const front = unit(sub(headFwd, mul(vertical, dot(headFwd, vertical))));
  const lateral = mul(unit(cross(vertical, front)), side);
  // Slight anatomical splay around a fixed attachment; no independent flapping.
  const yaw = 0.26 + Math.max(-0.045, Math.min(0.045, Number.isFinite(flex) ? flex : 0));
  const normal = add(mul(lateral, Math.cos(yaw)), mul(front, -Math.sin(yaw)));
  const forward = add(mul(front, Math.cos(yaw)), mul(lateral, Math.sin(yaw)));
  // The ear leans posteriorly at the top and lies below the head's equator.
  const tilt = 0.14;
  const up = add(mul(vertical, Math.cos(tilt)), mul(forward, -Math.sin(tilt)));
  const tangent = add(mul(forward, Math.cos(tilt)), mul(vertical, Math.sin(tilt)));
  // Keep the root embedded beneath the skin but the outer helix proud of
  // the head/hair in the same three-quarter camera used for the walk.
  const center=add(add(add(head,mul(lateral,DIM.head-.08)),mul(front,-.22)),mul(vertical,-.50));
  const shape=([x,y]:PinnaPoint):PinnaPoint=>[x*1.24,y*1.13];
  return {
    center, normal, up, forward: tangent,
    thickness:.93,
    contour:OUTLINE.map(shape),
    creases:RELIEF.map(curve=>curve.map(shape)),
  };
}
