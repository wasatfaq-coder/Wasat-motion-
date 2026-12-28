import {anticipate, followThrough, spring, SPRING_MECHANICAL} from './physics';
import {cascade, lerp, snap} from './motion';

/**
 * Unified choreography, Match Cut, view-cut verification, and Anatomy plate mapping
 * for Wasat Motion production scenes. Pure TypeScript (no React/DOM), deterministic per frame.
 */

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export interface ChoreographyOptions {
  /** FPS of the composition (default 60). */
  fps?: number;
  /** Frames of counter-movement anticipation before the primary action starts. */
  anticipationFrames?: number;
  /** Amplitude of the anticipation counter-movement as a share of travel (e.g. 0.06). */
  anticipationShare?: number;
  /** Duration in frames of the primary mechanical spring move. */
  mainFrames?: number;
  /** Lag in frames before secondary response triggers. */
  secondaryLagFrames?: number;
  /** Duration in frames of each staggered overlapping element. */
  overlapDurFrames?: number;
  /** Delay in frames between staggered overlapping elements. */
  overlapStepFrames?: number;
}

export interface ChoreographyState {
  /** Raw normalized progress 0..1 across [startFrame, startFrame + durationFrames]. */
  raw: number;
  /** Signed counter-movement share (<= 0 during anticipation window, 0 outside). */
  anticipation: number;
  /** Critically-damped mechanical main progress 0..1 (no overshoot on rigid stops). */
  main: number;
  /** Combined physical travel: anticipation + main (negative dip then smooth settle to 1). */
  travel: number;
  /** Damped inertia lag 0..1 for light secondary carriers after main settles. */
  followThrough: number;
  /** Settled secondary action response 0..1 lagged after main contact. */
  secondary: number;
  /** Staggered overlapping-action progress 0..1 for child part `index`. */
  overlap: (index: number) => number;
  /** Current semantic phase of the beat. */
  phase: 'idle' | 'anticipation' | 'action' | 'settle' | 'hold';
}

/**
 * Evaluates a complete expressive motion beat at an exact frame using the existing
 * house physics primitives (anticipate, spring/SPRING_MECHANICAL, followThrough, cascade).
 */
export function evaluateChoreography(
  frame: number,
  startFrame: number,
  durationFrames: number,
  opts: ChoreographyOptions = {},
): ChoreographyState {
  const fps = opts.fps ?? 60;
  const antFrames = opts.anticipationFrames ?? 12;
  const antShare = opts.anticipationShare ?? 0.06;
  const mainFrames = opts.mainFrames ?? Math.max(12, durationFrames - antFrames);
  const secLag = opts.secondaryLagFrames ?? 8;
  const ovDur = opts.overlapDurFrames ?? 18;
  const ovStep = opts.overlapStepFrames ?? 4;

  if (!Number.isFinite(frame) || !Number.isFinite(startFrame) || !Number.isFinite(durationFrames) || durationFrames <= 0) {
    throw new Error('evaluateChoreography: expected finite frame, startFrame and positive durationFrames');
  }

  const local = frame - startFrame;
  const raw = clamp01(local / durationFrames);

  const antDurSec = Math.max(1 / fps, antFrames / fps);
  const antSec = Math.max(0, local / fps);
  const ant = local > 0 && local < antFrames ? anticipate(antSec, antDurSec, antShare) : 0;

  const mainLocal = local - antFrames;
  const mainSec = mainFrames / fps;
  const main =
    mainLocal <= 0
      ? 0
      : mainLocal >= mainFrames
        ? 1
        : clamp01(spring(mainLocal / fps, SPRING_MECHANICAL) / spring(mainSec, SPRING_MECHANICAL));

  const ftStart = antFrames + Math.round(mainFrames * 0.55);
  const ft =
    local < ftStart
      ? 0
      : followThrough((local - ftStart) / fps, {stiffness: 135, damping: 10});

  const secondary = snap((local - antFrames - secLag) / Math.max(1, ovDur));
  const overlap = (index: number) => cascade(local - antFrames, index, {step: ovStep, dur: ovDur});

  let phase: ChoreographyState['phase'] = 'idle';
  if (local <= 0) phase = 'idle';
  else if (local < antFrames) phase = 'anticipation';
  else if (local < antFrames + mainFrames) phase = 'action';
  else if (local < durationFrames) phase = 'settle';
  else phase = 'hold';

  return {
    raw,
    anticipation: ant,
    main,
    travel: ant + main,
    followThrough: ft,
    secondary,
    overlap,
    phase,
  };
}

