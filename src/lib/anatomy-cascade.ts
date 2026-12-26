import {detailView, type Bounds, type Joint} from './anatomy-art';
import {checkLinearDrive, linearDrive, type LinearDrive, type Seat} from './anatomy-linear-drive';
import {signalNetwork} from './anatomy-signal';
import type {P3} from './iso';
import {anticipate, followThrough, spring, SPRING_MECHANICAL} from './physics';

const TRUNK: readonly P3[] = [
  [180, 320, 0],
  [460, 320, 0],
];
const DRIVE_BRANCH: readonly P3[] = [
  [460, 320, 0],
  [460, 395, 0],
  [360, 395, 0],
  [360, 440, 0],
];
const LOCK_BRANCH: readonly P3[] = [
  [460, 320, 0],
  [690, 320, 0],
  [690, 770, 0],
];
const SIGNAL = signalNetwork(
  TRUNK,
  [
    {id: 'drive', path: DRIVE_BRANCH, delay: 0},
    {id: 'interlock', path: LOCK_BRANCH, delay: 96},
  ],
  30,
  6,
);
const RIG = {
  axis: 360,
  boreStart: 440,
  guideStart: 592,
  guideEnd: 626,
  rest: 452,
  travel: 108,
  stop: 860,
  links: [
    {id: 'piston', length: 28},
    {id: 'rod', length: 172},
    {id: 'yoke', length: 30},
    {id: 'clamp', length: 70},
  ],
} as const satisfies LinearDrive;
const BOUNDS: Bounds = [120, 240, 790, 960];

export const cascadeConfig = {
  fps: 60,
  seconds: 10,
  frames: 600,
  trunk: TRUNK,
  driveBranch: DRIVE_BRANCH,
  lockBranch: LOCK_BRANCH,
  signal: SIGNAL,
  rig: RIG,
  bounds: BOUNDS,
} as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (t: number, a: number, b: number) => {
  const f = clamp01((t - a) / (b - a));
  return f * f * f * (10 + f * (-15 + 6 * f));
};

export type CascadePose = {
  frame: number;
  seconds: number;
  chapter: 0 | 1 | 2 | 3;
  signal: ReturnType<typeof SIGNAL.at>;
  driveArrival: number;
  interlockArrival: number;
  coilCueY: number;
  fraction: number;
  seats: Seat[];
  clampBottom: number;
  clamped: boolean;
  stampDepth: number;
  interlockEngaged: boolean;
  gaugeNeedle: number;
  lensProgress: number;
  view: ReturnType<typeof detailView>;
};

export function cascadePose(frame: number): CascadePose {
  if (!Number.isInteger(frame) || frame < 0 || frame >= cascadeConfig.frames) {
    throw Error('Frame outside cascade study: ' + frame);
  }
  const {fps} = cascadeConfig;
  const seconds = frame / fps;
  const signal = SIGNAL.at(frame);
  const driveArrival = SIGNAL.links[0].arrival;
  const interlockArrival = SIGNAL.links[1].arrival;

  const preSeconds = (frame - (driveArrival - 15)) / fps;
  const coilCueY = anticipate(preSeconds, 0.25, 1) * 14;

  let fraction = 0;
  if (frame >= driveArrival) {
    const pushTime = (frame - driveArrival) / fps;
    const pushed = clamp01(spring(pushTime, SPRING_MECHANICAL));
    const releaseStart = 450;
    const release = frame >= releaseStart ? clamp01(spring((frame - releaseStart) / fps, SPRING_MECHANICAL)) : 0;
    fraction = clamp01(pushed * (1 - release));
    if (frame < releaseStart && 1 - fraction < 1e-3) fraction = 1;
    if (frame >= releaseStart && fraction < 1e-3) fraction = 0;
  }

  const seats = linearDrive(RIG, fraction);
  checkLinearDrive(RIG, seats, fraction);
  const clampSeat = seats[seats.length - 1];
  const clamped = clampSeat.bottom >= RIG.stop - 0.5;
  const stampDepth = clamped || frame > driveArrival + 45 ? 1 : 0;

  const interlockEngaged = signal.branches[1].received;
  let gaugeNeedle = 0;
  if (interlockEngaged) {
    const tLock = (frame - interlockArrival) / fps;
    const tRelease = (frame - 460) / fps;
    const rise = 1 - followThrough(tLock, {stiffness: 140, damping: 14});
    const fall = frame >= 460 ? 1 - followThrough(tRelease, SPRING_MECHANICAL) : 0;
    gaugeNeedle = clamp01(rise * (1 - fall));
  }

  const lensProgress = clamp01(smooth(seconds, 2.75, 3.4) - smooth(seconds, 6.9, 7.5));
  const anchor: Joint = [RIG.axis, clampSeat.bottom];
  const focus: Joint = [RIG.axis, Math.min(RIG.stop - 18, Math.max(760, clampSeat.bottom))];
  const view = detailView(BOUNDS, anchor, focus, 86, lensProgress);

  const chapter: 0 | 1 | 2 | 3 = frame < driveArrival ? 0 : !interlockEngaged ? 1 : frame < 450 ? 2 : 3;

  return {
    frame,
    seconds,
    chapter,
    signal,
    driveArrival,
    interlockArrival,
    coilCueY,
    fraction,
    seats,
    clampBottom: clampSeat.bottom,
    clamped,
    stampDepth,
    interlockEngaged,
    gaugeNeedle,
    lensProgress,
    view,
  };
}

/** Verifies strict causal ordering: signal -> linear drive contact -> delayed interlock response. */
export function assertCascadeCausality(poses: readonly CascadePose[]) {
  if (!poses.length) throw Error('Empty cascade trace');
  let sawClamped = false;
  let sawInterlock = false;
  for (const pose of poses) {
    checkLinearDrive(RIG, pose.seats, pose.fraction);
    if (pose.frame < pose.driveArrival && pose.fraction > 0) {
      throw Error(`Premature actuator stroke at frame ${pose.frame} before drive arrival ${pose.driveArrival}`);
    }
    if (pose.frame < pose.interlockArrival && (pose.interlockEngaged || pose.gaugeNeedle > 0)) {
      throw Error(`Premature interlock at frame ${pose.frame} before arrival ${pose.interlockArrival}`);
    }
    if (pose.clamped && Math.abs(pose.clampBottom - RIG.stop) > 0.5) {
      throw Error(`Claimed clamp contact at ${pose.clampBottom} != stop ${RIG.stop}`);
    }
    if (pose.clamped) sawClamped = true;
    if (pose.interlockEngaged) sawInterlock = true;
  }
  if (!sawClamped) throw Error('Cascade never reached clamp contact');
  if (!sawInterlock) throw Error('Cascade never reached secondary interlock confirmation');
}
