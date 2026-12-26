import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {ffmpegPassthroughArgs} from './ffmpeg-compat.mjs';

export const EXTENDED_QA_SCHEMA = 'wasat.qa-extended.v1';
export const PHONE_WIDTH = 360;
export const PHONE_HEIGHT = 640;
// Graphics band at 360x640 scale (excludes top title/caption band y=0..169 and bottom footer y=495..640)
export const GRAPHICS_BAND_360 = Object.freeze([16, 170, 344, 482]);

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

function clampRect(box, width = PHONE_WIDTH, height = PHONE_HEIGHT) {
  const x0 = Math.max(0, Math.min(width, Math.round(box[0])));
  const y0 = Math.max(0, Math.min(height, Math.round(box[1])));
  const x1 = Math.max(0, Math.min(width, Math.round(box[2])));
  const y1 = Math.max(0, Math.min(height, Math.round(box[3])));
  if (x1 <= x0 || y1 <= y0) throw new Error(`Invalid pixel region [${box.join(', ')}]`);
  return [x0, y0, x1, y1];
}

function pixelDiff(a, b, idx) {
  return Math.max(Math.abs(a[idx] - b[idx]), Math.abs(a[idx + 1] - b[idx + 1]), Math.abs(a[idx + 2] - b[idx + 2]));
}

export function measureRegionDiff(
  rgbA,
  rgbB,
  region,
  {width = PHONE_WIDTH, height = PHONE_HEIGHT, threshold = 10} = {},
) {
  const [x0, y0, x1, y1] = clampRect(region, width, height);
  const total = Math.max(1, (x1 - x0) * (y1 - y0));
  let changed = 0;
  let colorSum = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * width + x) * 3;
      const d = pixelDiff(rgbA, rgbB, idx);
      colorSum += d;
      if (d >= threshold) changed++;
    }
  }
  return {changedFraction: changed / total, meanColor: colorSum / total, pixels: total};
}

/**
 * 1) Continuous sliding-window static-section detector over the whole MP4 (outside caption/footer bands).
 * Catches long frozen pauses hidden INSIDE declared beats or transitions.
 */
export function detectStaticRuns(
  samples,
  {
    width = PHONE_WIDTH,
    height = PHONE_HEIGHT,
    graphicsBand = GRAPHICS_BAND_360,
    maxStaticSeconds = 3.6,
    diffThreshold = 10,
    minChangedFraction = 0.0035,
    minMeanColor = 0.14,
  } = {},
) {
  if (!Array.isArray(samples) || samples.length < 2) {
    return {runs: [], maxStaticSecondsObserved: 0, defects: []};
  }
  const expectedBytes = width * height * 3;
  const sorted = [...samples].sort((a, b) => a.timeSeconds - b.timeSeconds);
  for (const s of sorted) {
    if (!s?.rgb || s.rgb.length !== expectedBytes || !finite(s.timeSeconds)) {
      throw new Error('detectStaticRuns: invalid frame sample buffer or timestamp');
    }
  }

  const runs = [];
  let runStart = null;
  let runEnd = null;
  let maxObserved = 0;

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const diff = measureRegionDiff(prev.rgb, curr.rgb, graphicsBand, {width, height, threshold: diffThreshold});
    const isStatic = diff.changedFraction < minChangedFraction && diff.meanColor < minMeanColor;
    if (isStatic) {
      if (runStart === null) runStart = prev.timeSeconds;
      runEnd = curr.timeSeconds;
      const dur = runEnd - runStart;
      if (dur > maxObserved) maxObserved = dur;
    } else if (runStart !== null) {
      const durationSeconds = Number((runEnd - runStart).toFixed(3));
      runs.push({startSeconds: Number(runStart.toFixed(3)), endSeconds: Number(runEnd.toFixed(3)), durationSeconds});
      runStart = null;
      runEnd = null;
    }
  }
  if (runStart !== null && runEnd !== null) {
    const durationSeconds = Number((runEnd - runStart).toFixed(3));
    runs.push({startSeconds: Number(runStart.toFixed(3)), endSeconds: Number(runEnd.toFixed(3)), durationSeconds});
  }

  const defects = runs
    .filter((r) => r.durationSeconds > maxStaticSeconds)
    .map((r) => ({
      code: 'static-segment',
      startSeconds: r.startSeconds,
      endSeconds: r.endSeconds,
      durationSeconds: r.durationSeconds,
      message: `Обнаружен статичный участок ${r.startSeconds.toFixed(2)}–${r.endSeconds.toFixed(2)} с (${r.durationSeconds.toFixed(2)} с > ${maxStaticSeconds.toFixed(2)} с) вне зоны субтитров.`,
    }));

  return {
    runs,
    maxStaticSecondsObserved: Number(maxObserved.toFixed(3)),
    defects,
  };
}

