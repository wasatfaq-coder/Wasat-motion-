import {evaluateChoreography, evaluateMatchCut} from './anatomy-choreography';
import {cascadeConfig, cascadePose} from './anatomy-cascade';
import {cutawayConfig, cutawayFrameLayout, cutawayState} from './anatomy-cutaway';
import {compileSemanticTransition, semanticTransitionAt} from './anatomy-semantic-transition';
import {settle} from './motion';
import {dyeRadius, dyeShare} from './techniques';
import {peel, swap, zoomInto} from './transitions';

/** Executable example catalogue, not a second renderer or a shot approval. */
type Entry = Readonly<{
  id: string;
  purpose: string;
  when: string;
  avoid: string;
  implementation: string;
  existingExample?: string;
  verification: string;
  frames: number;
  fps: 60;
  sample: (frame: number) => unknown;
}>;

const semanticPlan = compileSemanticTransition({
  before: [{id: 'columns', value: '8', x: 200, y: 800}, {id: 'rows', value: '3', x: 500, y: 800},
    {id: 'total', value: '24', x: 850, y: 800}],
  after: [{id: 'columns', value: '8', x: 200, y: 800}, {id: 'rows', value: '4', x: 500, y: 800},
    {id: 'total', value: '32', x: 850, y: 800}],
  start: 0.9, end: 2,
});

