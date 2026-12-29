import {spawn, execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {ffmpegPassthroughArgs} from './ffmpeg-compat.mjs';

export const EXTENDED_QA_SCHEMA = 'wasat.qa-extended.v2';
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
    throw new Error('Missing frame coverage for static check');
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
      runs.push({
        startSeconds: Number(runStart.toFixed(3)),
        endSeconds: Number(runEnd.toFixed(3)),
        durationSeconds,
      });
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
    maxLagSeconds = 0.25,
    minChangedFraction = 0.004,
    minMeanColor = 0.16,
  } = {},
) {
  if (!Array.isArray(windows) || windows.length === 0) {
    return {
      windows: [],
      defects: [{code: 'missing-windows', message: 'Нет проверяемых интервалов.'}],
      syncedRatio: null,
    };
  }
  const sorted = [...samples].sort((a, b) => a.timeSeconds - b.timeSeconds);
  if (
    sorted.some(
      (s, i) =>
        s.rgb?.length !== width * height * 3 ||
        !finite(s.timeSeconds) ||
        (i && (s.timeSeconds <= sorted[i - 1].timeSeconds || s.timeSeconds - sorted[i - 1].timeSeconds > 0.251)),
    )
  )
    throw Error('Incomplete or invalid frame sampling');
  const results = [];
  const defects = [];

  for (const w of windows) {
    const region = w.region;
    if (
      !Array.isArray(region) ||
      region.length !== 4 ||
      !region.every(finite) ||
      region[0] < graphicsBand[0] ||
      region[1] < graphicsBand[1] ||
      region[2] > graphicsBand[2] ||
      region[3] > graphicsBand[3] ||
      region[2] <= region[0] ||
      region[3] <= region[1] ||
      !finite(w.startSeconds) ||
      !finite(w.endSeconds) ||
      w.startSeconds < 0 ||
      w.endSeconds <= w.startSeconds ||
      sorted.length < 2 ||
      sorted[0].timeSeconds > w.startSeconds ||
      sorted.at(-1).timeSeconds + (w.frameSeconds ?? 0) + 1e-6 < w.endSeconds
    ) {
      defects.push({
        code: 'missing-action-evidence',
        id: w.id,
        message: `Нет области действия или полного интервала ${w.id}`,
      });
      results.push({id: w.id, synced: false});
      continue;
    }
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
      if (
        curr.timeSeconds < lo ||
        curr.timeSeconds > hi ||
        prev.timeSeconds < w.sceneStart ||
        curr.timeSeconds >= w.sceneEnd
      )
        continue;
      const diff = measureRegionDiff(prev.rgb, curr.rgb, region, {width, height, threshold: 10});
      if (diff.changedFraction > peakChanged || diff.meanColor > peakMean) {
        peakChanged = Math.max(peakChanged, diff.changedFraction);
        peakMean = Math.max(peakMean, diff.meanColor);
        peakTime = curr.timeSeconds;
      }
      if (curr.timeSeconds >= w.startSeconds && curr.timeSeconds < w.endSeconds) {
        windowChanged = Math.max(windowChanged, diff.changedFraction);
        windowMean = Math.max(windowMean, diff.meanColor);
      }
    }

    const activeInWindow = windowChanged >= minChangedFraction || windowMean >= minMeanColor;
    const activeNearby = peakChanged >= minChangedFraction || peakMean >= minMeanColor;
    const lagSeconds =
      peakTime === null
        ? null
        : Number(Math.max(0, w.startSeconds - peakTime, peakTime - w.endSeconds).toFixed(3));
    const synced = activeInWindow || (activeNearby && lagSeconds !== null && lagSeconds <= maxLagSeconds);

    results.push({
      id: w.id,
      region,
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
    syncedRatio: syncedCount / results.length,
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
    const err = vc.anchorErrorPx;
    const continuous = vc.phaseContinuous === true;
    const issues = [];
    if (!finite(vc.fromAzimuth) || !finite(vc.toAzimuth) || !finite(delta) || delta < minAzimuthDeltaDeg) {
      issues.push(`fake-angle-cut: Δазимут ${delta.toFixed(1)}° < ${minAzimuthDeltaDeg}°`);
      defects.push({
        code: 'fake-angle-cut',
        beat: beat.id,
        message: `Бит «${beat.id}»: подмена смены ракурса плоским зумом/сдвигом (Δазимут ${delta.toFixed(1)}° < ${minAzimuthDeltaDeg}°).`,
      });
    }
    if (!finite(err) || err < 0 || err > maxAnchorErrorPx) {
      issues.push(`anchor-drift: ошибка выноски ${Number(err).toFixed(3)} px > ${maxAnchorErrorPx} px`);
      defects.push({
        code: 'view-cut-anchor-drift',
        beat: beat.id,
        message: `Бит «${beat.id}»: смещение выноски при смене ракурса ${Number(err).toFixed(3)} px > ${maxAnchorErrorPx} px.`,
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
    checked.push({
      beat: beat.id,
      fromAzimuth: vc.fromAzimuth,
      toAzimuth: vc.toAzimuth,
      deltaAzimuthDeg: delta,
      anchorErrorPx: err,
      ok: issues.length === 0,
    });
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
    if (
      !file ||
      typeof file !== 'string' ||
      path.basename(file) !== file ||
      !/\.png$/i.test(file) ||
      !existsSync(path.join(refsDir, file))
    ) {
      missing.push({sceneId, ref: file ?? null, reason: 'missing-ref-file'});
    } else if (!info?.rationale || !String(info.rationale).trim()) {
      missing.push({sceneId, ref: file, reason: 'missing-rationale'});
    }
  }
  if (!entries.length) missing.push({sceneId: '*', ref: null, reason: 'empty-map'});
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
export function windowsFromTimeline(timeline, regions = {}) {
  const {fps, scenes} = timeline;
  const out = [];
  for (const scene of scenes) {
    const start = scene.from / fps;
    const voiced =
      (scene.audioMode ?? (scene.audio ? 'voiced' : scene.audio === '' ? 'silent' : timeline.audioMode)) ===
      'voiced';
    const pages = scene.pages ?? scene.captions ?? [];
    const nested = pages.flatMap((p) => p.words ?? []);
    const items = voiced ? (nested.length ? nested : (scene.words ?? [])) : pages;
    if (!items.length || (voiced && pages.some((p) => !p.words?.length))) {
      throw new Error(`${scene.id}: missing ${voiced ? 'word' : 'caption'} timing`);
    }
    let previous = -1;
    for (const [i, item] of items.entries()) {
      const first = item.startFrame ?? (item.startMs * fps) / 1000;
      const last = item.endFrame ?? (item.endMs * fps) / 1000;
      const text = String(item.text ?? item.display ?? '').trim();
      if (
        !text ||
        !finite(first) ||
        !finite(last) ||
        first < 0 ||
        first < previous ||
        last <= first ||
        last > scene.durationInFrames ||
        (voiced && item.status !== 'verified')
      ) {
        throw new Error(`${scene.id}/${i}: invalid or unverified timing`);
      }
      previous = first;
      out.push({
        id: `${scene.id}:${voiced ? 'w' : 'c'}${i}`,
        scene: scene.id,
        text,
        region: regions[scene.id],
        mode: voiced ? 'voiced-words' : 'silent-fragment',
        frameSeconds: 1 / fps,
        sceneStart: start,
        sceneEnd: start + scene.durationInFrames / fps,
        startSeconds: start + first / fps,
        endSeconds: start + last / fps,
      });
    }
  }
  return out;
}

// Verify the actual stream, not just the authoring plan. Decode once, including
// the last source frame and all requested probes (even between regular samples).
export function probeTimeline(file, timeline) {
  const {streams} = JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-count_packets',
        '-show_entries',
        'stream=codec_type,width,height,avg_frame_rate,r_frame_rate,nb_read_packets,duration',
        '-of',
        'json',
        file,
      ],
      {encoding: 'utf8'},
    ),
  );
  const videos = streams.filter((s) => s.codec_type === 'video');
  const v = videos[0];
  const rate = (s) => {
    const [n, d] = s.split('/').map(Number);
    return n / d;
  };
  if (
    videos.length !== 1 ||
    v.width * 16 !== v.height * 9 ||
    rate(v.avg_frame_rate) !== timeline.fps ||
    rate(v.r_frame_rate) !== timeline.fps ||
    Number(v.nb_read_packets) !== timeline.totalFrames ||
    !finite(Number(v.duration)) ||
    Math.abs(Number(v.duration) * timeline.fps - timeline.totalFrames) > 0.5
  )
    throw new Error('MP4 does not cover the exact timeline (frames, duration, aspect or fps)');
  if ((timeline.hasAudio || timeline.audioMode === 'voiced') && !streams.some((s) => s.codec_type === 'audio'))
    throw new Error('Expected audio stream missing');
  return v;
}

export function samplingPlan({stepSeconds = 0.25, fps, totalFrames, probes = []}) {
  if (
    !finite(stepSeconds) ||
    stepSeconds < 0.1 ||
    stepSeconds > 0.25 ||
    !Number.isSafeInteger(fps) ||
    fps < 1 ||
    !Number.isSafeInteger(totalFrames) ||
    totalFrames < 2
  )
    throw new Error('Invalid sampling settings (step 0.1..0.25s, fps, totalFrames)');
  const stride = Math.max(1, Math.floor(fps * stepSeconds));
  if (probes.some((f) => !Number.isSafeInteger(f) || f < 0 || f >= totalFrames))
    throw Error('Invalid probe index');
  const extra = new Set([...probes, totalFrames - 1]);
  const frames = [];
  for (let f = 0; f < totalFrames; f++) if (f % stride === 0 || extra.has(f)) frames.push(f);
  const select = ['not(mod(n,' + stride + '))', ...Array.from(extra, (f) => 'eq(n,' + f + ')')].join('+');
  return {frames,select};
}

export async function sampleFrames360Step(videoPath, {stepSeconds = 0.25, fps, totalFrames, probes = []} = {}) {
  const {frames,select}=samplingPlan({stepSeconds,fps,totalFrames,probes});
  const frameBytes = PHONE_WIDTH * PHONE_HEIGHT * 3;

  const child = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-v',
      'error',
      '-nostdin',
      '-xerror',
      '-threads',
      '2',
      '-i',
      videoPath,
      '-an',
      '-sn',
      '-vf',
      `select='${select}',scale=${PHONE_WIDTH}:${PHONE_HEIGHT}:flags=area,format=rgb24`,
      ...ffmpegPassthroughArgs(),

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
          samples.push({frame: frames[idx], timeSeconds: frames[idx] / fps, rgb: buf});
          idx++;
          offset = 0;
          buf = Buffer.allocUnsafe(frameBytes);
        }
      }
    }
    const err = await done;
    if (err) throw new Error(err);
    if (offset || idx !== frames.length) throw new Error(`Incomplete decode: ${idx}/${frames.length}`);
    return samples;
  } finally {
    if (child.exitCode === null && !child.killed) child.kill();
  }
}

