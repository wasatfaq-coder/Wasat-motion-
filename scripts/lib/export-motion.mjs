import {actionEvidence, actionPlanProblems} from './action-evidence.mjs';
import {spawn} from 'node:child_process';
import {ffmpegPassthroughArgs} from './ffmpeg-compat.mjs';

// Small grayscale samples of every decoded frame, not timestamp or bitrate proxies.
const WIDTH = 90,
  HEIGHT = 160,
  SIZE = WIDTH * HEIGHT;
export function motionCounter() {
  let prev,
    frames = 0,
    visible = 0,
    strongest = 0;
  // 60 fps Anatomy masters. The central 52% excludes the title and UI.
  // Compare both adjacent frames and a 1/4 second baseline for slow moves.
  const history = new Array(15);
  let lastArt = 0,
    slowChanges = 0,
    artChanges = 0,
    longestHold = 0,
    holdFrom = 0;
  let previousActive = -10,
    run = 0,
    longestAlternateRun = 0;
  return {
    add(frame) {
      if (frame.length !== SIZE) throw new Error('incomplete motion frame');
      if (prev) {
        let changed = 0,
          local = 0,
          cumulative = 0;
        const older = history[frames % history.length];
        for (let i = 42 * WIDTH; i < 125 * WIDTH; i++) {
          if (Math.abs(frame[i] - prev[i]) >= 12) local++;
          if (older && Math.abs(frame[i] - older[i]) >= 12) cumulative++;
        }
        // Ignore lone cuts as evidence of sustained animation.
        if (local >= 8) artChanges++;
        if (frames % 15 === 0 && cumulative >= 20) slowChanges++;
        if (local >= 8 || cumulative >= 20) {
          if (frames - lastArt > longestHold) {
            longestHold = frames - lastArt;
            holdFrom = lastArt;
          }
          lastArt = frames;
        }
        for (let i = 0; i < SIZE; i++) if (Math.abs(frame[i] - prev[i]) >= 12) changed++;
        strongest = Math.max(strongest, changed);
        // Ignore small compression changes, even when the encoder represents duplicate pictures differently.
        if (changed >= 8) {
          visible++;
          run = frames - previousActive === 2 ? run + 1 : 1;
          previousActive = frames;
          longestAlternateRun = Math.max(run, longestAlternateRun);
        }
      }
      prev = Buffer.from(frame);
      history[frames % history.length] = prev;
      frames++;
    },
    finish() {
      if (frames - lastArt > longestHold) {
        longestHold = frames - lastArt;
        holdFrom = lastArt;
      }
      const problem =
        frames < 2
          ? 'fewer than two decoded frames'
          : visible === 0 && slowChanges < 2
            ? 'no visible frame-to-frame change at phone scale'
            : longestAlternateRun >= 24 && longestAlternateRun / visible >= 0.8
              ? 'regular alternating duplicate frames dominate the visible motion; check for 30→60 conversion'
              : frames >= 120 && artChanges < 3 && slowChanges < 3
                ? 'no sustained artwork motion (single cut, brief flash, slides or titles only)'
                : longestHold >= 240
                  ? 'artwork unchanged for at least 4 s near frame ' + holdFrom
                  : null;
      return {
        frames,
        slowChanges,
        artChanges,
        longestHold,
        holdFrom,
        visibleChanges: visible,
        strongestChangedPixels: strongest,
        longestAlternateRun,
        problem,
      };
    },
  };
}