export const ANATOMY_TECHNIQUES = [
  {
    id: 'rigid-settle',
    purpose: 'A controlled mechanical travel to an exact rest/stop.',
    when: 'One bounded rigid-axis movement; dimensions and seats are known.',
    avoid: 'No anticipation or elastic overshoot at hard stops; no independent easing of rigidly attached parts.',
    implementation: 'src/lib/anatomy-choreography.ts',
    existingExample: 'src/projects/majority-why/lib/forkGateMechanism.ts',
    verification: 'Main starts at 0, is monotone and ends exactly at 1 without overshoot.',
    frames: 61, fps: 60,
    sample: (frame: number) => {
      const state = evaluateChoreography(frame, 0, 60, {fps: 60, anticipationFrames: 0, anticipationShare: 0, mainFrames: 48});
      return {main: state.main, anticipation: state.anticipation, phase: state.phase};
    },
  },
  {
    id: 'causal-signal-contact',
    purpose: 'Follow a signal to a physical actuator and show contact before secondary confirmation.',
    when: 'Known source, path, receiver and causal order.',
    avoid: 'A decorative pulse or proximity alone is not contact; preserve linked seats and never reveal confirmation early.',
    implementation: 'src/lib/anatomy-cascade.ts',
    existingExample: 'src/samples/craft/CascadeStudy.tsx',
    verification: 'No stroke before signal arrival; true clamp contact before interlock; no stamp before first contact.',
    frames: cascadeConfig.frames, fps: 60,
    sample: (frame: number) => {
      const p = cascadePose(frame);
      return {driveArrival: p.driveArrival, interlockArrival: p.interlockArrival, fraction: p.fraction,
        clampBottom: p.clampBottom, clamped: p.clamped, stampDepth: p.stampDepth,
        interlockEngaged: p.interlockEngaged, seats: p.seats};
    },
  },
  {
    id: 'explode-reassemble',
    purpose: 'Reveal a mechanism without losing the casing or its original mounting point.',
    when: 'Known parts, removable covers, and separation axes.',
    avoid: 'Do not explode welded or unknown parts as if they were real; no artificial gaps between rigidly coupled operating parts.',
    implementation: 'src/lib/anatomy-cutaway.ts',
    existingExample: 'src/samples/craft/CutawayStudy.tsx',
    verification: 'Seated start/end with identical offsets; separated covers lift only along the authored axes.',
    frames: cutawayConfig.frames, fps: 60,
    sample: (frame: number) => {
      const s = cutawayState(frame);
      return {seated: s.seated, groundZ: s.groundZ, lidOffset: s.lidOffset, shroudOffset: s.shroudOffset,
        turns: s.turns, lidOpen: s.lidOpen, cutOpen: s.cutOpen};
    },
  },
  {
    id: 'fixed-view-cut',
    purpose: 'Reveal a second spatial angle while preserving mechanical phase and world anchor.',
    when: 'A true view change clarifies the hidden face/contact.',
    avoid: 'Zoom/pan is not a view change; no dissolve between contradictory spatial phases.',
    implementation: 'src/lib/anatomy-cutaway.ts',
    existingExample: 'src/samples/craft/CutawayStudy.tsx',
    verification: 'Known 45° to 60° and return cuts; assertViewCutContinuity on each boundary in the selftest.',
    frames: cutawayConfig.frames, fps: 60,
    sample: (frame: number) => {
      const p = cutawayFrameLayout(frame);
      return {azimuth: p.state.azimuth, turns: p.state.turns, meshScreen: p.meshScreen, groundScreen: p.groundScreen};
    },
  },
  {
    id: 'detail-zoom',
    purpose: 'Lead the eye into one real detail while retaining context until the detail is located.',
    when: 'Detail lies inside the same known whole-object box and projection.',
    avoid: 'No unrelated diagram replacing the hero, nor using pan/zoom as proof of a real view-angle change.',
    implementation: 'src/lib/transitions.ts',
    existingExample: 'src/samples/UniversalKitSample.tsx',
    verification: 'Finite increasing zoom; context present at start, absent at final close-up; projection unchanged.',
    frames: 61, fps: 60,
    sample: (frame: number) => zoomInto([[0, 0, 0], [4, 3, 2]], [[1, 1, 0.5], [1, 1, 1]], frame / 60, {azimuth: 45}),
  },
  {
    id: 'sequential-peel',
    purpose: 'Remove one known covering layer at a time.',
    when: 'Registered layers can be separated in the declared order.',
    avoid: 'Do not stagger truly linked transmission parts or claim this proves physical clearances.',
    implementation: 'src/lib/transitions.ts',
    existingExample: 'src/samples/UniversalKitSample.tsx',
    verification: 'At most one of three ordered layers is in transit; completed layers remain removed.',
    frames: 61, fps: 60,
    sample: (frame: number) => peel(['cover', 'shield', 'panel'], frame / 60),
  },
  {
    id: 'semantic-term-update',
    purpose: 'Preserve the identity of unchanged terms while updating only a term changed by action.',
    when: 'A genuine calculation or measurable result changes (authored stable semantic IDs).',
    avoid: 'No matching by text resemblance or injecting labels in place of the underlying visible action.',
    implementation: 'src/lib/anatomy-semantic-transition.ts',
    existingExample: 'src/samples/AnatomySemanticTransitionSample.tsx',
    verification: 'The unchanged 8 remains fully visible; 24 becomes 32 under one stable ID.',
    frames: 151, fps: 60,
    sample: (frame: number) => semanticTransitionAt(semanticPlan, frame / 60),
  },
  {
    id: 'shared-anchor-match-cut',
    purpose: 'Pass a single tracked silhouette between two artwork versions at shared geometry.',
    when: 'Both versions represent the same object and share an aligned interpolated rectangle.',
    avoid: 'Not an arbitrary shape morph; both drawings must align to the shared geometry and be visually reviewed.',
    implementation: 'src/lib/anatomy-choreography.ts',
    verification: 'One fully opaque owner at every frame; interpolated center and dimensions stay continuous.',
    frames: 61, fps: 60,
    sample: (frame: number) => evaluateMatchCut({cx: 540, cy: 960, w: 200, h: 160, rx: 12},
      {cx: 546, cy: 964, w: 210, h: 168, rx: 16}, frame / 60),
  },
  {
    id: 'exclusive-meaning-handover',
    purpose: 'Change between mutually exclusive meanings without ghosted old/new overlays.',
    when: 'Two different meanings share one screen location and cannot be visible simultaneously.',
    avoid: 'Not a same-object spatial match cut. Keep the hero anchored elsewhere if comprehension depends on continuity.',
    implementation: 'src/lib/transitions.ts',
    verification: 'Outgoing and incoming opacity never overlap; exact endpoints.',
    frames: 61, fps: 60,
    sample: (frame: number) => swap(frame / 60),
  },
  {
    id: 'distance-front',
    purpose: 'Show an advancing influence as a spatially localized front instead of a global fade.',
    when: 'The represented influence genuinely propagates outwards by distance in this model.',
    avoid: 'For routed signals use a network, not distance across disconnected parts; a front is not literal proof of a physical law.',
    implementation: 'src/lib/techniques.ts',
    verification: 'Near sample changes before the farther sample; all samples fully active at endpoint.',
    frames: 61, fps: 60,
    sample: (frame: number) => {
      const radius = dyeRadius(settle(frame / 60), 10, 4);
      return {near: dyeShare([2, 0, 0], [0, 0, 0], radius, 4), far: dyeShare([10, 0, 0], [0, 0, 0], radius, 4)};
    },
  },
] as const satisfies readonly Entry[];

export type AnatomyTechniqueId = (typeof ANATOMY_TECHNIQUES)[number]['id'];

export function anatomyTechniqueById(id: string) {
  const technique = ANATOMY_TECHNIQUES.find((item) => item.id === id);
  if (!technique) throw new Error('Unknown Anatomy technique: ' + id);
  return technique;
}

/** State probe for a catalogue example, not acceptance evidence for a new scene. */
export function sampleAnatomyTechnique(id: string, frame: number) {
  const technique = anatomyTechniqueById(id);
  if (!Number.isInteger(frame) || frame < 0 || frame >= technique.frames) {
    throw new Error('Frame outside Anatomy technique example: ' + id + '/' + frame);
  }
  return technique.sample(frame);
}
