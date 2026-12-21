import {anticipate, followThrough, SPRING_MECHANICAL} from './physics';

export type Point2 = readonly [number, number];
const unit = (t: number) => {
  if (!Number.isFinite(t) || t < 0 || t > 1) throw Error('Expected progress between zero and one');
  return t;
};
const blend = (a: number, b: number, q: number) => a + (b - a) * q;
const ramp = (t: number, a: number, b: number) => {
  const f = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return Math.max(0, Math.min(1, f * f * f * (10 + f * (-15 + 6 * f))));
};

// Corresponding vertices have the same meaning and winding in both drawings.
export function morphContour(before: readonly Point2[], after: readonly Point2[], progress: number) {
  const q = unit(progress);
  if (before.length < 3 || before.length !== after.length) throw Error('Need matching landmarks');
  return before.map(([x, y], i): Point2 => {
    const [u, v] = after[i];
    if (![x, y, u, v].every(Number.isFinite)) throw Error('Non-finite landmark');
    return [blend(x, u, q), blend(y, v, q)];
  });
}
export type ExplodedPart = {id: string; offset: Point2; from: number; until: number};
// Each part has one home. Scrub backwards to restore the same seats.
export function explodedView(parts: readonly ExplodedPart[], progress: number) {
  const q = unit(progress);
  const out: Record<string, Point2> = Object.create(null);
  for (const {
    id,
    offset: [x, y],
    from,
    until,
  } of parts) {
    if (
      !id ||
      out[id] ||
      ![x, y, from, until].every(Number.isFinite) ||
      from < 0 ||
      until > 1 ||
      until <= from
    )
      throw Error('Invalid exploded part ' + id);
    const a = ramp(q, from, until);
    out[id] = [x * a, y * a];
  }
  return out;
}

const parts: ExplodedPart[] = [
  {id: 'base', offset: [0, 115], from: 0, until: 0.42},
  {id: 'bridge', offset: [0, 82], from: 0.22, until: 0.63},
  {id: 'cap', offset: [0, -113], from: 0.36, until: 0.95},
  {id: 'spring', offset: [0, -47], from: 0.53, until: 1},
];
export const switchSize = {
  top: 255,
  cap: 75,
  stem: 268,
  seat: 538,
  bridge: 36,
  stroke: 100,
  terminal: 734,
  contactX: 154,
};
export const switchSeconds = 12;
const d = switchSize;
export function switchPose(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > switchSeconds)
    throw Error('Outside switch study');
  const t = seconds;
  const exploded = ramp(t, 2.9, 4.35) - ramp(t, 4.85, 6.3);
  const diagram = ramp(t, 6.55, 8);
  const offsets = explodedView(parts, exploded);
  const local = t < 6 ? t : t - 8;

  const travel = d.stroke * (ramp(local, 0.55, 1.3) - ramp(local, 1.93, 2.48));

  const gap = 40 * (1 - ramp(local, 0.25, 0.55) + ramp(local, 2.48, 2.8));
  const capY = d.top + travel + offsets.cap[1];
  const springTop = d.top + d.cap + travel + offsets.spring[1],
    springBottom = d.seat + offsets.spring[1];
  // Only the simplified drawing changes thickness. Keep both mating
  // faces attached throughout that transition.
  const plateHeight = blend(d.bridge, 10, diagram);
  const stemBottom = capY + d.cap + d.stem + d.bridge - plateHeight;
  const bridgeY = d.top + d.cap + d.stem + travel + offsets.bridge[1];

  const edge = bridgeY + d.bridge;
  const terminal = d.terminal + offsets.base[1];
  const closed = exploded === 0 && travel === d.stroke;
  // The hot filament cools after the contacts separate. This lag never delays
  // the electrical break or adds spring motion to a rigid attachment.
  const heat = local < 1.3 ? 0 : local <= 1.93 ? ramp(local, 1.3, 1.5) : 1 - ramp(local, 1.93, 2.48);
  const forceY = blend(capY, edge - 118, diagram) - gap + anticipate(local, 0.25, 0.24) * d.stroke;
  const arrow = 1 - ramp(t, 1.87, 1.93) + ramp(t, 7.72, 8) - ramp(t, 9.87, 9.93);
  // A critically damped meter movement continues after the circuit opens.
  const needle =
    followThrough(local - 1.93, SPRING_MECHANICAL) - followThrough(local - 1.3, SPRING_MECHANICAL);
  if (
    edge > terminal + 1e-6 ||
    springTop >= springBottom ||
    (exploded > 0 && travel !== 0) ||
    (closed && Math.abs(edge - terminal) > 1e-6)
  )
    throw Error('Invalid contact in switch');
  return {
    capY,
    stemBottom,
    springTop,
    springBottom,
    plateHeight,
    edge,
    terminal,
    forceY,
    arrow,
    needle,
    exploded,
    diagram,
    closed,
    heat,
    travel,
    base: offsets.base[1],
  };
}
