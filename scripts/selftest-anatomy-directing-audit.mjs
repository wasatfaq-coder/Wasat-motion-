import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DIRECTING_AUDIT_SCHEMA,
  PHONE_HEIGHT,
  PHONE_WIDTH,
  analyzeBeatRegions,
  auditDirectingPlan,
  auditDirectingVideo,
  detectRepeatedIllustrations,
} from './lib/anatomy-directing-audit.mjs';
import {ANATOMY_BENCHMARKS, compareMontageToAnatomy} from './lib/anatomy-reference-benchmarks.mjs';

const CREAM = [245, 240, 232];
const INK = [35, 34, 38];
const CORAL = [232, 86, 62];
const MID = [168, 158, 144];
const DARK = [72, 74, 82];

function makeFrame(rects = [], bg = CREAM) {
  const buf = Buffer.allocUnsafe(PHONE_WIDTH * PHONE_HEIGHT * 3);
  for (let i = 0; i < buf.length; i += 3) {
    buf[i] = bg[0];
    buf[i + 1] = bg[1];
    buf[i + 2] = bg[2];
  }
  for (const [x0, y0, x1, y1, color] of rects) {
    for (let y = Math.max(0, y0); y < Math.min(PHONE_HEIGHT, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(PHONE_WIDTH, x1); x++) {
        const idx = (y * PHONE_WIDTH + x) * 3;
        buf[idx] = color[0];
        buf[idx + 1] = color[1];
        buf[idx + 2] = color[2];
      }
    }
  }
  return buf;
}

function writeMp4(outFile, frames, fps = 30) {
  const raw = Buffer.concat(frames);
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-s',
      `${PHONE_WIDTH}x${PHONE_HEIGHT}`,
      '-r',
      String(fps),
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-crf',
      '10',
      '-pix_fmt',
      'yuv420p',
      outFile,
    ],
    {input: raw, maxBuffer: 64 * 1024 * 1024},
  );
}

function basePlan() {
  return {
    fps: 30,
    payoff: {
      closesQuestion: true,
      beat: 'lock-confirm',
      answer: 'Замок фиксирует оттиск и подтверждает завершение цикла.',
    },
    beats: [
      {
        id: 'signal-launch',
        kind: 'change',
        startSeconds: 0,
        endSeconds: 1.2,
        actionSeconds: 0.2,
        resultSeconds: 0.7,
        frames: [0, 12, 21],
        holdFrame: 32,
        anchor: 'pulse',
        before: 'Импульс в источнике, трасса пуста',
        after: 'Импульс пришёл на вход привода',
        action: 'Сигнал проходит по каналу к приводу',
        result: 'Клапан привода активирован',
        changes: [{channel: 'pulse', property: 'position'}],
        witnesses: [{part: 'pulse', box: [150, 510, 450, 750]}],
        evidenceLinks: [{actionPart: 'pulse', resultPart: 'pulse'}],
      },
      {
        id: 'clamp-press',
        kind: 'change',
        startSeconds: 1.2,
        endSeconds: 2.7,
        actionSeconds: 1.4,
        resultSeconds: 2.1,
        frames: [36, 52, 63],
        holdFrame: 76,
        anchor: 'clamp',
        handoff: {kind: 'cut', answerTo: 'signal-launch', transfer: 'Импульс запускает шток привода'},
        before: 'Шток поднят, заготовка чистая',
        after: 'Прижим коснулся заготовки и оставил оттиск',
        action: 'Привод опускает шток до упора',
        result: 'На заготовке появляется коралловый оттиск',
        metaphor: {mechanism: 'Линейный привод с жёстким упором', mapsTo: 'Детерминированная запись результата'},
        changes: [{channel: 'clamp', property: 'position'}],
        witnesses: [{part: 'clamp', box: [300, 840, 660, 1140]}],
        evidenceLinks: [{actionPart: 'clamp', resultPart: 'clamp'}],
      },
      {
        id: 'lock-confirm',
        kind: 'change',
        startSeconds: 2.7,
        endSeconds: 4.0,
        actionSeconds: 2.9,
        resultSeconds: 3.4,
        frames: [81, 93, 102],
        holdFrame: 116,
        anchor: 'clamp',
        handoff: {kind: 'follow', part: 'clamp'},
        before: 'Стрелка контроля на нуле',
        after: 'Стрелка контроля в рабочем секторе, индикатор горит',
        action: 'Задержанная ветвь поворачивает стрелку контроля',
        result: 'Подтверждение цикла зафиксировано',
        changes: [{channel: 'gauge', property: 'tone'}],
        witnesses: [{part: 'clamp', box: [510, 990, 810, 1290]}],
        evidenceLinks: [{actionPart: 'clamp', resultPart: 'clamp'}],
      },
    ],
  };
}

