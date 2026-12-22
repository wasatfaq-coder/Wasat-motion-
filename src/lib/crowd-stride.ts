// Side elevation of a distant walking figure. Match stream()'s 4.5 unit
// distance per cycle. The planted foot moves back at the travel speed.
// Forward swing starts and ends with the same velocity as the stance.
export const strideLength = 4.5;
const limb = 2.9;
export function crowdStride(step: number) {
  if (!Number.isFinite(step)) throw Error('Invalid walk phase');
  const phase = step - Math.floor(step);
  const a = phase < 0.5 ? 2 * phase : 2 * phase - 1;
  const half = strideLength / 4;
  const support = half * (1 - 2 * a);
  const rise = 16 * a * a * (1 - a) * (1 - a);
  const swing = -half - 2 * half * a + 4 * half * a * a * (3 - 2 * a);
  const pelvis = Math.sqrt((2 * limb) ** 2 - half ** 2) - 0.1 * (1 - rise);
  const feet = [0, 1].map((i) => {
    const planted = i === (phase < 0.5 ? 0 : 1);
    const x = planted ? support : swing;
    const z = planted ? 0 : 0.6 * rise;
    // Two equal segments. Pick the forward knee, including when passing
    // directly under the hip.
    const h = pelvis - z,
      d = Math.hypot(x, h);
    if (d > 2 * limb) throw Error('Unreachable ankle');
    const bend = Math.sqrt(limb * limb - (d * d) / 4);
    return {x, z, planted, kneeX: x / 2 + (bend * h) / d, kneeZ: (pelvis + z) / 2 + (bend * x) / d};
  });
  return {feet, bob: pelvis - 2 * limb};
}