/**
 * 5) Hero occupancy & collapsed-scale detector inside GRAPHICS_BAND_360.
 * Samples the 4 corners of the graphics band to estimate background RGB, then measures the
 * bounding box and non-background area ratio so a 3D object shrunk to a speck (or blank band)
 * can never pass QA with 100/100.
 */
export function detectHeroOccupancy(
  sample,
  {
    width = PHONE_WIDTH,
    height = PHONE_HEIGHT,
    graphicsBand = GRAPHICS_BAND_360,
    colorThreshold = 14,
    minAreaFraction = 0.015,
    emptyAreaFraction = 0.004,
    minBoxWidthFraction = 0.14,
    minBoxHeightFraction = 0.1,
  } = {},
) {
  const expectedBytes = width * height * 3;
  if (!sample?.rgb || sample.rgb.length !== expectedBytes) {
    throw new Error('detectHeroOccupancy: invalid RGB24 frame buffer');
  }
  const [x0, y0, x1, y1] = clampRect(graphicsBand, width, height);
  const bw = Math.max(1, x1 - x0);
  const bh = Math.max(1, y1 - y0);

  // Estimate background color from average of the 4 inset corner samples inside the graphics band
  const cornerCoords = [
    [x0 + 2, y0 + 2],
    [x1 - 3, y0 + 2],
    [x0 + 2, y1 - 3],
    [x1 - 3, y1 - 3],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of cornerCoords) {
    const idx = (cy * width + cx) * 3;
    bgR += sample.rgb[idx];
    bgG += sample.rgb[idx + 1];
    bgB += sample.rgb[idx + 2];
  }
  bgR /= cornerCoords.length;
  bgG /= cornerCoords.length;
  bgB /= cornerCoords.length;

  let minX = x1;
  let minY = y1;
  let maxX = x0 - 1;
  let maxY = y0 - 1;
  let fgCount = 0;
  const total = bw * bh;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * width + x) * 3;
      const d = Math.max(
        Math.abs(sample.rgb[idx] - bgR),
        Math.abs(sample.rgb[idx + 1] - bgG),
        Math.abs(sample.rgb[idx + 2] - bgB),
      );
      if (d >= colorThreshold) {
        fgCount++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  const areaFraction = fgCount / total;
  const hasFg = fgCount > 0;
  const boxW = hasFg ? maxX - minX + 1 : 0;
  const boxH = hasFg ? maxY - minY + 1 : 0;
  const boxWidthFraction = boxW / bw;
  const boxHeightFraction = boxH / bh;
  const defects = [];

  if (areaFraction < emptyAreaFraction) {
    defects.push({
      code: 'empty-graphics-band',
      timeSeconds: sample.timeSeconds ?? 0,
      areaFraction: Number(areaFraction.toFixed(4)),
      message: `Пустая графическая зона в кадре (${(areaFraction * 100).toFixed(2)}% нефоновых пикселей).`,
    });
  } else if (
    areaFraction < minAreaFraction ||
    (boxWidthFraction < minBoxWidthFraction && boxHeightFraction < minBoxHeightFraction)
  ) {
    defects.push({
      code: 'collapsed-hero',
      timeSeconds: sample.timeSeconds ?? 0,
      areaFraction: Number(areaFraction.toFixed(4)),
      boxWidthFraction: Number(boxWidthFraction.toFixed(3)),
      boxHeightFraction: Number(boxHeightFraction.toFixed(3)),
      message: `Объект в кадре схлопнут или слишком мелок (площадь ${(areaFraction * 100).toFixed(2)}%, габариты ${(boxWidthFraction * 100).toFixed(1)}%×${(boxHeightFraction * 100).toFixed(1)}%).`,
    });
  }

  return {
    areaFraction: Number(areaFraction.toFixed(4)),
    box: hasFg ? [minX, minY, maxX, maxY] : null,
    boxWidthFraction: Number(boxWidthFraction.toFixed(3)),
    boxHeightFraction: Number(boxHeightFraction.toFixed(3)),
    defects,
  };
}

