import {Assembly} from '../../../lib/assembly';
import {anatomyProjection} from '../../../lib/anatomy';
import {actionFrame} from '../../../lib/action-clock';
import type {MotionSpec} from '../../../lib/motion';
import type {SceneData} from '../../../lib/timeline';
import timeline from '../data/timeline.json';

export {actionFrame, pacedTravel} from '../../../lib/action-clock';

export const comparisonCards = (frame: number) => [88, 562].map((x, i) => {
  const p = Math.min(1, Math.max(0, (frame - 12 - i * 16) / 40));
  return {name: i ? 'pressure' : 'information', x, y: 835 + 42 * (1 - p), w: 430, h: 515, opacity: p * p * (3 - 2 * p)};
});

const comparison = timeline.scenes.find(s => s.id === 'scene-04') as unknown as SceneData;
const panel = new Assembly('comparison', anatomyProjection(1), {role: 'mechanism', detail: 'schematic'});
export const MOTION: MotionSpec[] = [{
  id: comparison.id, frames: comparison.durationInFrames, fps: timeline.fps, loop: false,
  pose: local => ({
    cam: {focus: [0, 0], zoom: 1}, rect: {x0: 64, x1: 1016, y0: 540, y1: 1440},
    unit: 1, assembly: panel, extra: [], arrows: [], keep: [],
    plates: comparisonCards(actionFrame(comparison, local)),
  }),
}];