export interface MatchCutRect {
  /** Center X in 1080×1920 stage px. */
  cx: number;
  /** Center Y in 1080×1920 stage px. */
  cy: number;
  /** Width in stage px. */
  w: number;
  /** Height in stage px. */
  h: number;
  /** Corner radius in stage px. */
  rx?: number;
}

export interface MatchCutState {
  cx: number;
  cy: number;
  w: number;
  h: number;
  rx: number;
  x: number;
  y: number;
  /** Per-axis scale relative to the outgoing rectangle. */
  scaleX: number;
  scaleY: number;
  /** Exactly one owner is fully visible; both versions must use the interpolated geometry. */
  fromOpacity: number;
  toOpacity: number;
}

function assertMatchCutRect(rect: MatchCutRect): void {
  if (![rect.cx, rect.cy, rect.w, rect.h, rect.rx ?? 0].every(Number.isFinite) ||
      rect.w <= 0 || rect.h <= 0 || (rect.rx ?? 0) < 0 ||
      (rect.rx ?? 0) > Math.min(rect.w, rect.h) / 2) {
    throw new Error('Invalid Match Cut rectangle');
  }
}

/**
 * Shared-object Match Cut bridge between the outgoing anchor of scene N and the
 * incoming anchor of scene N+1. Ensures continuous position, size, and single-silhouette handover.
 */
export function evaluateMatchCut(from: MatchCutRect, to: MatchCutRect, progress: number): MatchCutState {
  assertMatchCutRect(from);
  assertMatchCutRect(to);
  if (!Number.isFinite(progress)) throw new Error('Invalid Match Cut progress');
  const t = snap(clamp01(progress));
  const cx = lerp(from.cx, to.cx, t);
  const cy = lerp(from.cy, to.cy, t);
  const w = lerp(from.w, to.w, t);
  const h = lerp(from.h, to.h, t);
  const rx = lerp(from.rx ?? 0, to.rx ?? 0, t);
  return {
    cx,
    cy,
    w,
    h,
    rx,
    x: cx - w / 2,
    y: cy - h / 2,
    scaleX: w / Math.max(1e-6, from.w),
    scaleY: h / Math.max(1e-6, from.h),
    // A crossfade between two drawings can create ghosting or dim the hero.
    // Switch ownership at the shared geometry, not the position/scale.
    fromOpacity: t < 0.5 ? 1 : 0,
    toOpacity: t < 0.5 ? 0 : 1,
  };
}

/**
 * Verifies exact Match Cut boundary continuity between the final state of scene N
 * and the opening state of scene N+1.
 */
export function assertMatchCutContinuity(
  outgoing: MatchCutRect,
  incoming: MatchCutRect,
  opts: {maxCenterDeltaPx?: number; maxSizeRatio?: number} = {},
): {centerDeltaPx: number; sizeRatio: number} {
  assertMatchCutRect(outgoing);
  assertMatchCutRect(incoming);
  const maxCenterDeltaPx = opts.maxCenterDeltaPx ?? 16;
  const maxSizeRatio = opts.maxSizeRatio ?? 1.25;
  if (!Number.isFinite(maxCenterDeltaPx) || maxCenterDeltaPx < 0 ||
      !Number.isFinite(maxSizeRatio) || maxSizeRatio < 1) {
    throw new Error('Invalid Match Cut tolerances');
  }
  const centerDeltaPx = Math.hypot(incoming.cx - outgoing.cx, incoming.cy - outgoing.cy);
  const sizeRatio = Math.max(
    incoming.w / Math.max(1e-6, outgoing.w),
    outgoing.w / Math.max(1e-6, incoming.w),
    incoming.h / Math.max(1e-6, outgoing.h),
    outgoing.h / Math.max(1e-6, incoming.h),
  );
  if (centerDeltaPx > maxCenterDeltaPx) {
    throw new Error(`Match cut jumped ${centerDeltaPx.toFixed(2)} px (max ${maxCenterDeltaPx} px)`);
  }
  if (sizeRatio > maxSizeRatio) {
    throw new Error(`Match cut size ratio ${sizeRatio.toFixed(2)}x exceeded max ${maxSizeRatio}x`);
  }
  return {centerDeltaPx, sizeRatio};
}

