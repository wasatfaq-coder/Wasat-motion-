import {COLORS} from '../../../theme/tokens';
import {Assembly, Point3} from '../../../lib/assembly';
import {detailView, type Joint} from '../../../lib/anatomy-art';
import {assertSpurEngagement, gearOutline, involuteSpur} from '../../../lib/anatomy-spur-gear';
import {evaluateChoreography} from '../../../lib/anatomy-choreography';
import {roomProjection} from '../../../lib/room-projection';
import {iso} from '../../../vendor/anatomy/iso-kit';

/**
 * Pure physically meshed involute isometric clockwork gear drive for time-why Scene 05
 * (600 frames @ 60 FPS). Drives the steady 12-month coral hand via an 18-tooth pinion
 * meshed with a 24-tooth 12-month output wheel (proven ratio 18/24 = 0.75, centerDistance = 14).
 * Magnifies the exact meshing tooth contact in DetailLens using the exact same SVG geometry.
 */

export const DRIVE_GEAR = involuteSpur(18, 2 / 3, {thinning: 0.014});
export const DRIVEN_GEAR = involuteSpur(24, 2 / 3, {thinning: 0.014});
export const CLOCKWORK_CENTER_DIST = 14; // exact sum of pitch radii: 18*(2/3)/2 + 24*(2/3)/2 = 6 + 8 = 14
export const CLOCKWORK_PHASE_DEG = 7.45;
export const CLOCKWORK_RATIO = DRIVE_GEAR.teeth / DRIVEN_GEAR.teeth; // 0.75

export const CLOCKWORK_CONFIG = {
  frames: 600,
  fps: 60,
  unitsPerRoom: 11.2,
  azimuth: 45,
  cutAzimuth: 60,
  viewCutFrame: 300,
  // Drive gear centered at [-7, 0], driven 12-month wheel at [+7, 0] -> exact spacing 14 kit units!
  driveCenter: [-7, 0] as readonly [number, number],
  drivenCenter: [7, 0] as readonly [number, number],
  gearZ: 3.2,
  gearHeight: 1.8,
  handLength: 7.4,
  // Exact tooth contact point along X axis at x = -7 + 6 = -1 (pitch radius of 18T pinion)
  meshContact: [-1, 0, 4.9] as Point3,
} as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export interface ClockworkState {
  frame: number;
  /** Steady linear output turns (0 -> 1 full 12-month year between frames 18 and 420). */
  outputTurns: number;
  /** Input pinion turns required by exact gear ratio (outputTurns / ratio). */
  inputTurns: number;
  /** Drive pinion angle in degrees (strictly meshed with output). */
  inputDeg: number;
  /** Driven 12-month wheel angle in degrees. */
  outputDeg: number;
  /** Current physical month readout 1..12. */
  month: number;
  /** Steady angular rate check (true during active constant-pace revolution). */
  steadyPace: boolean;
  /** DetailLens reveal 0..1 magnifying the meshing teeth contact. */
  lensOpen: number;
  /** Output coral hand angle in radians (starts at -90° = 12 o'clock). */
  handAngleRad: number;
  /** Discrete camera azimuth (45° -> 60° cut at frame 300 with continuous meshing phase). */
  azimuth: number;
  isAfterCut: boolean;
}

export function clockworkState(frameInput: number): ClockworkState {
  const frame = Math.max(0, Math.min(CLOCKWORK_CONFIG.frames - 1, frameInput));
  // Steady constant angular velocity across the year (NO easing distortion — physical time ticks evenly!)
  const outputTurns = clamp01((frame - 20) / 400);
  const inputTurns = outputTurns / CLOCKWORK_RATIO;

  // Sign convention matches assertSpurEngagement(DRIVE_GEAR, DRIVEN_GEAR, {input, output}, 14)
  const inputDeg = 360 * inputTurns;
  const outputDeg = CLOCKWORK_PHASE_DEG - 360 * inputTurns * CLOCKWORK_RATIO;

  const lensIn = evaluateChoreography(frame, 85, 50, {
    fps: CLOCKWORK_CONFIG.fps,
    anticipationFrames: 4,
    anticipationShare: 0.02,
    mainFrames: 40,
  }).main;
  const lensOut = evaluateChoreography(frame, 480, 45, {
    fps: CLOCKWORK_CONFIG.fps,
    anticipationFrames: 4,
    anticipationShare: 0.02,
    mainFrames: 36,
  }).main;
  const lensOpen = clamp01(lensIn * (1 - lensOut));

  const isAfterCut = frame >= CLOCKWORK_CONFIG.viewCutFrame;
  return {
    frame,
    outputTurns,
    inputTurns,
    inputDeg,
    outputDeg,
    month: Math.max(1, Math.min(12, Math.floor(outputTurns * 12) + 1)),
    steadyPace: frame >= 20 && frame <= 420,
    lensOpen,
    handAngleRad: ((-90 + outputTurns * 360) * Math.PI) / 180,
    azimuth: isAfterCut ? CLOCKWORK_CONFIG.cutAzimuth : CLOCKWORK_CONFIG.azimuth,
    isAfterCut,
  };
}

