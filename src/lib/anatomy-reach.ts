import {add, mul, type Pose, type Side, type V3} from './rig';

// Give the wrist clearance around a hip or an obstacle before solving IK. The peak
// offset is in world units. The hand rejoins the original approach with zero extra velocity.
export function reachAround(pose: Pose, side: Side, progress: number, offset: V3, rejoin: number): Pose {
  if (![...offset, progress, rejoin].every(Number.isFinite) || rejoin <= 0 || rejoin > 1)
    throw Error('Invalid reach arc');
  if (progress <= 0 || progress >= rejoin) return pose;
  const t = progress / rejoin;
  const weight = 6.75 * t * (1 - t) ** 2; // maximum 1 at t = 1/3
  const hand = side === 'L' ? 'handL' : 'handR';
  return {...pose, [hand]: add(pose[hand], mul(offset, weight))};
}