/**
 * 2) Global ALL-PAIRS repeated-composition detector across the full video (not just adjacent beats).
 * Catches recycled illustrations returning 1–3 scenes later without explicit reprise justification.
 */
export function detectGlobalRepeatedCompositions(
  beatFrames,
  {
    width = PHONE_WIDTH,
    height = PHONE_HEIGHT,
    graphicsBand = GRAPHICS_BAND_360,
    minDiffFraction = 0.025,
    minMeanColor = 0.8,
  } = {},
) {
  const expectedBytes = width * height * 3;
  for (const f of beatFrames) {
    if (!f?.rgb || f.rgb.length !== expectedBytes) {
      throw new Error(`detectGlobalRepeatedCompositions: invalid RGB buffer for beat "${f?.beat ?? '?'}"`);
    }
  }

  const pairs = [];
  const defects = [];
  for (let i = 0; i < beatFrames.length; i++) {
    for (let j = i + 1; j < beatFrames.length; j++) {
      const a = beatFrames[i];
      const b = beatFrames[j];
      const diff = measureRegionDiff(a.rgb, b.rgb, graphicsBand, {width, height, threshold: 11});
      const repeated =
        !b.reprise &&
        !a.allowSharedComposition &&
        !b.allowSharedComposition &&
        diff.changedFraction < minDiffFraction &&
        diff.meanColor < minMeanColor;
      const entry = {
        fromBeat: a.beat,
        toBeat: b.beat,
        adjacent: j === i + 1,
        diffFraction: Number(diff.changedFraction.toFixed(4)),
        meanColor: Number(diff.meanColor.toFixed(3)),
        repeated,
      };
      pairs.push(entry);
      if (repeated) {
        defects.push({
          code: entry.adjacent ? 'repeated-illustration' : 'non-adjacent-repeated-composition',
          fromBeat: a.beat,
          beat: b.beat,
          message: `Композиция «${b.beat}» повторяет «${a.beat}» (отличие графики ${(diff.changedFraction * 100).toFixed(2)}%, Δцвет=${diff.meanColor.toFixed(2)}).`,
        });
      }
    }
  }
  return {pairs, defects};
}

/**
 * 3) Unified word/fragment ↔ visual-action synchronization check.
 * Works identically in silent mode (fragment windows from timeline.json) and voiced mode
 * (exact ASR word timestamps when real MP3s are attached later).
 */
export function auditWordActionSync(
  windows,
  samples,
  {
    width = PHONE_WIDTH,
    height = PHONE_HEIGHT,
    graphicsBand = GRAPHICS_BAND_360,
    maxLagSeconds = 0.75,
    minChangedFraction = 0.004,
    minMeanColor = 0.16,
  } = {},
) {
  if (!Array.isArray(windows) || windows.length === 0) {
    return {windows: [], defects: [], syncedRatio: 1};
  }
  const sorted = [...samples].sort((a, b) => a.timeSeconds - b.timeSeconds);
  const results = [];
  const defects = [];

  for (const w of windows) {
    const region = w.region ?? graphicsBand;
    const lo = w.startSeconds - maxLagSeconds;
    const hi = w.endSeconds + maxLagSeconds;
    let peakChanged = 0;
    let peakMean = 0;
    let peakTime = null;
    let windowChanged = 0;
    let windowMean = 0;

    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      if (curr.timeSeconds < lo || prev.timeSeconds > hi) continue;
      const diff = measureRegionDiff(prev.rgb, curr.rgb, region, {width, height, threshold: 10});
      if (diff.changedFraction > peakChanged || diff.meanColor > peakMean) {
        peakChanged = Math.max(peakChanged, diff.changedFraction);
        peakMean = Math.max(peakMean, diff.meanColor);
        peakTime = curr.timeSeconds;
      }
      if (curr.timeSeconds >= w.startSeconds && prev.timeSeconds <= w.endSeconds) {
        windowChanged = Math.max(windowChanged, diff.changedFraction);
        windowMean = Math.max(windowMean, diff.meanColor);
      }
    }

    const activeInWindow = windowChanged >= minChangedFraction || windowMean >= minMeanColor;
    const activeNearby = peakChanged >= minChangedFraction || peakMean >= minMeanColor;
    const lagSeconds = peakTime === null ? null : Number(Math.max(0, w.startSeconds - peakTime, peakTime - w.endSeconds).toFixed(3));
    const synced = activeInWindow || (activeNearby && lagSeconds !== null && lagSeconds <= maxLagSeconds);

    results.push({
      id: w.id,
      text: w.text,
      mode: w.mode ?? 'silent-fragment',
      startSeconds: Number(w.startSeconds.toFixed(3)),
      endSeconds: Number(w.endSeconds.toFixed(3)),
      peakTimeSeconds: peakTime === null ? null : Number(peakTime.toFixed(3)),
      windowChangedFraction: Number(windowChanged.toFixed(4)),
      peakChangedFraction: Number(peakChanged.toFixed(4)),
      lagSeconds,
      synced,
    });

    if (!synced) {
      defects.push({
        code: 'word-action-desync',
        id: w.id,
        message: `Реплика/слово «${w.text}» (${w.startSeconds.toFixed(2)}–${w.endSeconds.toFixed(2)} с) не совпадает с видимым действием в кадре (пик ${(windowChanged * 100).toFixed(2)}%).`,
      });
    }
  }

  const syncedCount = results.filter((r) => r.synced).length;
  return {
    windows: results,
    syncedRatio: results.length ? Number((syncedCount / results.length).toFixed(3)) : 1,
    defects,
  };
}

