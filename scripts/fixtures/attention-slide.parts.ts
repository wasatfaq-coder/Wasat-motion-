// Topic adapter example. Verify the powered stroke alone, from the end of
// anticipation to the mechanical stop. Optical paths are not load-bearing.
import {ATTENTION_BLUEPRINT, attentionState, buildAttentionPrismMatrix} from '../../src/lib/ai-mechanisms';
import type {BlueprintSheet, Point3} from '../../src/lib/blueprint-sheet';
import type {TrajectoryDescriptor, TranslationGroup} from '../../src/lib/blueprint-contact-trajectory';

const frameAt = (phase: number) => 28 + 195 * phase;
export const pose = (phase: number) => buildAttentionPrismMatrix(frameAt(phase));
export const MECHANISM = pose(0).assembly;
export const stateSweep = {slide: (phase: number) => pose(phase).assembly};
const foot: Point3 = [-19.5, -12.5, 0.9];
const point = (phase: number): Point3 => [-14.25, attentionState(frameAt(phase)).queryY, 5.1];
const emitter = (phase: number): Point3 => [-14.25, point(phase)[1], 9.5];
const sheet: BlueprintSheet = {
  ...ATTENTION_BLUEPRINT,
  parts: [
    {id: 'foot-0', mount: 'ground', purpose: 'Опорная ножка', dimensions: [2.5, 2.5, 0.9]},
    {id: 'q-emitter', mount: 'q-carriage', purpose: 'Излучатель', dimensions: [2.7, 2.7, 1.8]},
    ...ATTENTION_BLUEPRINT.parts.map((p) => (p.id === 'plinth' ? {...p, mount: 'foot-0'} : p)),
  ],
  contacts: [
    ...ATTENTION_BLUEPRINT.contacts,
    {
      id: 'emitter',
      fromPart: 'q-emitter',
      toPart: 'q-carriage',
      fromPoint: emitter(0),
      toPoint: emitter(0),
      mode: 'seat',
      tolerance: 0.05,
    },
    {
      id: 'support',
      fromPart: 'plinth',
      toPart: 'foot-0',
      fromPoint: foot,
      toPoint: foot,
      mode: 'seat',
      tolerance: 0.05,
    },
    {
      id: 'travel',
      fromPart: 'q-carriage',
      toPart: 'q-bed',
      fromPoint: point(0),
      toPoint: point(0),
      mode: 'slide',
      tolerance: 0.05,
    },
  ],
};
const slide: TrajectoryDescriptor = {
  sheet,
  bindings: sheet.parts.map((p) => ({partId: p.id, solidName: MECHANISM.name + '.' + p.id})),
  pointsAt(phase, id) {
    const c = sheet.contacts.find((entry) => entry.id === id)!;
    if (id === 'emitter') return {fromPoint: emitter(phase), toPoint: emitter(phase)};
    return id === 'travel'
      ? {fromPoint: point(phase), toPoint: point(phase)}
      : {fromPoint: c.fromPoint, toPoint: c.toPoint};
  },
};
export const contactTrajectory = {slide};
export const motion: TranslationGroup[] = [
  {id: 'query', kind: 'translate', members: ['q-carriage', 'q-emitter'], guide: 'q-bed', vector: [0, 12, 0]},
];
