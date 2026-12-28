import type {SceneData} from './timeline';

// Monotone cubic interpolation through authored poses. Adjacent spans share
// velocity at every cue. A rigid object can never travel past either stop.
export function actionFrame(scene: SceneData, frame: number): number {
  const track = scene.motion;
  if (!track) return frame;
  const knots = track.knots;
  const last = knots.length - 1;
  if (frame <= 0) return 0;
  if (frame >= knots[last][0]) return knots[last][1];
  const i = knots.findIndex(([time]) => time > frame) - 1;
  const [a, start] = knots[i];
  const [b, end] = knots[i + 1];
  const slope = (j: number) => (knots[j + 1][1] - knots[j][1]) / (knots[j + 1][0] - knots[j][0]);
  const tangent = (j: number) => {
    if (j === 0 || j === last) return slope(j === 0 ? 0 : last - 1);
    const left = slope(j - 1),
      right = slope(j);
    return (2 * left * right) / (left + right);
  };
  const t = (frame - a) / (b - a);
  return (
    start +
    (end - start) * t * t * (3 - 2 * t) +
    (b - a) * t * (1 - t) * ((1 - t) * tangent(i) - t * tangent(i + 1))
  );
}

// Acceleration and braking occupy a fixed number of frames. A long walk
// therefore has a steady stride instead of barely moving at the first cue.
export function pacedTravel(frame: number, start: number, stop: number, ramp = 10) {
  const duration = stop - start;
  if (!(duration > 0 && ramp > 0)) throw new Error('Invalid travel interval');
  const r = Math.min(ramp, duration / 2);
  const x = Math.max(0, Math.min(frame - start, duration));
  const edge = Math.min(x, duration - x);
  const distance = (edge < r ? (edge * edge) / (2 * r) : edge - r / 2) / (duration - r);
  return x <= duration / 2 ? distance : 1 - distance;
}