export interface ViewCutCheckInput {
  fromAzimuth: number;
  toAzimuth: number;
  fromZoom?: number;
  toZoom?: number;
  /** Screen-space anchor error between exact iso() projection and rendered callout pin (px). */
  anchorErrorPx: number;
  /** True when mechanical/action phase advances monotonically across the cut. */
  phaseContinuous: boolean;
}

/**
 * Pure validator distinguishing a genuine fixed-angle isometric view cut (e.g. 45° ↔ 60°)
 * from a disguised zoom/pan cut, while enforcing exact callout anchor fidelity.
 */
export function verifyRealViewAngleCut(
  input: ViewCutCheckInput,
  opts: {minAzimuthDeltaDeg?: number; maxAnchorErrorPx?: number} = {},
): {ok: boolean; deltaAzimuthDeg: number; issues: string[]} {
  const minDelta = opts.minAzimuthDeltaDeg ?? 10;
  const maxErr = opts.maxAnchorErrorPx ?? 0.5;
  const deltaAzimuthDeg = Math.abs(input.toAzimuth - input.fromAzimuth);
  const issues: string[] = [];

  if (!Number.isFinite(deltaAzimuthDeg) || deltaAzimuthDeg < minDelta) {
    issues.push(
      `fake-angle-cut: azimuth changed by only ${deltaAzimuthDeg.toFixed(1)}° (need >= ${minDelta}°; zoom/pan is not a view angle change)`,
    );
  }
  if (!Number.isFinite(input.anchorErrorPx) || input.anchorErrorPx > maxErr) {
    issues.push(`anchor-drift: callout error ${input.anchorErrorPx.toFixed(3)} px exceeds ${maxErr} px`);
  }
  if (!input.phaseContinuous) {
    issues.push('phase-discontinuity: mechanical phase did not stay continuous across the view cut');
  }
  return {ok: issues.length === 0, deltaAzimuthDeg, issues};
}

export interface SceneAnatomyRef {
  /** Exact plate filename in styles/anatomy/refs/. */
  ref: string;
  /** Visual class of what is actually visible in the reference plate. */
  category: 'cutaway-mechanism' | 'dial-gears' | 'isometric-platform' | 'layered-panel' | 'signal-flow' | 'character-staging' | 'mechanical-linkage';
  /** Observed plate content, intended visual comparison and explicit limit; not a semantic or mechanical approval. */
  rationale: string;
}

/**
 * Per-scene mapping based on the actual internal PNG plates and production-scenes.json.
 * These are visual analogues, not the original Anatomy films or proofs of scene semantics.
 */
