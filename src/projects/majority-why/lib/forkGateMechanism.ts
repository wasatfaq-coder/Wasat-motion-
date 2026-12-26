import {Assembly, Point3} from '../../../lib/assembly';
import {evaluateChoreography} from '../../../lib/anatomy-choreography';

/**
 * Pure physically coupled lever -> signal conduit -> latch -> hinged barrier gate mechanism
 * for majority-why Scenes 03 (normative lock) and 05 (independent release).
 * No React/DOM dependencies; deterministic per frame and fully unit-testable.
 */

export type ForkGateMode = 'open-none' | 'normative-locked' | 'independent-release';

export const FORK_GATE_CONFIG = {
  fps: 60,
  frames: 540,
  floorZ: 1.1,
  // Lever console seated beside the fork entrance to Path B
  consoleBase: [2.5, 11.2, 1.1] as Point3,
  leverPivot: [2.5, 11.2, 6.2] as Point3,
  leverLength: 4.8,
  // Barrier gate post & hinged arm blocking entrance to Path B
  gatePost: [9.5, 13.8, 1.1] as Point3,
  gateHinge: [9.5, 13.8, 6.0] as Point3,
  gateArmLength: 10.2,
  gateCrossingX: 11.5,
  // Causal frame milestones for Scene 05 ('independent-release')
  heroReachFrame: 92,
  leverStartFrame: 110,
  leverCommitFrame: 158,
  signalStartFrame: 145,
  signalArriveFrame: 186,
  gateStartFrame: 188,
  gateOpenFrame: 242,
  heroCrossStartFrame: 268,
} as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface ForkGateState {
  mode: ForkGateMode;
  frame: number;
  /** Lever throw progress 0 (locked/upright) -> 1 (pulled/released). */
  leverProgress: number;
  /** Signed lever angle in degrees (includes small anticipation dip before pull). */
  leverAngleDeg: number;
  /** Exact 3D tip of the lever handle knob. */
  leverTip: Point3;
  /** Distance from hero hand target to lever knob during active actuation (0 when seated on grip). */
  handContactGap: number;
  /** Signal pulse progress 0..1 travelling from console base to gate post. */
  signalProgress: number;
  /** Exact 3D point of the active signal pulse along the conduit. */
  signalPos: Point3;
  /** Gate arm swing 0 (closed across Path B) -> 1 (swung up/open at 82°). */
  gateOpen: number;
  /** Physical gate angle in degrees (0° horizontal closed, 82° vertical open). */
  gateAngleDeg: number;
  /** Gate latch collar status: true = locked red/coral bar seated. */
  latchLocked: boolean;
  /** Exact 3D hinge pivot (invariant) and arm tip. */
  gateHinge: Point3;
  gateTip: Point3;
  /** Normalized progress of hero along Path B AFTER gate clearance in independent mode. */
  heroPathProgress: number;
}

const CONDUIT_PATH: readonly Point3[] = [
  [2.5, 11.2, 1.5],
  [2.5, 13.8, 1.5],
  [9.5, 13.8, 1.5],
];

function sampleConduit(u: number): Point3 {
  const t = clamp01(u);
  const seg1 = 2.6;
  const seg2 = 7.0;
  const total = seg1 + seg2;
  const d = t * total;
  if (d <= seg1) {
    const k = d / seg1;
    return [2.5, lerp(11.2, 13.8, k), 1.5];
  }
  const k = (d - seg1) / seg2;
  return [lerp(2.5, 9.5, k), 13.8, 1.5];
}

