import {evaluateChoreography, evaluateMatchCut} from './anatomy-choreography';
import {cascadeConfig, cascadePose} from './anatomy-cascade';
import {cutawayConfig, cutawayFrameLayout, cutawayState} from './anatomy-cutaway';
import {compileSemanticTransition, semanticTransitionAt} from './anatomy-semantic-transition';
import {settle, layers} from './motion';
import {detailView, hinge} from './anatomy-art';
import {signalNetwork} from './anatomy-signal';
import {morphContour} from './anatomy-switch';
import {memoryWalkAt, routeScore, walkClocks} from './anatomy-memory-walk';
import {visiblePayoff} from './causalMotion';
import {boundedAnticipation, materialImpact, compliantFollower, compileTokenTransfer, compileConservedSplit,
  compileQueue, compileThreshold, compileFeedback} from './anatomy-explanatory-motion';
import {dyeRadius, dyeShare} from './techniques';
import {peel, pullOut, swap, zoomInto} from './transitions';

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

const commandNetwork = signalNetwork([[0, 0, 0], [12, 0, 0]], [
  {id: 'first', path: [[12, 0, 0], [12, 8, 0]], delay: 0},
  {id: 'second', path: [[12, 0, 0], [12, 0, 16]], delay: 6},
], 5, 1);
const transfer = compileTokenTransfer([
  {id: 'first', path: [[0, 0], [15, 0], [15, 20]], window: [6, 25]},
  {id: 'second', path: [[0, 5], [20, 5], [20, 20]], window: [28, 54]},
]);
const split = compileConservedSplit(100, [
  {id: 'left', share: 0.6, window: [5, 30]}, {id: 'right', share: 0.4, window: [20, 50]},
]);
const queue = compileQueue([
  {id: 'first', arrives: 3, serviceFrames: 15},
  {id: 'second', arrives: 9, serviceFrames: 12},
  {id: 'third', arrives: 13, serviceFrames: 17},
]);
const threshold = compileThreshold([{frame: 7, amount: 2}, {frame: 18, amount: 2}, {frame: 35, amount: 2}], 5, 18);
const feedback = compileFeedback({initial: 2, goal: 10, gain: 0.5, cycleFrames: 24, cycles: 4});