/**
 * 4) Verifies every declared camera-angle cut in the plan is a genuine projection/azimuth change
 * (not disguised zoom/pan) with exact anchor fidelity.
 */
export function verifyPlanViewCuts(plan, {minAzimuthDeltaDeg = 10, maxAnchorErrorPx = 0.5} = {}) {
  const checked = [];
  const defects = [];
  for (const beat of plan?.beats ?? []) {
    const vc = beat?.viewCut;
    if (!vc) continue;
    const delta = Math.abs((vc.toAzimuth ?? 0) - (vc.fromAzimuth ?? 0));
    const err = vc.anchorErrorPx ?? 0;
    const continuous = vc.phaseContinuous !== false;
    const issues = [];
    if (!finite(delta) || delta < minAzimuthDeltaDeg) {
      issues.push(`fake-angle-cut: Δазимут ${delta.toFixed(1)}° < ${minAzimuthDeltaDeg}°`);
      defects.push({
        code: 'fake-angle-cut',
        beat: beat.id,
        message: `Бит «${beat.id}»: подмена смены ракурса плоским зумом/сдвигом (Δазимут ${delta.toFixed(1)}° < ${minAzimuthDeltaDeg}°).`,
      });
    }
    if (!finite(err) || err > maxAnchorErrorPx) {
      issues.push(`anchor-drift: ошибка выноски ${err.toFixed(3)} px > ${maxAnchorErrorPx} px`);
      defects.push({
        code: 'view-cut-anchor-drift',
        beat: beat.id,
        message: `Бит «${beat.id}»: смещение выноски при смене ракурса ${err.toFixed(3)} px > ${maxAnchorErrorPx} px.`,
      });
    }
    if (!continuous) {
      issues.push('phase-discontinuity');
      defects.push({
        code: 'view-cut-phase-jump',
        beat: beat.id,
        message: `Бит «${beat.id}»: скачок фазы механизма на склейке ракурсов.`,
      });
    }
    checked.push({beat: beat.id, fromAzimuth: vc.fromAzimuth, toAzimuth: vc.toAzimuth, deltaAzimuthDeg: delta, anchorErrorPx: err, ok: issues.length === 0});
  }
  return {checked, defects};
}

/**
 * 5) Validates per-scene mapping to real Anatomy reference plates in styles/anatomy/refs/.
 */
export function auditSceneAnatomyRefs(sceneRefs, refsDir) {
  const missing = [];
  const entries = Object.entries(sceneRefs ?? {});
  for (const [sceneId, info] of entries) {
    const file = info?.ref;
    if (!file || typeof file !== 'string' || !existsSync(path.join(refsDir, file))) {
      missing.push({sceneId, ref: file ?? null, reason: 'missing-ref-file'});
    } else if (!info?.rationale || !String(info.rationale).trim()) {
      missing.push({sceneId, ref: file, reason: 'missing-rationale'});
    }
  }
  const defects = missing.map((m) => ({
    code: 'missing-anatomy-ref',
    scene: m.sceneId,
    message: `Сцена «${m.sceneId}»: нет корректного эталона Anatomy (${m.ref ?? '—'}, ${m.reason}).`,
  }));
  return {count: entries.length, missing, defects};
}

