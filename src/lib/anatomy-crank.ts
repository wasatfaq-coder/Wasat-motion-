import type {BodyFrame, MechanicalJoint} from './motion';
import type {Point3} from './assembly';

export type DriveKind = 'rod' | 'yoke';
export const crank = {
  axisX: 400,
  axisY: 660,
  radius: 118,
  span: 428,
  shoe: 34,
  halfSlot: 161,
  rail: 90,
} as const;
const {radius: r, span: L, axisX: x, axisY: y, shoe, rail} = crank;

// Front elevation. Positive Y points down. Zero is upper dead centre.
// The two alternatives share an axle, an eccentric pin and vertical guides.
export function crankPose(kind: DriveKind, angle: number) {
  if (!Number.isFinite(angle) || !['rod', 'yoke'].includes(kind)) throw Error('Invalid drive state');
  const dx = r * Math.sin(angle);
  const pinY = y - r * Math.cos(angle);
  const rise = kind === 'rod' ? Math.sqrt(L * L - dx * dx) : L;
  const sliderY = pinY - rise;
  const tilt = kind === 'rod' ? -Math.atan2(dx, rise) : 0;
  const frame = (ox: number, oy: number, a = 0): BodyFrame => ({
    origin: [ox, oy, 0],
    x: [Math.cos(a), Math.sin(a), 0],
    y: [-Math.sin(a), Math.cos(a), 0],
    angle: a,
  });
  const bodies: Record<string, BodyFrame> = {
    stand: frame(x, y),
    wheel: frame(x, y, angle),
    slider: frame(x, sliderY),
    link: frame(x, sliderY, tilt),
  };
  if (kind === 'yoke') bodies.shoe = frame(x + dx, pinY);
  return {kind, angle, dx, pinY, sliderY, tilt, bodies};
}
export type CrankPose = ReturnType<typeof crankPose>;
const end = (part: string, anchor: Point3) => ({part, shape: part, anchor});
export function crankJoints(kind: DriveKind): MechanicalJoint[] {
  const joints: MechanicalJoint[] = [
    {kind: 'hinge', parent: end('stand', [0, 0, 0]), child: end('wheel', [0, 0, 0])},
    {
      kind: 'slide',
      axis: [0, 1, 0],
      min: 0,
      max: 2 * r,
      parent: end('stand', [rail, -L - r, 0]),
      child: end('slider', [rail, 0, 0]),
    },
    {
      kind: kind === 'rod' ? 'hinge' : 'fixed',
      parent: end('slider', [0, 0, 0]),
      child: end('link', [0, 0, 0]),
    },
    {
      kind: 'hinge',
      parent: end('wheel', [0, -r, 0]),
      child: kind === 'rod' ? end('link', [0, L, 0]) : end('shoe', [0, 0, 0]),
    },
  ];
  if (kind === 'yoke')
    joints.push({
      kind: 'slide',
      axis: [1, 0, 0],
      min: -r,
      max: r,
      parent: end('link', [0, L - shoe, 0]),
      child: end('shoe', [0, -shoe, 0]),
    });
  return joints;
}