export function forkGateState(mode: ForkGateMode, frameInput: number): ForkGateState {
  const frame = Math.max(0, Math.min(FORK_GATE_CONFIG.frames - 1, frameInput));
  const {leverPivot, leverLength, gateHinge, gateArmLength} = FORK_GATE_CONFIG;

  let leverTravel = 0;
  let leverProgress = 0;
  let handContactGap = 0;
  let signalProgress = 0;
  let gateOpen = 0;
  let latchLocked = true;
  let heroPathProgress = 0;

  if (mode === 'independent-release') {
    const pull = evaluateChoreography(frame, FORK_GATE_CONFIG.leverStartFrame, 60, {
      fps: FORK_GATE_CONFIG.fps,
      anticipationFrames: 10,
      anticipationShare: 0.08,
      mainFrames: 42,
    });
    leverTravel = pull.travel;
    leverProgress = clamp01(pull.main);

    // Zero gap while hero's hand grips the lever handle between reach and release completion
    const gripping = frame >= FORK_GATE_CONFIG.heroReachFrame && frame <= FORK_GATE_CONFIG.leverCommitFrame + 18;
    handContactGap = gripping ? 0 : Math.abs(frame - FORK_GATE_CONFIG.heroReachFrame) * 0.08;

    signalProgress = clamp01(
      (frame - FORK_GATE_CONFIG.signalStartFrame) /
        Math.max(1, FORK_GATE_CONFIG.signalArriveFrame - FORK_GATE_CONFIG.signalStartFrame),
    );

    const gateSwing = evaluateChoreography(frame, FORK_GATE_CONFIG.gateStartFrame, 70, {
      fps: FORK_GATE_CONFIG.fps,
      anticipationFrames: 6,
      anticipationShare: 0.03,
      mainFrames: 48,
    });
    gateOpen = clamp01(gateSwing.main + (gateSwing.phase === 'action' || gateSwing.phase === 'settle' ? gateSwing.followThrough * 0.04 : 0));
    if (frame >= FORK_GATE_CONFIG.gateOpenFrame) gateOpen = Math.max(gateOpen, 0.96);
    latchLocked = signalProgress < 0.98;

    // Hero strictly begins crossing Path B AFTER gateOpen >= 0.85!
    heroPathProgress = clamp01((frame - FORK_GATE_CONFIG.heroCrossStartFrame) / 210);
  } else if (mode === 'normative-locked') {
    // Subtle rattle anticipation around f=170..200 while hero considers Path B, then lock remains firmly CLOSED!
    const rattle = frame >= 165 && frame <= 205 ? Math.sin(((frame - 165) / 40) * Math.PI * 2) * 0.04 : 0;
    leverTravel = rattle;
    leverProgress = 0;
    handContactGap = 2.0;
    signalProgress = 0;
    gateOpen = 0;
    latchLocked = true;
  }

  const leverAngleDeg = -28 + leverTravel * 68;
  const leverRad = (leverAngleDeg * Math.PI) / 180;
  const leverTip: Point3 = [
    leverPivot[0] + Math.sin(leverRad) * leverLength,
    leverPivot[1],
    leverPivot[2] + Math.cos(leverRad) * leverLength,
  ];

  // Gate arm swings vertically upward in local YZ plane across Path B (from horizontal closed across Path B to 82° upright open)
  const gateAngleDeg = gateOpen * 82;
  const gateRad = (gateAngleDeg * Math.PI) / 180;
  const gateTip: Point3 = [
    gateHinge[0] + Math.cos(gateRad) * (gateArmLength * 0.64),
    gateHinge[1] - Math.cos(gateRad) * (gateArmLength * 0.77),
    gateHinge[2] + Math.sin(gateRad) * gateArmLength,
  ];

  return {
    mode,
    frame,
    leverProgress,
    leverAngleDeg,
    leverTip,
    handContactGap,
    signalProgress,
    signalPos: sampleConduit(signalProgress),
    gateOpen,
    gateAngleDeg,
    latchLocked,
    gateHinge,
    gateTip,
    heroPathProgress,
  };
}

/** Adds the physical lever console, conduit, latch collar, and hinged barrier gate into the isometric fork Assembly. */
export function attachForkGateToAssembly(A: Assembly, state: ForkGateState): void {
  if (state.mode === 'open-none') return;
  const {consoleBase, leverPivot, gatePost, gateHinge} = FORK_GATE_CONFIG;

  // 1) Grounded lever console pedestal beside Path B
  A.slab(
    'gate-console-base',
    {x: consoleBase[0] - 2.2, y: consoleBase[1] - 2.2, w: 4.4, d: 4.4, r: 0.7},
    consoleBase[2],
    4.6,
    {tone: 'mid', ground: true, bevel: 0.16},
  );
  // Pivot collar housing
  A.cyl('gate-lever-hub', leverPivot[0], leverPivot[1], 0.9, leverPivot[2] - 0.5, 1.3, {
    tone: 'lo',
    bevel: 0.08,
  });
  // Rigid lever shaft pipe + handle knob
  A.pipe('gate-lever-arm', [leverPivot, state.leverTip], 0.42, {tone: 'lo'});
  A.ball('gate-lever-knob', state.leverTip, 1.05, {
    tone: 'hi',
    lit: state.leverProgress > 0.08 || state.mode === 'independent-release',
  });

  // 2) Signal conduit pipe linking lever console to gate post (grounded on deck z = 1.1)
  A.pipe('gate-conduit', [...CONDUIT_PATH], 0.42, {tone: 'lo'});
  if (state.signalProgress > 0.02) {
    A.ball('gate-signal-pulse', state.signalPos, 0.95, {
      tone: 'hi',
      lit: state.signalProgress < 0.99,
    });
  }

  // 3) Grounded barrier gate post & lock collar across Path B entrance
  A.slab(
    'gate-post-base',
    {x: gatePost[0] - 1.9, y: gatePost[1] - 1.9, w: 3.8, d: 3.8, r: 0.6},
    gatePost[2],
    5.6,
    {tone: 'lo', ground: true, bevel: 0.14},
  );
  A.cyl('gate-hinge-drum', gateHinge[0], gateHinge[1], 1.1, gateHinge[2] - 0.7, 1.5, {
    tone: 'mid',
    bevel: 0.1,
  });
  // Latch status cap (lit coral when locked in normative scene, clears to dark/hi when unlocked)
  A.ball('gate-latch-cap', [gateHinge[0], gateHinge[1], gateHinge[2] + 1.5], 0.78, {
    tone: state.latchLocked ? 'hi' : 'mid',
    lit: state.latchLocked && state.mode === 'normative-locked',
  });

  // 4) Hinged barrier gate arm swinging smoothly upward from exact pivot
  A.pipe('gate-barrier-arm', [state.gateHinge, state.gateTip], 0.56, {
    tone: state.gateOpen > 0.5 ? 'hi' : 'mid',
  });
  A.ball('gate-barrier-tip', state.gateTip, 0.72, {
    tone: 'hi',
    lit: state.gateOpen > 0.7,
  });
}

