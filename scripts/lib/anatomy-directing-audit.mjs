import {execFileSync, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {resolve} from 'node:path';
import {compareMontageToAnatomy, resolveAnatomyBenchmark} from './anatomy-reference-benchmarks.mjs';
import {ffmpegPassthroughArgs} from './ffmpeg-compat.mjs';
import {flattenDirectingEvents,hasEventPartitions} from './event-partitions.mjs';

export const DIRECTING_AUDIT_SCHEMA = 'wasat.directing-audit.v1';

// Standard 360x640 graphics band (1/3 scale of 1080x1920 safe graphics field [64..924, 439..1448]).
// Excludes title and subtitle regions so changing captions alone cannot disguise static or repeated graphics.
export const PHONE_WIDTH = 360;
export const PHONE_HEIGHT = 640;
export const GRAPHICS_BAND_360 = Object.freeze([21, 146, 308, 483]);

const CAMERA_ONLY_PROPERTIES = new Set(['camera', 'pan', 'zoom', 'cut', 'caption', 'camera-only']);
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const canon = (v) =>
  String(v ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const ratio = (s) => {
  const [a, b] = String(s).split('/').map(Number);
  return a / b;
};

async function fileSha256(file) {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}

function clampRect(box, width = PHONE_WIDTH, height = PHONE_HEIGHT) {
  const x0 = Math.max(0, Math.min(width, Math.round(box[0])));
  const y0 = Math.max(0, Math.min(height, Math.round(box[1])));
  const x1 = Math.max(0, Math.min(width, Math.round(box[2])));
  const y1 = Math.max(0, Math.min(height, Math.round(box[3])));
  if (x1 <= x0 || y1 <= y0) throw new Error(`Invalid pixel region [${box.join(', ')}]`);
  return [x0, y0, x1, y1];
}

export const STAGE_WIDTH = 1080;
export const STAGE_HEIGHT = 1920;

export function scaleBoxToPhone(
  box,
  {width = PHONE_WIDTH, height = PHONE_HEIGHT, sourceWidth = STAGE_WIDTH, sourceHeight = STAGE_HEIGHT} = {},
) {
  if (!Array.isArray(box) || box.length !== 4 || !box.every(finite) || box[2] <= box[0] || box[3] <= box[1]) {
    throw new Error('Witness box must be [x0, y0, x1, y1] with positive width and height');
  }
  const sx = width / sourceWidth;
  const sy = height / sourceHeight;
  return clampRect([box[0] * sx, box[1] * sy, box[2] * sx, box[3] * sy], width, height);
}

function pixelDiff(a, b, idx) {
  return Math.max(Math.abs(a[idx] - b[idx]), Math.abs(a[idx + 1] - b[idx + 1]), Math.abs(a[idx + 2] - b[idx + 2]));
}

function inAnyRegion(x, y, regions) {
  for (const [x0, y0, x1, y1] of regions) {
    if (x >= x0 && x < x1 && y >= y0 && y < y1) return true;
  }
  return false;
}

/**
 * Measures RGB24 pixel change inside declared working-node witness regions vs
 * outside-witness background inside the graphics band (excluding title/subtitle bands).
 * Catches: moving background with static working node, static frame, transient flash, and background distraction.
 */
export function analyzeBeatRegions(
  beforeRgb,
  actionRgb,
  resultRgb,
  holdRgb,
  witnessRegions,
  {
    width = PHONE_WIDTH,
    height = PHONE_HEIGHT,
    sourceWidth = STAGE_WIDTH,
    sourceHeight = STAGE_HEIGHT,
    graphicsBand = GRAPHICS_BAND_360,
  } = {},
) {
  const expectedBytes = width * height * 3;
  for (const [name, buf] of [
    ['beforeRgb', beforeRgb],
    ['actionRgb', actionRgb],
    ['resultRgb', resultRgb],
    ['holdRgb', holdRgb],
  ]) {
    if (!buf || buf.length !== expectedBytes) {
      throw new Error(`${name} must be ${width}x${height} RGB24 (${expectedBytes} bytes)`);
    }
  }
  if (!Array.isArray(witnessRegions) || witnessRegions.length === 0) {
    throw new Error('At least one witness region is required to analyze a beat');
  }
  const regions = witnessRegions.map((r) => scaleBoxToPhone(r, {width, height, sourceWidth, sourceHeight}));
  const [gx0, gy0, gx1, gy1] = clampRect(graphicsBand, width, height);

  let nodePixels = 0;
  let nodeActionChanged = 0;
  let nodeActionColor = 0;
  let nodeResultChanged = 0;
  let nodeResultColor = 0;
  let nodePersisted = 0;
  let nodeHeldChanged = 0;
  let nodeHeldColor = 0;

  let bgPixels = 0;
  let bgActionChanged = 0;
  let bgActionColor = 0;
  let bgResultChanged = 0;
  let bgResultColor = 0;

  for (let y = gy0; y < gy1; y++) {
    for (let x = gx0; x < gx1; x++) {
      const idx = (y * width + x) * 3;
      const dAct = pixelDiff(beforeRgb, actionRgb, idx);
      const dRes = pixelDiff(beforeRgb, resultRgb, idx);
      if (inAnyRegion(x, y, regions)) {
        nodePixels++;
        nodeActionColor += dAct;
        nodeResultColor += dRes;
        if (dAct >= 11) nodeActionChanged++;
        if (dRes >= 11) {
          nodeResultChanged++;
          const dHoldDiff = pixelDiff(resultRgb, holdRgb, idx);
          if (dHoldDiff <= Math.max(6, dRes * 0.35)) nodePersisted++;
        }
        const dHeld = pixelDiff(beforeRgb, holdRgb, idx);
        nodeHeldColor += dHeld;
        if (dHeld >= 11) nodeHeldChanged++;
      } else {
        bgPixels++;
        bgActionColor += dAct;
        bgResultColor += dRes;
        if (dAct >= 11) bgActionChanged++;
        if (dRes >= 11) bgResultChanged++;
      }
    }
  }

  if (nodePixels === 0) throw new Error('Witness regions do not intersect the graphics band');
  const bgDiv = Math.max(1, bgPixels);
  const workingNode = {
    pixels: nodePixels,
    action: {fraction: nodeActionChanged / nodePixels, meanColor: nodeActionColor / nodePixels},
    result: {
      fraction: nodeResultChanged / nodePixels,
      meanColor: nodeResultColor / nodePixels,
      persistentFraction: nodePersisted / nodePixels,
    },
    held: {fraction: nodeHeldChanged / nodePixels, meanColor: nodeHeldColor / nodePixels},
  };
  const background = {
    pixels: bgPixels,
    action: {fraction: bgActionChanged / bgDiv, meanColor: bgActionColor / bgDiv},
    result: {fraction: bgResultChanged / bgDiv, meanColor: bgResultColor / bgDiv},
  };

  const isActive = (m) => m.fraction >= 0.022 && m.meanColor >= 0.6;
  const nodeActed = isActive(workingNode.action);
  const nodeResulted = isActive(workingNode.result);
  const nodeHeld = isActive(workingNode.held) && workingNode.result.persistentFraction >= 0.022;
  const bgMoved = background.action.fraction >= 0.04 && background.action.meanColor >= 1.2;
  const bgResultMoved = background.result.fraction >= 0.04 && background.result.meanColor >= 1.2;

  const signalToBackgroundRatio =
    workingNode.action.meanColor / Math.max(background.action.meanColor, 0.05);

  const defects = [];
  const warnings = [];

  if (!nodeActed && !nodeResulted && (bgMoved || bgResultMoved)) {
    defects.push({
      code: 'static-working-node-moving-bg',
      message: `Рабочий узел неподвижен (action=${(workingNode.action.fraction * 100).toFixed(1)}%), пока фон активно движется (${(Math.max(background.action.fraction, background.result.fraction) * 100).toFixed(1)}%).`,
    });
  } else if (!nodeActed && !nodeResulted) {
    defects.push({
      code: 'no-visible-change',
      message: 'В области рабочего узла нет заметного визуального изменения между началом, действием и итогом.',
    });
  } else if (nodeActed && (!nodeResulted || !nodeHeld)) {
    defects.push({
      code: 'transient-flash',
      message: `Изменение узла исчезает до удержания результата (persistent=${(workingNode.result.persistentFraction * 100).toFixed(1)}%).`,
    });
  } else if (bgMoved && background.action.meanColor > workingNode.action.meanColor * 3.5) {
    warnings.push({
      code: 'background-distraction',
      message: `Фоновое движение в ${(background.action.meanColor / Math.max(workingNode.action.meanColor, 0.01)).toFixed(1)}× сильнее рабочего узла.`,
    });
  }

  return {
    workingNode,
    background,
    signalToBackgroundRatio,
    nodeActed,
    nodeResulted,
    nodeHeld,
    defects,
    warnings,
  };
}

/**
 * Compares consecutive beats' 360x640 graphics-band pixels (excluding captions/titles)
 * to catch repeated illustrations pretending to be new visual explanation beats.
 */
export function detectRepeatedIllustrations(
  beatFrames,
  {
    width = PHONE_WIDTH,
    height = PHONE_HEIGHT,
    graphicsBand = GRAPHICS_BAND_360,
    minDiffFraction = 0.028,
    minMeanColor = 0.85,
  } = {},
) {
  const [gx0, gy0, gx1, gy1] = clampRect(graphicsBand, width, height);
  const bandPixels = (gx1 - gx0) * (gy1 - gy0);
  const expectedBytes = width * height * 3;
  const pairs = [];
  const defects = [];

  for (let i = 1; i < beatFrames.length; i++) {
    const prev = beatFrames[i - 1];
    const curr = beatFrames[i];
    if (!prev?.rgb || !curr?.rgb || prev.rgb.length !== expectedBytes || curr.rgb.length !== expectedBytes) {
      throw new Error(`Invalid beat frame buffer at index ${i}`);
    }
    let changed = 0;
    let colorSum = 0;
    for (let y = gy0; y < gy1; y++) {
      for (let x = gx0; x < gx1; x++) {
        const idx = (y * width + x) * 3;
        const d = pixelDiff(prev.rgb, curr.rgb, idx);
        colorSum += d;
        if (d >= 11) changed++;
      }
    }
    const diffFraction = changed / bandPixels;
    const meanColor = colorSum / bandPixels;
    const repeated = !curr.reprise && diffFraction < minDiffFraction && meanColor < minMeanColor;
    pairs.push({
      fromBeat: prev.beat,
      toBeat: curr.beat,
      diffFraction,
      meanColor,
      reprise: Boolean(curr.reprise),
      repeated,
    });
    if (repeated) {
      defects.push({
        code: 'repeated-illustration',
        beat: curr.beat,
        fromBeat: prev.beat,
        message: `Бит «${curr.beat}» повторяет иллюстрацию «${prev.beat}» (отличие графики ${(diffFraction * 100).toFixed(2)}%, Δцвет=${meanColor.toFixed(2)}).`,
      });
    }
  }
  return {pairs, defects};
}

/**
 * Pure structural Stage 3 audit of directing plan: weak metaphors, camera-only beats,
 * repeated action/result claims, anchor handoff continuity, hook timing, static gaps,
 * beat readability, cadence monotony, and mute-first clarity.
 */
export function auditDirectingPlan(plan, {profile = 'default', strict = false} = {}) {
  plan=flattenDirectingEvents(plan);
  const b = resolveAnatomyBenchmark(profile);
  if (!plan || !finite(plan.fps) || plan.fps <= 0 || !Array.isArray(plan.beats) || plan.beats.length === 0) {
    throw new Error('Directing plan requires positive fps and at least one beat');
  }
  const fps = plan.fps;
  const defects = [];
  const warnings = [];
  const seenIds = new Set();
  const seenActionResults = new Map();

  let cursorSeconds = 0;
  let firstActiveSeconds = Infinity;
  let lastResultSeconds = 0;
  let maxResultGapSeconds = 0;
  let minBeatSeconds = Infinity;
  let minResultHoldSeconds = Infinity;
  let minWitnessPhonePx = Infinity;

  let activeBeats = 0;
  let cameraOnlyBeatCount = 0;
  let uncoupledMetaphorCount = 0;
  let repeatedActionResultCount = 0;
  let rushedBeatCount = 0;
  let longStaticGapCount = 0;
  let muteClearBeats = 0;
  let interiorTransitions = 0;
  let continuousTransitions = 0;

  const beatDurations = [];
  const beatKinds = [];
  let prevBeat = null;

  for (const [idx, beat] of plan.beats.entries()) {
    const id = text(beat?.id) ? beat.id.trim() : `beat-${idx}`;
    if (seenIds.has(id)) {
      defects.push({code: 'duplicate-beat-id', beat: id, message: `Повторяющийся идентификатор бита «${id}».`});
    }
    seenIds.add(id);

    const startSec = finite(beat.startSeconds) ? beat.startSeconds : cursorSeconds;
    const endSec = finite(beat.endSeconds) ? beat.endSeconds : beat.until;
    if (!finite(startSec) || !finite(endSec) || endSec <= startSec) {
      defects.push({code: 'invalid-timing', beat: id, message: `Неверный временной интервал бита «${id}».`});
      continue;
    }
    if (Math.abs(startSec - cursorSeconds) > 1e-3) {
      defects.push({
        code: 'timeline-gap',
        beat: id,
        message: `Разрыв или наложение таймлайна перед битом «${id}» (${cursorSeconds.toFixed(2)} с -> ${startSec.toFixed(2)} с).`,
      });
    }
    cursorSeconds = endSec;
    const duration = endSec - startSec;
    beatDurations.push(duration);
    beatKinds.push(beat.kind ?? 'change');
    minBeatSeconds = Math.min(minBeatSeconds, duration);

    const isPauseOrHold = beat.kind === 'pause' || beat.kind === 'hold' || beat.kind === 'reprise';
    const changes = Array.isArray(beat.changes) ? beat.changes : [];
    const nonCameraChanges = changes.filter((c) => c && !CAMERA_ONLY_PROPERTIES.has(c.property));

    // Witness phone-size check.
    const sourceWidth = finite(plan.width) && plan.width > 0 ? plan.width : STAGE_WIDTH;
    const sourceHeight = finite(plan.height) && plan.height > 0 ? plan.height : STAGE_HEIGHT;
    const witnesses = Array.isArray(beat.witnesses) ? beat.witnesses : [];
    for (const w of witnesses) {
      if (Array.isArray(w?.box) && w.box.length === 4 && w.box.every(finite)) {
        const phoneBox = scaleBoxToPhone(w.box, {sourceWidth, sourceHeight});
        const minSide = Math.min(phoneBox[2] - phoneBox[0], phoneBox[3] - phoneBox[1]);
        minWitnessPhonePx = Math.min(minWitnessPhonePx, minSide);
      }
    }

    if (!isPauseOrHold) {
      // 1. Camera-only / zoom-only beat claiming to be an active step.
      if (changes.length === 0 || nonCameraChanges.length === 0) {
        cameraOnlyBeatCount++;
        defects.push({
          code: 'camera-only-beat',
          beat: id,
          message: `Бит «${id}» меняет только камеру/зум/подпись без изменения состояния рабочего объекта.`,
        });
      } else {
        activeBeats++;
      }

      // 2. Weak / uncoupled metaphor check.
      if (beat.metaphor) {
        const hasMechanism = text(beat.metaphor.mechanism) && text(beat.metaphor.mapsTo);
        const hasLinks =
          Array.isArray(beat.evidenceLinks) &&
          beat.evidenceLinks.length > 0 &&
          beat.evidenceLinks.every((l) => text(l?.actionPart) && text(l?.resultPart));
        if (!hasMechanism || !hasLinks) {
          uncoupledMetaphorCount++;
          defects.push({
            code: 'uncoupled-metaphor',
            beat: id,
            message: `Метафора в бите «${id}» не привязана к причинным звеньям (нужны mechanism, mapsTo и evidenceLinks).`,
          });
        }
      }

      // 3. Repeated action/result across beats (even non-adjacent).
      const actionKey = `${canon(beat.action)}::${canon(beat.result)}`;
      if (text(beat.action) && text(beat.result)) {
        if (seenActionResults.has(actionKey) && !beat.reprise) {
          repeatedActionResultCount++;
          defects.push({
            code: 'repeated-action-result',
            beat: id,
            fromBeat: seenActionResults.get(actionKey),
            message: `Бит «${id}» повторяет действие и результат бита «${seenActionResults.get(actionKey)}».`,
          });
        } else {
          seenActionResults.set(actionKey, id);
        }
      }

      // 4. Mute-first visual clarity: distinct visible before & after states.
      const distinctStates = text(beat.before) && text(beat.after) && canon(beat.before) !== canon(beat.after);
      if (distinctStates && nonCameraChanges.length > 0) {
        muteClearBeats++;
      } else {
        defects.push({
          code: 'missing-mute-clarity',
          beat: id,
          message: `Бит «${id}» не задаёт различимые видимые состояния «до» и «после» без звука.`,
        });
      }

      // 5. Timing: action start, result time, hold duration, rushed beat.
      const actionAt = finite(beat.actionSeconds) ? beat.actionSeconds : startSec;
      const resultAt = finite(beat.resultSeconds) ? beat.resultSeconds : endSec - b.minResultHoldSeconds;
      const holdSeconds = endSec - resultAt;
      minResultHoldSeconds = Math.min(minResultHoldSeconds, holdSeconds);

      if (nonCameraChanges.length > 0 && firstActiveSeconds === Infinity) {
        firstActiveSeconds = actionAt;
      }

      if (duration < b.minBeatSeconds) {
        rushedBeatCount++;
        defects.push({
          code: 'rushed-beat',
          beat: id,
          message: `Бит «${id}» слишком короткий (${duration.toFixed(2)} с < ${b.minBeatSeconds} с).`,
        });
      }
      if (holdSeconds < b.minResultHoldSeconds - 1e-6) {
        rushedBeatCount++;
        defects.push({
          code: 'short-result-hold',
          beat: id,
          message: `В бите «${id}» итог удерживается всего ${holdSeconds.toFixed(2)} с (нужно >= ${b.minResultHoldSeconds} с).`,
        });
      }

      const gap = resultAt - lastResultSeconds;
      if (idx > 0) {
        maxResultGapSeconds = Math.max(maxResultGapSeconds, gap);
        if (gap > b.maxResultGapSeconds && !beat.justifiedReadingPause) {
          longStaticGapCount++;
          defects.push({
            code: 'long-static-gap',
            beat: id,
            message: `Пауза между видимыми результатами перед «${id}» составила ${gap.toFixed(2)} с (> ${b.maxResultGapSeconds} с) без обоснования.`,
          });
        }
      }
      lastResultSeconds = resultAt;
    } else {
      // Pause/hold must have an explicit reason and cannot exceed reading-pause limit.
      if (!text(beat.reason)) {
        defects.push({
          code: 'unjustified-pause',
          beat: id,
          message: `Пауза/удержание «${id}» требует явной режиссёрской причины.`,
        });
      }
      if (duration > b.maxResultGapSeconds) {
        longStaticGapCount++;
        defects.push({
          code: 'long-static-gap',
          beat: id,
          message: `Пауза «${id}» длится ${duration.toFixed(2)} с (> ${b.maxResultGapSeconds} с).`,
        });
      }
    }

    // 6. Transition & same-object continuity across adjacent beats.
    if (idx > 0 && prevBeat) {
      interiorTransitions++;
      const h = beat.handoff;
      const validFollow =
        h?.kind === 'follow' &&
        text(h.part) &&
        prevBeat.anchor === h.part &&
        beat.anchor === h.part;
      const validCut =
        h?.kind === 'cut' &&
        h.answerTo === prevBeat.id &&
        (beat.anchor === prevBeat.anchor || text(h.transfer));
      if (validFollow || validCut) {
        continuousTransitions++;
      } else {
        defects.push({
          code: 'broken-transition-continuity',
          beat: id,
          message: `Переход «${prevBeat.id} -> ${id}» не подтверждает сохранение объекта (follow) или причинную склейку (cut с answerTo/transfer).`,
        });
      }
    }
    prevBeat = beat;
  }

  // Opening hook check (0–2 s).
  if (!finite(firstActiveSeconds) || firstActiveSeconds > b.maxHookSeconds) {
    defects.push({
      code: 'late-hook',
      message: `Первое видимое действие начинается слишком поздно (${finite(firstActiveSeconds) ? firstActiveSeconds.toFixed(2) + ' с' : 'не найдено'}; ориентир <= ${b.maxHookSeconds} с).`,
    });
  }

  // Final payoff check.
  const lastBeat = plan.beats[plan.beats.length - 1];
  const hasPayoff = Boolean(plan.payoff?.closesQuestion && lastBeat && plan.payoff.beat === lastBeat.id && text(plan.payoff.answer));
  if (!hasPayoff) {
    defects.push({
      code: 'missing-payoff',
      message: 'Финальный бит не закрывает исходный вопрос ролика явным видимым ответом.',
    });
  }

  // Cadence monotony check: 4+ consecutive beats with near-identical duration (<= 0.12 s spread) and same kind.
  let monotonousRunCount = 0;
  for (let i = 0; i <= beatDurations.length - 4; i++) {
    const windowDur = beatDurations.slice(i, i + 4);
    const windowKind = beatKinds.slice(i, i + 4);
    const spread = Math.max(...windowDur) - Math.min(...windowDur);
    if (spread <= 0.12 && windowKind.every((k) => k === windowKind[0])) {
      monotonousRunCount++;
      const entry = {
        code: 'monotonous-cadence',
        beats: plan.beats.slice(i, i + 4).map((x) => x.id),
        message: `Монотонный ритм: 4 подряд бита с почти одинаковой длительностью (разброс ${spread.toFixed(2)} с).`,
      };
      if (strict) defects.push(entry);
      else warnings.push(entry);
      break;
    }
  }

  const totalBeats = plan.beats.length;
  const nonPauseBeats = plan.beats.filter((x) => !['pause', 'hold', 'reprise'].includes(x.kind)).length;
  const metrics = {
    fps,
    durationSeconds: Number(cursorSeconds.toFixed(3)),
    totalBeats,
    activeBeats,
    hookSeconds: finite(firstActiveSeconds) ? firstActiveSeconds : Infinity,
    hasPayoff,
    activeBeatRatio: totalBeats ? activeBeats / totalBeats : 0,
    muteVisualCoverage: nonPauseBeats ? muteClearBeats / nonPauseBeats : 0,
    transitionContinuityRatio: interiorTransitions ? continuousTransitions / interiorTransitions : 1,
    maxResultGapSeconds,
    minBeatSeconds: finite(minBeatSeconds) ? minBeatSeconds : 0,
    minResultHoldSeconds: finite(minResultHoldSeconds) ? minResultHoldSeconds : 0,
    minWitnessPhonePx: finite(minWitnessPhonePx) ? minWitnessPhonePx : 0,
    cameraOnlyBeatCount,
    uncoupledMetaphorCount,
    repeatedActionResultCount,
    rushedBeatCount,
    longStaticGapCount,
    monotonousRunCount,
    staticWorkingNodeCount: 0,
    repeatedIllustrationCount: 0,
    transientFlashCount: 0,
    minSignalToBgRatio: null,
    minPersistentFraction: null,
  };

  const benchmark = compareMontageToAnatomy(metrics, {profile});
  benchmark.score = null; // No decoded video, no numerical montage score.
  return {
    schema: DIRECTING_AUDIT_SCHEMA,
    mode: 'plan-only',
    status: defects.length === 0 && benchmark.blockingAxes.length === 0 ? 'pass' : 'needs-fixes',
    editorialApproval: false,
    independentReviewRequired: true,
    metrics,
    benchmark,
    defects,
    warnings,
  };
}

async function decodeFrames360(videoPath, frameIndexes) {
  const unique = [...new Set(frameIndexes)].sort((a, b) => a - b);
  const select = unique.map((n) => `eq(n,${n})`).join('+');
  const frameBytes = PHONE_WIDTH * PHONE_HEIGHT * 3;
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
      `select='${select}',scale=${PHONE_WIDTH}:${PHONE_HEIGHT}:flags=area,format=rgb24`,
      ...ffmpegPassthroughArgs(),
      '-threads',
      '1',
      '-frames:v',
      String(unique.length),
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
  const frames = new Map();
  let cursor = 0;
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
          frames.set(unique[cursor++], buf);
          offset = 0;
          buf = Buffer.allocUnsafe(frameBytes);
        }
      }
    }
    const err = await done;
    if (err) throw new Error(err);
    if (offset !== 0 || cursor !== unique.length) {
      throw new Error(`Expected ${unique.length} decoded frames, got ${cursor}`);
    }
    return frames;
  } finally {
    if (child.exitCode === null && !child.killed) child.kill();
  }
}