/**
 * Extracts caption/word windows from timeline.json.
 * Uses exact word timings when present (voiced mode), otherwise silent fragment display windows.
 */
export function windowsFromTimeline(timeline) {
  const fps = timeline?.fps ?? 60;
  const out = [];
  for (const scene of timeline?.scenes ?? []) {
    const sceneStart = (scene.from ?? 0) / fps;
    const sceneEnd = sceneStart + (scene.durationInFrames ?? 0) / fps;
    if (Array.isArray(scene.words) && scene.words.length > 0 && scene.audioMode !== 'silent') {
      // Group words into short readable phrases (~1.5–2.5s) to align with visual actions
      const chunkSize = 4;
      for (let i = 0; i < scene.words.length; i += chunkSize) {
        const chunk = scene.words.slice(i, i + chunkSize);
        const startSec = sceneStart + (chunk[0].startMs ?? 0) / 1000;
        const endSec = sceneStart + (chunk[chunk.length - 1].endMs ?? 0) / 1000;
        out.push({
          id: `${scene.id}:w${i}`,
          scene: scene.id,
          mode: 'voiced-words',
          text: chunk.map((w) => String(w.text ?? '').trim()).join(' ').trim(),
          startSeconds: startSec,
          endSeconds: Math.max(startSec + 0.25, endSec),
        });
      }
      continue;
    }
    const captions =
      Array.isArray(scene.pages) && scene.pages.length > 0
        ? scene.pages
        : Array.isArray(scene.captions)
          ? scene.captions
          : [];
    for (let i = 0; i < captions.length; i++) {
      const c = captions[i];
      const next = captions[i + 1];
      const startSec = c.startMs !== undefined ? sceneStart + c.startMs / 1000 : sceneStart + (c.startFrame ?? 0) / fps;
      const endSec =
        c.endMs !== undefined
          ? sceneStart + c.endMs / 1000
          : c.endFrame !== undefined
            ? sceneStart + c.endFrame / fps
            : next
              ? sceneStart + (next.startFrame ?? (scene.durationInFrames ?? 0)) / fps
              : sceneEnd;
      const text = String(c.text ?? c.display ?? '').trim();
      if (!text) continue;
      out.push({
        id: `${scene.id}:c${i}`,
        scene: scene.id,
        mode: 'silent-fragment',
        text,
        startSeconds: startSec,
        endSeconds: Math.max(startSec + 0.25, endSec),
      });
    }
  }
  return out;
}

/**
 * Decodes evenly spaced 360x640 RGB24 frames across the entire MP4 (e.g. every 0.25 s).
 */
export async function sampleFrames360Step(videoPath, {stepSeconds = 0.25, maxSamples = 320} = {}) {
  const frameBytes = PHONE_WIDTH * PHONE_HEIGHT * 3;
  const outFps = 1 / Math.max(0.1, stepSeconds);
  const child = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-v',
      'error',
      '-nostdin',
      '-threads',
      '2',
      '-i',
      videoPath,
      '-an',
      '-sn',
      '-vf',
      `fps=${outFps.toFixed(4)},scale=${PHONE_WIDTH}:${PHONE_HEIGHT}:flags=area,format=rgb24`,
      ...ffmpegPassthroughArgs(),
      '-frames:v',
      String(maxSamples),
      '-c:v',
      'rawvideo',
      '-f',
      'rawvideo',
      '-',
    ],
    {stdio: ['ignore', 'pipe', 'pipe']},
  );
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (chunk) => {
    stderr = (stderr + chunk).slice(-4096);
  });
  const done = new Promise((resolveDone) => {
    child.once('error', (err) => resolveDone(String(err)));
    child.once('close', (code) => resolveDone(code === 0 ? null : stderr || `ffmpeg exited ${code}`));
  });
  const samples = [];
  let idx = 0;
  let offset = 0;
  let buf = Buffer.allocUnsafe(frameBytes);
  try {
    for await (const chunk of child.stdout) {
      for (let from = 0; from < chunk.length; ) {
        const count = Math.min(frameBytes - offset, chunk.length - from);
        chunk.copy(buf, offset, from, from + count);
        from += count;
        offset += count;
        if (offset === frameBytes) {
          samples.push({timeSeconds: Number((idx * stepSeconds).toFixed(3)), rgb: buf});
          idx++;
          offset = 0;
          buf = Buffer.allocUnsafe(frameBytes);
        }
      }
    }
    const err = await done;
    if (err) throw new Error(err);
    return samples;
  } finally {
    if (child.exitCode === null && !child.killed) child.kill();
  }
}
