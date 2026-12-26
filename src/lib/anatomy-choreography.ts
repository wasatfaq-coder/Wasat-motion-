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
  /** Uniform scale relative to `from` width. */
  scaleX: number;
  scaleY: number;
  /** Opacity cross-handover preserving one legible silhouette (never two ghosted duplicates). */
  fromOpacity: number;
  toOpacity: number;
}

/**
 * Shared-object Match Cut bridge between the outgoing anchor of scene N and the
 * incoming anchor of scene N+1. Ensures continuous position, size, and single-silhouette handover.
 */
export function evaluateMatchCut(from: MatchCutRect, to: MatchCutRect, progress: number): MatchCutState {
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
    fromOpacity: clamp01(1 - t * 1.8),
    toOpacity: clamp01((t - 0.35) / 0.65),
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
  const maxCenterDeltaPx = opts.maxCenterDeltaPx ?? 16;
  const maxSizeRatio = opts.maxSizeRatio ?? 1.25;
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
  /** Visual class matched by the reference plate. */
  category: 'cutaway-mechanism' | 'dial-gears' | 'isometric-platform' | 'layered-panel' | 'signal-flow';
  /** Why this plate is the closest Anatomy benchmark for this scene. */
  rationale: string;
}

/**
 * Grounded per-scene mapping to real Anatomy reference plates (styles/anatomy/refs/AnatomyUniversal-*.png)
 * informed by docs/art-core-review.md instead of one generic plate for every scene.
 */
export const SCENE_ANATOMY_REFS: Readonly<Record<string, Readonly<Record<string, SceneAnatomyRef>>>> = {
  'gpu-how': {
    'scene-01': {
      ref: 'AnatomyUniversal-13.png',
      category: 'layered-panel',
      rationale: 'Panel framing, clean line weights, and focused reticle hierarchy.',
    },
    'scene-02': {
      ref: 'AnatomyUniversal-20.png',
      category: 'cutaway-mechanism',
      rationale: 'Isometric cutaway assembly, exploded shroud clearance, and inner die depth.',
    },
    'scene-03': {
      ref: 'AnatomyUniversal-20.png',
      category: 'cutaway-mechanism',
      rationale: 'Isometric 3D vertex/edge/face assembly with crisp normal vector hierarchy.',
    },
    'scene-04': {
      ref: 'AnatomyUniversal-18.png',
      category: 'layered-panel',
      rationale: 'Crisp grid thickness, subtle internal seams, and active cell contrast.',
    },
    'scene-05': {
      ref: 'AnatomyUniversal-16.png',
      category: 'signal-flow',
      rationale: 'Parallel directional route markers and trajectory readability.',
    },
    'scene-06': {
      ref: 'AnatomyUniversal-18.png',
      category: 'layered-panel',
      rationale: 'Tonal planes and clean directional lighting steps.',
    },
    'scene-07': {
      ref: 'AnatomyUniversal-2.png',
      category: 'isometric-platform',
      rationale: 'Balanced framing, clear coral focal cue, and final readout legibility.',
    },
  },
  'majority-why': {
    'scene-01': {
      ref: 'AnatomyUniversal-4.png',
      category: 'isometric-platform',
      rationale: 'Grounded isometric platform slabs, edges, and clear spatial staging.',
    },
    'scene-02': {
      ref: 'AnatomyUniversal-4.png',
      category: 'isometric-platform',
      rationale: 'Walkway depth separation and figure-to-floor contact clarity.',
    },
    'scene-03': {
      ref: 'AnatomyUniversal-14.png',
      category: 'cutaway-mechanism',
      rationale: 'Physical mechanical barrier, lever console, and coupled linkage framing.',
    },
    'scene-04': {
      ref: 'AnatomyUniversal-13.png',
      category: 'layered-panel',
      rationale: 'Side-by-side schematic comparison cards and disciplined typography.',
    },
    'scene-05': {
      ref: 'AnatomyUniversal-14.png',
      category: 'cutaway-mechanism',
      rationale: 'Lever actuation, signal conduit release, and open barrier gate clearance.',
    },
  },
  'time-why': {
    'scene-01': {
      ref: 'AnatomyUniversal-17.png',
      category: 'isometric-platform',
      rationale: 'Street/table isometric planes, crisp shadows, and focal object scale.',
    },
    'scene-02': {
      ref: 'AnatomyUniversal-18.png',
      category: 'layered-panel',
      rationale: 'Repeating strip elements, thickness hierarchy, and compression clarity.',
    },
    'scene-03': {
      ref: 'AnatomyUniversal-13.png',
      category: 'layered-panel',
      rationale: 'Quantitative bar contrast and legible value spacing at 360x640.',
    },
    'scene-04': {
      ref: 'AnatomyUniversal-18.png',
      category: 'layered-panel',
      rationale: 'Structured 12-month grid comparison with restrained coral accents.',
    },
    'scene-05': {
      ref: 'AnatomyUniversal-5.png',
      category: 'dial-gears',
      rationale: 'Precision dial indicator, meshing involute gears, and detail lens clarity.',
    },
  },
};

export function sceneAnatomyRefFor(topicSlug: string, sceneId: string): SceneAnatomyRef {
  const ref = SCENE_ANATOMY_REFS[topicSlug]?.[sceneId];
  if (ref) return ref;
  return {
    ref: 'AnatomyUniversal-2.png',
    category: 'isometric-platform',
    rationale: 'Default universal Anatomy reference plate.',
  };
}