/** Samples meshing angles across the entire 600-frame scene for assertSpurEngagement verification. */
export function clockworkPoseSamples(step = 5): Array<{input: number; output: number}> {
  const samples: Array<{input: number; output: number}> = [];
  for (let f = 0; f < CLOCKWORK_CONFIG.frames; f += step) {
    const s = clockworkState(f);
    samples.push({input: s.inputDeg, output: s.outputDeg});
  }
  return samples;
}

/** Asserts exact involute spur tooth engagement (zero interpenetration, tight clearance) across all 600 frames. */
export function assertClockworkEngagement() {
  return assertSpurEngagement(
    DRIVE_GEAR,
    DRIVEN_GEAR,
    clockworkPoseSamples(5),
    CLOCKWORK_CENTER_DIST,
  );
}

function rotatePoints(pts: readonly (readonly [number, number])[], deg: number, cx: number, cy: number): [number, number][] {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return pts.map(([x, y]) => [cx + c * x - s * y, cy + s * x + c * y]);
}

function gearPrismSvg(
  pts: readonly (readonly [number, number])[],
  deg: number,
  cx: number,
  cy: number,
  z0: number,
  h: number,
  P: ReturnType<typeof roomProjection>,
  fillTop: string,
  fillSide: string,
): string {
  const ring2d = rotatePoints(pts, deg, cx, cy);
  const topPts = ring2d.map(([x, y]) => iso([x, y, z0 + h], P));
  const botPts = ring2d.map(([x, y]) => iso([x, y, z0], P));
  const topD = gearOutline(topPts as unknown as readonly (readonly [number, number])[]);
  const botD = gearOutline(botPts as unknown as readonly (readonly [number, number])[]);
  // Subtle solid lower skirt connecting side teeth cleanly without overlapping hidden back seams
  return [
    `<path d="${botD}" fill="${fillSide}" stroke="${COLORS.ink}" stroke-width="1.3" stroke-linejoin="round" />`,
    `<path d="${topD}" fill="${fillTop}" stroke="${COLORS.ink}" stroke-width="1.35" stroke-linejoin="round" />`,
  ].join('');
}