/**
 * Full Stage 3 automated directing audit over a real rendered MP4 and its directing plan:
 * - Verifies exact SHA-256 stability, 9:16 dimensions, fps, and decoded frame count.
 * - Runs structural metaphor/transition/pacing/retention audit.
 * - Decodes 360x640 RGB24 frames to detect moving-bg/static-working-node, transient flashes, and repeated illustrations.
 * - Compares quantitative results against the 6-axis Anatomy benchmark profile.
 */
export async function auditDirectingVideo(videoPath, plan, {profile = 'default', strict = false} = {}) {
  const partitioned=hasEventPartitions(plan);
  plan=flattenDirectingEvents(plan);
  const absolute = resolve(videoPath);
  const shaBefore = await fileSha256(absolute);
  const probed = JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-count_frames',
        '-show_entries',
        'stream=width,height,avg_frame_rate,nb_read_frames',
        '-of',
        'json',
        absolute,
      ],
      {encoding: 'utf8'},
    ),
  ).streams?.[0];

  const fps = plan.fps;
  const totalFrames = Number(probed?.nb_read_frames);
  if (!probed || probed.width * 16 !== probed.height * 9 || Math.abs(ratio(probed.avg_frame_rate) - fps) > 0.01) {
    throw new Error('Video dimensions (9:16) or fps do not match the directing plan');
  }
  if (!Number.isSafeInteger(totalFrames) || totalFrames < 4) {
    throw new Error('Video must contain at least 4 decoded frames');
  }

  const planReport = auditDirectingPlan(plan, {profile, strict});
  const last = plan.beats.at(-1);
  if (Math.round((last.endSeconds ?? last.until)*fps)!==totalFrames)
    throw Error('Directing plan does not cover the full MP4');
  const wanted = [];
  const beatProbeSpecs = [];
  for (const beat of plan.beats) {
    if (['pause', 'hold'].includes(beat.kind)) continue;
    const fBefore = Number.isSafeInteger(beat.frames?.[0])
      ? beat.frames[0]
      : Math.max(0, Math.min(totalFrames - 1, Math.round((beat.startSeconds ?? 0) * fps)));
    const fAction = Number.isSafeInteger(beat.frames?.[1])
      ? beat.frames[1]
      : Math.max(fBefore + 1, Math.min(totalFrames - 1, Math.round(((beat.actionSeconds ?? beat.startSeconds ?? 0) + (beat.resultSeconds ?? beat.endSeconds ?? 0)) * 0.5 * fps)));
    const fResult = Number.isSafeInteger(beat.frames?.[2])
      ? beat.frames[2]
      : Math.max(fAction + 1, Math.min(totalFrames - 1, Math.round((beat.resultSeconds ?? (beat.endSeconds - 0.4)) * fps)));
    const fHold = Number.isSafeInteger(beat.holdFrame)
      ? beat.holdFrame
      : Math.min(totalFrames - 1, Math.max(fResult + 1, Math.round((beat.endSeconds ?? 0) * fps) - 1));
    for (const f of [fBefore, fAction, fResult, fHold]) {
      if (!Number.isSafeInteger(f) || f < 0 || f >= totalFrames) {
        throw new Error(`Probe frame ${f} out of range [0, ${totalFrames - 1}] for beat ${beat.id}`);
      }
      wanted.push(f);
    }
    beatProbeSpecs.push({
      beat: beat.id,
      reprise: Boolean(beat.reprise),
      sceneFinal: !beat.eventScene||beat.eventFinal,
      frames: {before: fBefore, action: fAction, result: fResult, hold: fHold},
      witnessBoxes: (beat.witnesses ?? []).map((w) => w.box),
    });
  }

  const decoded = await decodeFrames360(absolute, wanted);
  const shaAfter = await fileSha256(absolute);
  if (shaBefore !== shaAfter) {
    throw new Error('Video file changed during directing audit');
  }

  const defects = [...planReport.defects];
  const warnings = [...planReport.warnings];
  const beatReports = [];
  const resultFramesForRepeatCheck = [];

  let staticWorkingNodeCount = 0;
  let transientFlashCount = 0;
  let minSignalToBgRatio = Infinity;
  let minPersistentFraction = Infinity;

  for (const spec of beatProbeSpecs) {
    const beforeRgb = decoded.get(spec.frames.before);
    const actionRgb = decoded.get(spec.frames.action);
    const resultRgb = decoded.get(spec.frames.result);
    const holdRgb = decoded.get(spec.frames.hold);

    const sourceWidth = finite(plan.width) && plan.width > 0 ? plan.width : STAGE_WIDTH;
    const sourceHeight = finite(plan.height) && plan.height > 0 ? plan.height : STAGE_HEIGHT;
    const regionReport = analyzeBeatRegions(beforeRgb, actionRgb, resultRgb, holdRgb, spec.witnessBoxes, {
      sourceWidth,
      sourceHeight,
    });
    for (const d of regionReport.defects) {
      if (d.code === 'static-working-node-moving-bg') staticWorkingNodeCount++;
      if (d.code === 'transient-flash') transientFlashCount++;
      defects.push({...d, beat: spec.beat});
    }
    for (const w of regionReport.warnings) {
      warnings.push({...w, beat: spec.beat});
    }
    minSignalToBgRatio = Math.min(minSignalToBgRatio, regionReport.signalToBackgroundRatio);
    minPersistentFraction = Math.min(minPersistentFraction, regionReport.workingNode.result.persistentFraction);
    beatReports.push({
      beat: spec.beat,
      frames: spec.frames,
      ...regionReport,
    });
    if(spec.sceneFinal)resultFramesForRepeatCheck.push({beat: spec.beat, reprise: spec.reprise, rgb: resultRgb});
  }

  const repeatReport = detectRepeatedIllustrations(resultFramesForRepeatCheck);
  for (const d of repeatReport.defects) defects.push(d);

  const metrics = {
    ...planReport.metrics,
    decodedFrames: totalFrames,
    measuredBeats: beatReports.length,
    staticWorkingNodeCount,
    transientFlashCount,
    repeatedIllustrationCount: repeatReport.defects.length,
    minSignalToBgRatio: finite(minSignalToBgRatio) ? minSignalToBgRatio : null,
    minPersistentFraction: finite(minPersistentFraction) ? minPersistentFraction : null,
  };
  const benchmark = compareMontageToAnatomy(metrics, {profile});
  if(partitioned)warnings.push({code:'extended-event-proof-required',message:'Multi-event numeric approval requires signed result and timeline-bound review:extended.'});
  if (defects.length || warnings.length || !beatReports.length || beatReports.length!==plan.beats.length)
    benchmark.score=null;

  return {
    schema: DIRECTING_AUDIT_SCHEMA,
    mode: 'video-and-plan',
    status: defects.length === 0 && benchmark.meetsAll ? 'pass' : 'needs-fixes',
    editorialApproval: false,
    independentReviewRequired: true,
    video: {
      path: absolute,
      sha256: shaBefore,
      width: probed.width,
      height: probed.height,
      fps,
      decodedFrames: totalFrames,
    },
    metrics,
    benchmark,
    beats: beatReports,
    illustrationPairs: repeatReport.pairs,
    defects,
    warnings,
  };
}