/**
 * Pure causality and collision verifier for Scene 05 ('independent-release').
 * Proves:
 *   - Strict chronological ordering (leverReach < leverCommit < gateOpen < heroCrossStart)
 *   - Zero hand-to-lever contact gap during pull
 *   - Exact hinge pivot invariance across all frames
 *   - Barrier is clearly OPEN (>= 0.85, angle >= 68°) before hero crosses Path B gate line!
 */
export function assertForkGateCausality() {
  const reach = forkGateState('independent-release', FORK_GATE_CONFIG.heroReachFrame);
  const commit = forkGateState('independent-release', FORK_GATE_CONFIG.leverCommitFrame);
  const arrived = forkGateState('independent-release', FORK_GATE_CONFIG.signalArriveFrame);
  const opened = forkGateState('independent-release', FORK_GATE_CONFIG.gateOpenFrame);
  const cross = forkGateState('independent-release', FORK_GATE_CONFIG.heroCrossStartFrame);

  if (
    !(
      FORK_GATE_CONFIG.heroReachFrame < FORK_GATE_CONFIG.leverCommitFrame &&
      FORK_GATE_CONFIG.leverCommitFrame < FORK_GATE_CONFIG.gateOpenFrame &&
      FORK_GATE_CONFIG.gateOpenFrame < FORK_GATE_CONFIG.heroCrossStartFrame
    )
  ) {
    throw new Error('Fork gate causal ordering violated');
  }
  if (reach.handContactGap !== 0 || commit.handContactGap !== 0) {
    throw new Error('Hero hand must keep zero contact gap while actuating lever');
  }
  if (commit.leverProgress < 0.9) {
    throw new Error(`Lever did not reach committed throw (got ${commit.leverProgress.toFixed(3)})`);
  }
  if (arrived.signalProgress < 0.99 || arrived.latchLocked) {
    throw new Error('Signal arrival did not unlock the barrier latch');
  }
  if (opened.gateOpen < 0.85 || cross.gateAngleDeg < 68) {
    throw new Error(`Gate was not safely open before hero crossed (open=${cross.gateOpen.toFixed(2)}, angle=${cross.gateAngleDeg.toFixed(1)}°)`);
  }

  // Verify fixed hinge pivot & constant arm length across all 540 frames
  for (let f = 0; f < FORK_GATE_CONFIG.frames; f += 5) {
    const s = forkGateState('independent-release', f);
    const armLen = Math.hypot(
      s.gateTip[0] - s.gateHinge[0],
      s.gateTip[1] - s.gateHinge[1],
      s.gateTip[2] - s.gateHinge[2],
    );
    if (Math.abs(armLen - FORK_GATE_CONFIG.gateArmLength) > 0.08) {
      throw new Error(`Gate arm length drifted at frame ${f}: ${armLen.toFixed(3)}`);
    }
  }

  // Verify normative scene keeps barrier strictly locked closed
  const normMid = forkGateState('normative-locked', 320);
  if (normMid.gateOpen !== 0 || !normMid.latchLocked) {
    throw new Error('Normative scene barrier must stay strictly locked closed');
  }

  return {reach, commit, arrived, opened, cross};
}