function buildCleanFrames() {
  const frames = [];
  for (let f = 0; f < 120; f++) {
    if (f < 36) {
      // Beat 1: witness [50..150, 170..250] at 360x640
      const rects = [[54, 176, 146, 244, MID]];
      if (f >= 10 && f < 21) rects.push([72, 190, 128, 228, CORAL]);
      if (f >= 21) rects.push([92, 186, 144, 240, CORAL]);
      frames.push(makeFrame(rects));
    } else if (f < 81) {
      // Beat 2: witness [100..220, 280..380] at 360x640
      const rects = [
        [106, 286, 214, 318, DARK],
        [106, 352, 214, 376, MID],
      ];
      if (f >= 48 && f < 63) rects.push([126, 316, 194, 350, CORAL]);
      if (f >= 63) rects.push([116, 326, 204, 372, CORAL]);
      frames.push(makeFrame(rects));
    } else {
      // Beat 3: witness [170..270, 330..430] at 360x640
      const rects = [[176, 336, 264, 424, DARK]];
      if (f >= 90 && f < 102) rects.push([194, 354, 246, 404, MID]);
      if (f >= 102) rects.push([186, 346, 256, 416, CORAL]);
      frames.push(makeFrame(rects));
    }
  }
  return frames;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasat-directing-'));
try {
  // 1. Clean 3-beat Anatomy technical montage MP4 -> PASS.
  const plan = basePlan();
  const cleanMp4 = path.join(tmpDir, 'clean.mp4');
  writeMp4(cleanMp4, buildCleanFrames(), 30);
  const cleanReport = await auditDirectingVideo(cleanMp4, plan, {profile: 'technical'});
  assert.equal(cleanReport.schema, DIRECTING_AUDIT_SCHEMA);
  assert.equal(cleanReport.status, 'pass', `expected clean pass, got defects: ${JSON.stringify(cleanReport.defects)}`);
  assert.equal(cleanReport.editorialApproval, false, 'automated audit must never self-approve editorial release');
  assert.equal(cleanReport.independentReviewRequired, true);
  assert.equal(cleanReport.benchmark.meetsAll, true);
  assert.equal(cleanReport.benchmark.score, 100);
  for (const field of ['measuredBeats','minSignalToBgRatio','minPersistentFraction','decodedFrames','staticWorkingNodeCount']) {
    const incomplete = compareMontageToAnatomy({...cleanReport.metrics, [field]: null});
    assert.equal(incomplete.score, null);
    assert.equal(incomplete.meetsAll, false);
  }
  assert.equal(cleanReport.benchmark.axes.length, 6);
  assert.equal(cleanReport.metrics.staticWorkingNodeCount, 0);
  assert.equal(cleanReport.metrics.repeatedIllustrationCount, 0);
  assert.equal(cleanReport.metrics.transientFlashCount, 0);

  // 2. Negative MP4 #1: Moving background with static working node in Beat 2.
  const movingBgFrames = buildCleanFrames();
  for (let f = 36; f < 81; f++) {
    // Freeze Beat 2 witness [100..220, 280..380], animate huge background bars outside witness.
    const shift = ((f - 36) * 5) % 120;
    movingBgFrames[f] = makeFrame([
      [106, 286, 214, 318, DARK],
      [106, 352, 214, 376, MID],
      [24, 152 + shift, 92, 222 + shift, CORAL],
      [230, 160 + (120 - shift), 302, 230 + (120 - shift), INK],
    ]);
  }
  const movingBgMp4 = path.join(tmpDir, 'moving-bg-static-node.mp4');
  writeMp4(movingBgMp4, movingBgFrames, 30);
  const movingBgReport = await auditDirectingVideo(movingBgMp4, plan, {profile: 'technical'});
  assert.equal(movingBgReport.status, 'needs-fixes');
  assert.ok(
    movingBgReport.defects.some((d) => d.code === 'static-working-node-moving-bg' && d.beat === 'clamp-press'),
    'must catch static working node with moving background',
  );
  assert.ok(movingBgReport.benchmark.blockingAxes.includes('active-objects'));

  // 3. Negative MP4 #2: Repeated illustration across consecutive beats (title band changes, graphics identical).
  const repeatedFrames = buildCleanFrames();
  const frozenBeat2Result = repeatedFrames[70];
  for (let f = 81; f < 120; f++) {
    // Copy exact beat 2 graphics band, only alter the title header y=40..90 so captions cannot mask repeated art.
    const copy = Buffer.from(frozenBeat2Result);
    for (let y = 40; y < 90; y++) {
      for (let x = 30; x < 300; x++) {
        const idx = (y * PHONE_WIDTH + x) * 3;
        copy[idx] = INK[0];
        copy[idx + 1] = INK[1];
        copy[idx + 2] = INK[2];
      }
    }
    repeatedFrames[f] = copy;
  }
  const repeatPlan = basePlan();
  repeatPlan.beats[2].witnesses = [{part: 'clamp', box: [300, 840, 660, 1140]}];
  const repeatedMp4 = path.join(tmpDir, 'repeated-illustration.mp4');
  writeMp4(repeatedMp4, repeatedFrames, 30);
  const repeatedReport = await auditDirectingVideo(repeatedMp4, repeatPlan, {profile: 'technical'});
  assert.equal(repeatedReport.status, 'needs-fixes');
  assert.ok(
    repeatedReport.defects.some((d) => d.code === 'repeated-illustration' && d.beat === 'lock-confirm'),
    'must catch repeated illustration even when title band changes',
  );
  assert.ok(repeatedReport.benchmark.blockingAxes.includes('detail-and-staging'));

  // 4. Negative MP4 #3: Transient flash without persistent result hold.
  const flashFrames = buildCleanFrames();
  const baseBeat2 = makeFrame([
    [106, 286, 214, 318, DARK],
    [106, 352, 214, 376, MID],
  ]);
  for (let f = 36; f < 81; f++) {
    if (f >= 50 && f <= 55) {
      flashFrames[f] = makeFrame([
        [106, 286, 214, 318, DARK],
        [106, 352, 214, 376, MID],
        [116, 320, 204, 352, CORAL],
      ]);
    } else {
      flashFrames[f] = Buffer.from(baseBeat2);
    }
  }
  const flashMp4 = path.join(tmpDir, 'transient-flash.mp4');
  writeMp4(flashMp4, flashFrames, 30);
  const flashReport = await auditDirectingVideo(flashMp4, plan, {profile: 'technical'});
  assert.equal(flashReport.status, 'needs-fixes');
  assert.ok(
    flashReport.defects.some((d) => d.code === 'transient-flash' && d.beat === 'clamp-press'),
    'must catch transient flash that vanishes before hold',
  );
  assert.ok(flashReport.benchmark.blockingAxes.includes('visible-result'));

  // 5. Negative Plan #4: Uncoupled metaphor + camera-only beat + broken continuity + repeated action/result.
  const badMetaphorPlan = basePlan();
  badMetaphorPlan.beats[1].metaphor = {mechanism: 'Абстрактная волна', mapsTo: ''};
  badMetaphorPlan.beats[1].evidenceLinks = [];
  badMetaphorPlan.beats[1].changes = [{channel: 'cam', property: 'zoom'}];
  badMetaphorPlan.beats[1].handoff = {kind: 'cut', answerTo: 'wrong-beat'};
  badMetaphorPlan.beats[2].action = badMetaphorPlan.beats[0].action;
  badMetaphorPlan.beats[2].result = badMetaphorPlan.beats[0].result;
  const badPlanReport = auditDirectingPlan(badMetaphorPlan, {profile: 'social'});
  assert.equal(badPlanReport.status, 'needs-fixes');
  const badCodes = new Set(badPlanReport.defects.map((d) => d.code));
  for (const expected of [
    'uncoupled-metaphor',
    'camera-only-beat',
    'broken-transition-continuity',
    'repeated-action-result',
    'missing-mute-clarity',
  ]) {
    assert.ok(badCodes.has(expected), `expected defect ${expected}, got ${[...badCodes].join(', ')}`);
  }

  // 6. Negative Plan #5: Pacing & retention defects (late hook, long static gap, rushed beat, tiny witness, monotony, missing payoff).
  const pacingPlan = {
    fps: 60,
    payoff: {closesQuestion: false, beat: 'b4', answer: ''},
    beats: [
      {
        id: 'b1',
        kind: 'change',
        startSeconds: 0,
        endSeconds: 4.5,
        actionSeconds: 2.6,
        resultSeconds: 4.35, // hold 0.15s < 0.36s
        anchor: 'gear',
        before: 'Стоп',
        after: 'Пуск',
        action: 'А1',
        result: 'Р1',
        changes: [{channel: 'g', property: 'position'}],
        witnesses: [{part: 'gear', box: [200, 600, 224, 624]}], // 8px on 360x640 < 12px
      },
      {
        id: 'b2',
        kind: 'change',
        startSeconds: 4.5,
        endSeconds: 9.0,
        actionSeconds: 4.7,
        resultSeconds: 8.5, // gap 4.15s > 3.5s
        anchor: 'gear',
        handoff: {kind: 'follow', part: 'gear'},
        before: 'Пуск',
        after: 'Сдвиг',
        action: 'А2',
        result: 'Р2',
        changes: [{channel: 'g', property: 'position'}],
        witnesses: [{part: 'gear', box: [200, 600, 400, 800]}],
      },
      {
        id: 'b3',
        kind: 'change',
        startSeconds: 9.0,
        endSeconds: 13.5,
        actionSeconds: 9.2,
        resultSeconds: 13.0,
        anchor: 'gear',
        handoff: {kind: 'follow', part: 'gear'},
        before: 'Сдвиг',
        after: 'Захват',
        action: 'А3',
        result: 'Р3',
        changes: [{channel: 'g', property: 'position'}],
        witnesses: [{part: 'gear', box: [200, 600, 400, 800]}],
      },
      {
        id: 'b4',
        kind: 'change',
        startSeconds: 13.5,
        endSeconds: 18.0,
        actionSeconds: 13.7,
        resultSeconds: 17.5,
        anchor: 'gear',
        handoff: {kind: 'follow', part: 'gear'},
        before: 'Захват',
        after: 'Отпуск',
        action: 'А4',
        result: 'Р4',
        changes: [{channel: 'g', property: 'position'}],
        witnesses: [{part: 'gear', box: [200, 600, 400, 800]}],
      },
      {
        id: 'b5',
        kind: 'change',
        startSeconds: 18.0,
        endSeconds: 18.5, // 0.5s rushed
        actionSeconds: 18.05,
        resultSeconds: 18.2,
        anchor: 'gear',
        handoff: {kind: 'follow', part: 'gear'},
        before: 'Отпуск',
        after: 'Покой',
        action: 'А5',
        result: 'Р5',
        changes: [{channel: 'g', property: 'position'}],
        witnesses: [{part: 'gear', box: [200, 600, 400, 800]}],
      },
    ],
  };
  const pacingReport = auditDirectingPlan(pacingPlan, {profile: 'abstract', strict: true});
  const pacingCodes = new Set(pacingReport.defects.map((d) => d.code));
  for (const expected of [
    'late-hook',
    'short-result-hold',
    'long-static-gap',
    'rushed-beat',
    'missing-payoff',
    'monotonous-cadence',
  ]) {
    assert.ok(pacingCodes.has(expected), `expected pacing defect ${expected}, got ${[...pacingCodes].join(', ')}`);
  }
  assert.ok(pacingReport.benchmark.blockingAxes.includes('phone-legibility'));
  assert.ok(pacingReport.benchmark.blockingAxes.includes('question-timing'));

  // 7. Pure helper sanity checks + all benchmark profiles valid.
  for (const profile of Object.keys(ANATOMY_BENCHMARKS)) {
    const cmp = compareMontageToAnatomy(cleanReport.metrics, {profile});
    assert.equal(cmp.editorialApproval, false);
    assert.equal(cmp.independentReviewRequired, true);
    assert.equal(cmp.axes.length, 6);
  }
  const sameBuf = makeFrame([[100, 200, 200, 300, DARK]]);
  const repCheck = detectRepeatedIllustrations([
    {beat: 'a', rgb: sameBuf},
    {beat: 'b', rgb: Buffer.from(sameBuf)},
  ]);
  assert.equal(repCheck.defects.length, 1);
  assert.equal(repCheck.defects[0].code, 'repeated-illustration');

  const staticCheck = analyzeBeatRegions(sameBuf, sameBuf, sameBuf, sameBuf, [[100, 200, 200, 300]], {
    sourceWidth: PHONE_WIDTH,
    sourceHeight: PHONE_HEIGHT,
  });
  assert.equal(staticCheck.defects[0].code, 'no-visible-change');

  // 8. CLI end-to-end check on clean & defective MP4.
  const planFile = path.join(tmpDir, 'plan.json');
  const outClean = path.join(tmpDir, 'report-clean.json');
  const outBad = path.join(tmpDir, 'report-bad.json');
  fs.writeFileSync(planFile, JSON.stringify(plan, null, 2));

  const cliPass = spawnSync(
    process.execPath,
    ['scripts/review-directing.mjs', '--video', cleanMp4, '--plan', planFile, '--profile', 'technical', '--out', outClean],
    {encoding: 'utf8'},
  );
  assert.equal(cliPass.status, 0, `CLI should pass on clean clip: ${cliPass.stdout}\n${cliPass.stderr}`);
  const parsedOut = JSON.parse(fs.readFileSync(outClean, 'utf8'));
  assert.equal(parsedOut.status, 'pass');
  assert.equal(parsedOut.editorialApproval, false);

  const cliFail = spawnSync(
    process.execPath,
    ['scripts/review-directing.mjs', '--video', movingBgMp4, '--plan', planFile, '--profile', 'technical', '--out', outBad],
    {encoding: 'utf8'},
  );
  assert.equal(cliFail.status, 1, 'CLI must exit 1 on moving-background / static-working-node defect');
  const parsedBad = JSON.parse(fs.readFileSync(outBad, 'utf8'));
  assert.ok(parsedBad.defects.some((d) => d.code === 'static-working-node-moving-bg'));

  console.log(
    'anatomy directing audit selftest ok: clean MP4 (6/6 Anatomy axes), moving-bg/static-node, repeated-illustration, transient-flash, uncoupled-metaphor, pacing/retention, and CLI checked',
  );
} finally {
  fs.rmSync(tmpDir, {recursive: true, force: true});
}