export const ANATOMY_TECHNIQUES = [
  {
    id: 'rigid-settle',
    purpose: 'A controlled mechanical travel to an exact rest/stop.',
    when: 'One bounded rigid-axis movement; dimensions and seats are known.',
    avoid: 'No anticipation or elastic overshoot at hard stops; no independent easing of rigidly attached parts.',
    implementation: 'src/lib/anatomy-choreography.ts',
    existingExample: 'src/samples/kit-probe/lib/forkGateMechanism.ts',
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
  {
    id: 'bounded-anticipation',
    purpose: 'A readable preparation before an action, using measured spare travel.',
    when: 'A reverse stroke has verified clearance and the result is a separate forward action.',
    avoid: 'No reverse preparation through a hard stop, and no independent preparation of mechanically coupled parts.',
    implementation: 'src/lib/anatomy-explanatory-motion.ts',
    verification: 'Counter-movement remains within the available clearance; exact target and rest after stop.',
    frames: 61, fps: 60,
    sample: (frame: number) => boundedAnticipation(frame, {start: 4, ready: 20, stop: 48, origin: 20,
      target: 60, lower: 12, upper: 60, preparation: 8}),
  },
  {
    id: 'elastic-contact-deformation',
    purpose: 'Make the impact of a compliant material readable without scaling away its substance.',
    when: 'A known elastic body touches a fixed surface; stylized deformation is legitimate.',
    avoid: 'Not for rigid components, and not a quantitative material simulation. A collision still needs actual geometry.',
    implementation: 'src/lib/anatomy-explanatory-motion.ts',
    verification: 'The bottom remains on the surface; compression begins only at contact, preserves affine volume, and restores dimensions.',
    frames: 61, fps: 60,
    sample: (frame: number) => materialImpact(frame, {material: 'elastic', contact: 15, recover: 35,
      height: 12, floor: 0, compression: 0.18}),
  },
  {
    id: 'compliant-lever-follow-through',
    purpose: 'Show delayed response with a grounded, independently compliant pivot.',
    when: 'A genuine independently responding lever can begin after the command reaches its end.',
    avoid: 'Not a delayed shaft rigidly fastened to another; do not claim a quantitative spring simulation.',
    implementation: 'src/lib/anatomy-explanatory-motion.ts',
    verification: 'Follower moves only after command and delay; arm length is preserved and the final angle is exact.',
    frames: 73, fps: 60,
    sample: (frame: number) => compliantFollower(frame, {command: [4, 25], lagFrames: 8, followEnd: 62,
      pin: [10, 15], radius: 5, initialAngle: 0, targetAngle: Math.PI / 3}),
  },
  {
    id: 'anchored-pivot-arc',
    purpose: 'Show a rigid articulated part swinging along its real arc around a fixed pin.',
    when: 'The hinge and local lever point are known; use the same transform for all points of that part.',
    avoid: 'A straight diagonal between poses would break the radius; collision and joint fit still require checking.',
    implementation: 'src/lib/anatomy-art.ts',
    verification: 'Two arm landmarks retain their relative distance and constant radii from the pivot.',
    frames: 61, fps: 60,
    sample: (frame: number) => {
      const pin = [20, 30] as const;
      const h = hinge(pin, 90 * settle(frame / 60));
      return {pin, inner: h.point([25, 30]), outer: h.point([40, 30])};
    },
  },
  {
    id: 'causal-detail-overlap',
    purpose: 'A main action leads separate secondary reactions rather than unrelated synchronized decoration.',
    when: 'Separate details can legitimately respond after the main event; set their authored lag.',
    avoid: 'No lag among rigidly attached parts, and do not use atmosphere as the action that proves a claim.',
    implementation: 'src/lib/motion.ts',
    verification: 'Three separate details start strictly after the main onset and reach exact endpoint values in order.',
    frames: 61, fps: 60,
    sample: (frame: number) => {
      const state = layers(frame, 5, {dur: 18, lag: 8});
      return {event: state.event, details: [state.response(0), state.response(1), state.response(2)]};
    },
  },
  {
    id: 'branched-command',
    purpose: 'A command reaches a real junction before branching toward distinct receivers.',
    when: 'Signal causality is known as explicit connected segments and receiver delays.',
    avoid: 'A digital command can fan out, but mass or energy quantities cannot be cloned with this model.',
    implementation: 'src/lib/anatomy-signal.ts',
    existingExample: 'src/samples/craft/SignalStudy.tsx',
    verification: 'Neither branch appears before its junction launch; each receiver changes only after path arrival.',
    frames: 61, fps: 60,
    sample: (frame: number) => commandNetwork.at(frame),
  },
  {
    id: 'same-landmarks-to-scheme',
    purpose: 'Simplify an existing object into a schematic by moving the same registered outline landmarks.',
    when: 'Correspondence, winding and intended simplification of the outline are authored.',
    avoid: 'Not a shared-meaning crossfade, not proof of physical shape change. Independently validate more complex contours.',
    implementation: 'src/lib/anatomy-switch.ts',
    existingExample: 'src/samples/craft/SwitchStudy.tsx',
    verification: 'One four-landmark convex contour at every frame; exact old/new outline endpoints.',
    frames: 61, fps: 60,
    sample: (frame: number) => morphContour([[0, 0], [26, 4], [22, 16], [4, 12]],
      [[0, 0], [24, 0], [24, 16], [0, 16]], settle(frame / 60)),
  },
  {
    id: 'context-pullout',
    purpose: 'Reconnect the shown detail to the whole object and then its surroundings.',
    when: 'A known close-up box is inside the known whole-object box; projection remains the same.',
    avoid: 'No cut to an unrelated asset or arbitrary squash of the physical part.',
    implementation: 'src/lib/transitions.ts',
    existingExample: 'src/samples/UniversalKitSample.tsx',
    verification: 'Starts at the detail, ends at overview; context appears continuously while zoom decreases.',
    frames: 61, fps: 60,
    sample: (frame: number) => pullOut([[1, 1, 0.5], [1, 1, 1]], [[0, 0, 0], [4, 3, 2]], frame / 60, {azimuth: 45}),
  },
  {
    id: 'anchored-inset',
    purpose: 'Magnify a known detail beside the stable overview with the same-world anchor and explicit locator.',
    when: 'All poses fit a fixed overview envelope, and the locator remains inside the close-up field.',
    avoid: 'Never use different artwork whose position is guessed; do not fit each moving pose separately.',
    implementation: 'src/lib/anatomy-art.ts',
    existingExample: 'src/samples/craft/CrankStudy.tsx',
    verification: 'Locator remains tied to the same point, overview moves before inset appears, inset focus and zoom stay stable.',
    frames: 61, fps: 60,
    sample: (frame: number) => detailView([0, 0, 100, 100], [60, 60], [65, 65], 18, frame / 60),
  },
  {
    id: 'same-object-camera-follow',
    purpose: 'Follow a registered object into a new framing, then show its next action.',
    when: 'Both views share the same world bounds for the tracked part; the camera settles before the next action.',
    avoid: 'No static camera-only beat; no pretending two unrelated objects are continuous.',
    implementation: 'src/lib/anatomy-explanation-score.ts',
    existingExample: 'src/samples/craft/TimeStudy.tsx',
    verification: 'The existing TimeStudy route holds the next action during its shared-hatch camera move, then reveals the bread tray.',
    frames: routeScore.totalFrames, fps: 60,
    sample: (frame: number) => routeScore.sample(frame),
  },
  {
    id: 'matched-elapsed-comparison',
    purpose: 'Compare two experiences on one equal elapsed-time basis, not by stretching their timelines.',
    when: 'The walks are intentionally same duration; the explanatory variable is a visible incidence, not the clock.',
    avoid: 'Neither clocks nor illustrative motions are evidence for a population-wide psychological claim.',
    implementation: 'src/lib/anatomy-memory-walk.ts',
    existingExample: 'src/samples/craft/TimeStudy.tsx',
    verification: 'Both clocks reach exactly six seconds and remain stopped, although their authored events differ.',
    frames: routeScore.totalFrames, fps: 60,
    sample: (frame: number) => walkClocks(frame / 60),
  },
  {
    id: 'evidence-replay',
    purpose: 'Revisit the exact past event instead of creating a vague replacement illustration.',
    when: 'The story explicitly returns to an authored earlier moment, preserving the original world and event time.',
    avoid: 'Never pass the replay as a new independent observation or a different result.',
    implementation: 'src/lib/anatomy-memory-walk.ts',
    existingExample: 'src/samples/craft/TimeStudy.tsx',
    verification: 'Every recalled pose reuses the same lived frame, with identical tray, hatch, head and walking state.',
    frames: routeScore.totalFrames, fps: 60,
    sample: (frame: number) => {
      const m = memoryWalkAt(frame);
      return {beat: m.scored.beat, livedFrame: m.livedFrame, hatch: m.hatch, tray: m.tray, look: m.look, walker: m.walker};
    },
  },
  {
    id: 'held-visible-payoff',
    purpose: 'Give an authored result enough time to read after its cause completes.',
    when: 'An observable state has a known trigger and payoff and the next event must wait for the result.',
    avoid: 'This cue by itself does not prove that the rendered result is visible or understood.',
    implementation: 'src/lib/causalMotion.ts',
    verification: 'No action before the cue, complete result at payoff, held state until its reading interval ends.',
    frames: 61, fps: 60,
    sample: (frame: number) => visiblePayoff(frame, {trigger: 10, payoff: 38, readUntil: 55}),
  },
  {
    id: 'conserved-token-transfer',
    purpose: 'Explain physical or information inventory by moving traceable tokens along declared routes.',
    when: 'Discrete units are conserved during transfer; each token has a persistent ID and one source/destination.',
    avoid: 'No cloned tokens, invisible teleportation or independent completion counter detached from token arrival.',
    implementation: 'src/lib/anatomy-explanatory-motion.ts',
    verification: 'Exactly two persistent tokens; routed position changes only in transit; completion stays at the destination.',
    frames: 61, fps: 60,
    sample: transfer,
  },
  {
    id: 'conserved-quantity-split',
    purpose: 'Explain a division of a measured whole with branch ownership and conservation.',
    when: 'A known total and authored fractions genuinely represent parts of that total.',
    avoid: 'No arbitrary percentages, no double-counted source and destination, not a physical flow simulation.',
    implementation: 'src/lib/anatomy-explanatory-motion.ts',
    verification: 'Source + in-flight + arrived equals the fixed total throughout, not merely at the end.',
    frames: 61, fps: 60,
    sample: split,
  },
  {
    id: 'one-capacity-fifo',
    purpose: 'Reveal a capacity bottleneck through visible arrival, waiting, service and completion.',
    when: 'A single service slot and known service durations describe the rule, with an explicit arrival order.',
    avoid: 'Do not equate FIFO with parallel processing or claim the authored durations are measurements.',
    implementation: 'src/lib/anatomy-explanatory-motion.ts',
    verification: 'At most one job is in service; no completion before arrival and full service; waiting persists until its turn.',
    frames: 61, fps: 60,
    sample: queue.sample,
  },
  {
    id: 'accumulation-threshold-actuator',
    purpose: 'Visualize a threshold by adding visible evidence and opening a gate only after the amount is reached.',
    when: 'The criterion and increments are supplied and the output is causally downstream.',
    avoid: 'A decorative gate is not proof of a real psychological threshold; ground the rule in the actual explanation.',
    implementation: 'src/lib/anatomy-explanatory-motion.ts',
    verification: 'Below threshold there is no progress; the result begins after the first crossing and reaches exactly one.',
    frames: 61, fps: 60,
    sample: threshold,
  },
  {
    id: 'bounded-negative-feedback',
    purpose: 'Explain a corrective cycle where observed error determines the next bounded correction.',
    when: 'An illustrative controller compares its measured state against a target, with an explicit lag.',
    avoid: 'Not a universal feedback law or PID controller; require factual values for real systems.',
    implementation: 'src/lib/anatomy-explanatory-motion.ts',
    verification: 'Measurement precedes correction each cycle; errors shrink monotonically without crossing the target.',
    frames: 109, fps: 60,
    sample: feedback.sample,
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