/**
 * 6) Beat-level hero occupancy audit across representative settled frames of each beat.
 * Checking beat result frames avoids false positives on brief wipe transitions while still
 * catching any blank graphics band or collapsed 3D hero before a report can pass.
 */
export function auditBeatsHeroOccupancy(beatFrames, opts = {}) {
  const checked = [];
  const defects = [];
  let minAreaFraction = Infinity;
  let maxAreaFraction = 0;

  for (const bf of beatFrames ?? []) {
    if (!bf?.rgb) throw Error('Missing hero sample');
    const res = detectHeroOccupancy({timeSeconds: bf.timeSeconds ?? 0, rgb: bf.rgb}, opts);
    if (res.areaFraction < minAreaFraction) minAreaFraction = res.areaFraction;
    if (res.areaFraction > maxAreaFraction) maxAreaFraction = res.areaFraction;
    checked.push({
      beat: bf.beat,
      timeSeconds: Number((bf.timeSeconds ?? 0).toFixed(3)),
      areaFraction: res.areaFraction,
      boxWidthFraction: res.boxWidthFraction,
      boxHeightFraction: res.boxHeightFraction,
      ok: res.defects.length === 0,
    });
    for (const d of res.defects) {
      defects.push({
        ...d,
        beat: bf.beat,
        message: `Бит «${bf.beat}» (${(bf.timeSeconds ?? 0).toFixed(2)} с): ${d.message}`,
      });
    }
  }

  return {
    checked,
    minAreaFraction: Number((Number.isFinite(minAreaFraction) ? minAreaFraction : 0).toFixed(4)),
    maxAreaFraction: Number(maxAreaFraction.toFixed(4)),
    defects,
  };
}