export function buildClockworkModel(frame: number): {
  state: ClockworkState;
  svg: string;
  view: {
    transform: string;
    inset: ReturnType<typeof detailView>['inset'];
  };
} {
  const state = clockworkState(frame);
  const P = roomProjection(CLOCKWORK_CONFIG.unitsPerRoom, state.azimuth);
  const A = new Assembly('time-clockwork', P, {role: 'mechanism', detail: 'schematic'});

  // 1) Solid grounded chassis plate supporting both gear axles and dial bezel
  A.slab('chassis-base', {x: -17, y: -12, w: 36, d: 24, r: 2.2}, 0, 2.2, {
    tone: 'lo',
    ground: true,
    bevel: 0.25,
  });
  A.slab('chassis-deck', {x: -15.8, y: -10.8, w: 33.6, d: 21.6, r: 1.8}, 2.2, 1.0, {
    tone: 'hi',
    bevel: 0.16,
  });

  // 4 corner mounting bolts grounded on the deck
  for (const [i, [bx, by]] of [
    [-14.2, -9.2],
    [16.2, -9.2],
    [-14.2, 9.2],
    [16.2, 9.2],
  ].entries()) {
    A.cyl(`bolt-${i}`, bx, by, 0.72, 3.2, 0.55, {tone: 'mid', bevel: 0.06});
  }

  // Axle pedestals
  A.cyl('axle-drive', CLOCKWORK_CONFIG.driveCenter[0], CLOCKWORK_CONFIG.driveCenter[1], 1.15, 3.2, 2.8, {
    tone: 'lo',
    bevel: 0.08,
  });
  A.cyl('axle-driven', CLOCKWORK_CONFIG.drivenCenter[0], CLOCKWORK_CONFIG.drivenCenter[1], 1.35, 3.2, 3.1, {
    tone: 'lo',
    bevel: 0.08,
  });

  // Meshed involute gears rendered directly in shared isometric projection P
  const g1Svg = gearPrismSvg(
    DRIVE_GEAR.points,
    state.inputDeg,
    CLOCKWORK_CONFIG.driveCenter[0],
    CLOCKWORK_CONFIG.driveCenter[1],
    CLOCKWORK_CONFIG.gearZ,
    CLOCKWORK_CONFIG.gearHeight,
    P,
    COLORS.fillDark,
    COLORS.inkSoft,
  );
  const g2Svg = gearPrismSvg(
    DRIVEN_GEAR.points,
    state.outputDeg,
    CLOCKWORK_CONFIG.drivenCenter[0],
    CLOCKWORK_CONFIG.drivenCenter[1],
    CLOCKWORK_CONFIG.gearZ,
    CLOCKWORK_CONFIG.gearHeight,
    P,
    COLORS.bg,
    COLORS.inkSoft,
  );

  // 12-month dial ticks around the driven wheel perimeter
  const ticksSvg = Array.from({length: 12}, (_, i) => {
    const a = ((i * 30 - 90) * Math.PI) / 180;
    const p1 = iso([CLOCKWORK_CONFIG.drivenCenter[0] + Math.cos(a) * 8.6, Math.sin(a) * 8.6, 3.3], P);
    const p2 = iso([CLOCKWORK_CONFIG.drivenCenter[0] + Math.cos(a) * 9.8, Math.sin(a) * 9.8, 3.3], P);
    return `<path d="M${p1[0].toFixed(2)} ${p1[1].toFixed(2)}L${p2[0].toFixed(2)} ${p2[1].toFixed(2)}" stroke="${COLORS.ink}" stroke-width="${i % 3 === 0 ? '2.1' : '1.15'}" stroke-linecap="round" />`;
  }).join('');

  // Coral 12-month indicator hand seated on the driven axle cap (strict single coral accent!)
  const hubP = iso([CLOCKWORK_CONFIG.drivenCenter[0], CLOCKWORK_CONFIG.drivenCenter[1], 6.0], P);
  const tipP = iso(
    [
      CLOCKWORK_CONFIG.drivenCenter[0] + Math.cos(state.handAngleRad) * CLOCKWORK_CONFIG.handLength,
      CLOCKWORK_CONFIG.drivenCenter[1] + Math.sin(state.handAngleRad) * CLOCKWORK_CONFIG.handLength,
      6.0,
    ],
    P,
  );
  const handSvg = [
    `<path d="M${hubP[0].toFixed(2)} ${hubP[1].toFixed(2)}L${tipP[0].toFixed(2)} ${tipP[1].toFixed(2)}" stroke="${COLORS.accent}" stroke-width="3.6" stroke-linecap="round" />`,
    `<circle cx="${hubP[0].toFixed(2)}" cy="${hubP[1].toFixed(2)}" r="3.2" fill="${COLORS.ink}" stroke="${COLORS.bg}" stroke-width="1.2" />`,
  ].join('');

  const svg = A.svg({}, {extra: [
    {name: 'scale', at: [0, 0, 3.3], svg: ticksSvg, annotation: true},
    {name: 'drive', at: [CLOCKWORK_CONFIG.driveCenter[0], 0, 4], svg: g1Svg},
    {name: 'driven', at: [CLOCKWORK_CONFIG.drivenCenter[0], 0, 4], svg: g2Svg},
    {name: 'hand', at: [CLOCKWORK_CONFIG.drivenCenter[0], 0, 6], svg: handSvg},
  ]});

  // Overview + DetailLens positioned neatly in upper panel y=535..985 (leaves y=1076..1350 clear for memory strips!)
  const meshPt = iso(CLOCKWORK_CONFIG.meshContact, P) as Joint;
  const baseScale = 2.05;
  const shift = state.lensOpen;
  const x = 525 - 125 * shift;
  const y = 768;
  const scale = baseScale - 0.34 * shift;
  const toScreen = ([kx, ky]: Joint): Joint => [x + scale * kx, y + scale * ky];
  const radius = 128;
  const cx = 860;
  const cy = 760;
  const fieldRadius = 38;
  const zoom = radius / fieldRadius;

  return {
    state,
    svg,
    view: {
      transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})`,
      inset: {
        at: toScreen(meshPt),
        cx,
        cy,
        radius,
        opacity: clamp01((state.lensOpen - 0.15) / 0.85),
        zoom,
        focus: meshPt,
        transform: `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${zoom.toFixed(4)}) translate(${(-meshPt[0]).toFixed(2)} ${(-meshPt[1]).toFixed(2)})`,
      } satisfies ReturnType<typeof detailView>['inset'],
    },
  };
}