// Exclude cuts by resetting both baselines at each scene boundary.
// A short deliberate hold is diagnostic only. At 60 fps a two-second
// scene must contain more than two isolated jumps in the artwork band.
export function sceneMotionCounter(timeline, register) {
  const {fps, scenes, totalFrames} = timeline;
  if (fps !== 60 || !Array.isArray(scenes) || !scenes.length) throw Error('expected a 60 fps scene timeline');
  let expected = 0;
  const ids = new Set();
  for (const scene of scenes) {
    if (
      !scene?.id ||
      ids.has(scene.id) ||
      scene.from !== expected ||
      !Number.isSafeInteger(scene.durationInFrames) ||
      scene.durationInFrames < 1
    )
      throw Error('invalid or disjoint scene at frame ' + expected);
    ids.add(scene.id);
    expected += scene.durationInFrames;
  }
  if (expected !== totalFrames) throw Error('scene duration sum disagrees with timeline');
  const ordered = register?.productionFlowVersion !== undefined;
  const evidence = scenes.map(scene => {
    const direction = register?.eventDirection?.scenes?.[scene.id];
    if (ordered) {
      const issues = actionPlanProblems(scene, direction);
      if (issues.length) throw Error(scene.id + ': ' + issues.join(', '));
    }
    return actionEvidence(scene, direction, ordered);
  });
  let index = 0,
    frames = 0,
    counter = motionCounter();
  const results = [];
  return {
    add(frame) {
      const scene = scenes[index];
      frames++;
      if (!scene) return;
      evidence[index].add(frames - 1 - scene.from, frame);
      counter.add(frame);
      if (frames !== scene.from + scene.durationInFrames) return;
      const stats = counter.finish();
      const quiet = stats.artChanges < 3 && stats.slowChanges < 3;
      const actions = evidence[index].results;
      const missing = actions.filter((a) => a.problem).map((a) => a.problem);
      results.push({
        id: scene.id,
        from: scene.from,
        ...stats,
        actions,
        holdFrom: scene.from + stats.holdFrom,
        problem: missing.length
          ? missing.join('; ')
          : stats.frames >= 2 * fps && quiet
            ? 'no sustained central motion inside scene'
            : stats.problem?.includes('30→60')
              ? stats.problem
              : null,
      });
      index++;
      counter = motionCounter();
    },
    finish() {
      const failed = results.filter((s) => s.problem);
      return {
        scenes: results,
        problem:
          frames !== expected
            ? `decoded ${frames} frames, expected ${expected}`
            : failed.length
              ? failed.map((s) => `${s.id} @ ${s.from}: ${s.problem}`).join('; ')
              : null,
      };
    },
  };
}

export async function inspectExportMotion(file, timeline, register) {
  const shots = timeline ? sceneMotionCounter(timeline, register) : null;
  const count = motionCounter();
  const ff = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-v',
      'error',
      '-xerror',
      '-nostdin',
      '-threads',
      '2',
      '-i',
      file,
      '-map',
      '0:v:0',
      '-an',
      '-sn',
      '-vf',
      `scale=${WIDTH}:${HEIGHT}:flags=area,format=gray`,
      '-filter_threads',
      '1',
      ...ffmpegPassthroughArgs(),
      '-threads',
      '1',
      '-f',
      'rawvideo',
      '-',
    ],
    {stdio: ['ignore', 'pipe', 'pipe']},
  );
  let error = '';
  ff.stderr.on('data', (data) => {
    error = (error + data).slice(-2000);
  });
  const done = new Promise((resolve) => {
    ff.on('error', (e) => resolve({error: e.message}));
    ff.on('close', (code) => resolve({code}));
  });
  let rest = Buffer.alloc(0);
  for await (const data of ff.stdout) {
    const buf = rest.length ? Buffer.concat([rest, data]) : data;
    let offset = 0;
    for (; offset + SIZE <= buf.length; offset += SIZE) {
      const frame = buf.subarray(offset, offset + SIZE);
      count.add(frame);
      shots?.add(frame);
    }
    rest = buf.subarray(offset);
  }
  const status = await done;
  if (status.code !== 0 || rest.length)
    throw new Error('motion decode failed: ' + (status.error || error || 'truncated frame'));
  const global = count.finish();
  if (!shots) return global;
  const local = shots.finish();
  return {...global, scenes: local.scenes, problem: local.problem ?? global.problem};
}