export const SCENE_ANATOMY_REFS: Readonly<Record<string, Readonly<Record<string, SceneAnatomyRef>>>> = {
  'gpu-how': {
    'scene-01': {
      ref: 'AnatomyUniversal-14.png',
      category: 'layered-panel',
      rationale: 'Monitor on a stand with a bar chart: compare screen thickness, support and coral contrast. Limit: no mountain mesh or reticle is shown.',
    },
    'scene-02': {
      ref: 'AnatomyUniversal-19.png',
      category: 'cutaway-mechanism',
      rationale: 'Cabinet with a partly withdrawn drawer and visible internal compartments: compare separated layers and occlusion. Limit: not a GPU, chip or verified electronics layout.',
    },
    'scene-03': {
      ref: 'AnatomyUniversal-6.png',
      category: 'isometric-platform',
      rationale: 'Cluster of rounded blocks with a coral appendage: compare separation of 3D volumes and silhouette. Limit: no triangular mesh, vertices or normal vectors are depicted.',
    },
    'scene-04': {
      ref: 'AnatomyUniversal-18.png',
      category: 'layered-panel',
      rationale: 'Keypad-like array of individually outlined cells: compare cell borders, gaps and accent contrast. Limit: no rasterization or pixel-center rule is shown.',
    },
    'scene-05': {
      ref: 'AnatomyUniversal-5.png',
      category: 'mechanical-linkage',
      rationale: 'Linear mechanical rail with several mounted components: compare route readability and separation of linked parts. Limit: no parallel GPU lanes or actual computation is depicted.',
    },
    'scene-06': {
      ref: 'AnatomyUniversal-18.png',
      category: 'layered-panel',
      rationale: 'Array of raised cells with different tonal faces: compare light and dark face separation and restrained accents. Limit: no shader or lighting calculation is demonstrated.',
    },
    'scene-07': {
      ref: 'AnatomyUniversal-14.png',
      category: 'layered-panel',
      rationale: 'Monitor on a stand displaying a bar chart: compare stable device silhouette, contact and final high-contrast readout, as in scene-01. Limit: no frame buffer transfer or new camera frame is proved.',
    },
  },
  'majority-why': {
    'scene-01': {
      ref: 'AnatomyUniversal-12.png',
      category: 'character-staging',
      rationale: 'Two spaced groups of small standing figures: compare group separation and individual readability. Limit: no fork or choice between paths is shown.',
    },
    'scene-02': {
      ref: 'AnatomyUniversal-11.png',
      category: 'character-staging',
      rationale: 'Compact group of standing figures with one coral figure: compare attention hierarchy and figure-to-ground contact. Limit: no route cue, question card or walking phase is demonstrated.',
    },
    'scene-03': {
      ref: 'AnatomyUniversal-11.png',
      category: 'character-staging',
      rationale: 'Grouped figures with one highlighted person: compare isolation of the focal person against bystanders. Limit: no social pressure, card rejection or physical barrier is demonstrated.',
    },
    'scene-04': {
      ref: 'AnatomyUniversal-1.png',
      category: 'layered-panel',
      rationale: 'Repeated upright bars on a shared base, one bar in coral: compare ordered lanes and restrained emphasis. Limit: no informational or normative motive is encoded in the plate.',
    },
    'scene-05': {
      ref: 'AnatomyUniversal-12.png',
      category: 'character-staging',
      rationale: 'Separated groups of figures on a shared ground: compare spacing and visually distinct silhouettes. Limit: no independent path choice, lever or gate is demonstrated.',
    },
  },
  'time-why': {
    'scene-01': {
      ref: 'AnatomyUniversal-17.png',
      category: 'isometric-platform',
      rationale: 'Tabletop with upright apparatus and supported legs: compare perspective, edges, contact and focal scale. Limit: no street, bakery shutter or synchronized clocks are shown.',
    },
    'scene-02': {
      ref: 'AnatomyUniversal-10.png',
      category: 'layered-panel',
      rationale: 'Slatted rectangular panel with a single coral item: compare repeated strip spacing and restrained emphasis. Limit: no film strip, memory trace or compression action is demonstrated.',
    },
    'scene-03': {
      ref: 'AnatomyUniversal-14.png',
      category: 'layered-panel',
      rationale: 'Monitor with contrasting upright bars: compare chart contrast and clean separation. Limit: no survey values, statistical inference or measured 360x640 readability is established by the plate.',
    },
    'scene-04': {
      ref: 'AnatomyUniversal-18.png',
      category: 'layered-panel',
      rationale: 'Regular array of square raised cells: compare grid spacing and contrast. Limit: no 12-month calendar or scientific hypothesis is present.',
    },
    'scene-05': {
      ref: 'AnatomyUniversal-2.png',
      category: 'mechanical-linkage',
      rationale: 'Balance-type apparatus with supported and suspended components: compare instrument silhouette, structural supports and restrained accents. Limit: no clock dial or meshing gears are present; their geometry requires independent review.',
    },
  },
};

export function sceneAnatomyRefFor(topicSlug: string, sceneId: string): SceneAnatomyRef {
  const ref = SCENE_ANATOMY_REFS[topicSlug]?.[sceneId];
  if (!ref?.ref) throw new Error(`Missing individual Anatomy reference: ${topicSlug}/${sceneId}`);
  return ref;
}
