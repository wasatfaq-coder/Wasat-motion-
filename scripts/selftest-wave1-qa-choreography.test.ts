import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  assertMatchCutContinuity,
  evaluateChoreography,
  evaluateMatchCut,
  sceneAnatomyRefFor,
  verifyRealViewAngleCut,
} from '../src/lib/anatomy-choreography';
import {
  PHONE_HEIGHT,
  PHONE_WIDTH,
  auditBeatsHeroOccupancy,
  auditSceneAnatomyRefs,
  auditWordActionSync,
  detectGlobalRepeatedCompositions,
  detectStaticRuns,
  verifyPlanViewCuts,
  windowsFromTimeline,
} from './lib/anatomy-qa-extended.mjs';

const CREAM = [245, 240, 232] as const;
const INK = [35, 34, 38] as const;
const CORAL = [232, 86, 62] as const;

function makeRgbFrame(rects: Array<[number, number, number, number, readonly [number, number, number]]> = []) {
  const buf = Buffer.allocUnsafe(PHONE_WIDTH * PHONE_HEIGHT * 3);
  for (let i = 0; i < buf.length; i += 3) {
    buf[i] = CREAM[0];
    buf[i + 1] = CREAM[1];
    buf[i + 2] = CREAM[2];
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

test('choreography: anticipation dips negative, main settles cleanly without overshoot, overlap lags', () => {
  const ant = evaluateChoreography(6, 0, 60, {anticipationFrames: 12, anticipationShare: 0.08, mainFrames: 36});
  assert.equal(ant.phase, 'anticipation');
  assert.ok(ant.anticipation < -0.04, 'anticipation must move opposite before main start');
  assert.equal(ant.main, 0);

  const mid = evaluateChoreography(26, 0, 60, {anticipationFrames: 12, mainFrames: 36, overlapStepFrames: 4, overlapDurFrames: 18});
  assert.equal(mid.phase, 'action');
  assert.ok(mid.main > 0 && mid.main < 1);
  assert.ok(mid.overlap(0) > mid.overlap(1), 'overlapping child 1 must lag child 0');
  assert.ok(mid.overlap(1) > mid.overlap(2), 'overlapping child 2 must lag child 1');

  const end = evaluateChoreography(60, 0, 60, {anticipationFrames: 12, mainFrames: 36});
  assert.equal(end.phase, 'hold');
  assert.equal(end.main, 1);
  assert.equal(end.anticipation, 0);
  assert.ok(end.secondary > 0.99);
});

test('match cut: continuous anchor passes, jumped anchor fails', () => {
  const a = {cx: 540, cy: 960, w: 200, h: 160, rx: 12};
  const b = {cx: 546, cy: 964, w: 210, h: 168, rx: 16};
  const ok = assertMatchCutContinuity(a, b);
  assert.ok(ok.centerDeltaPx < 10);
  const mid = evaluateMatchCut(a, b, 0.5);
  assert.ok(mid.cx > 540 && mid.cx < 546);
  for (let frame = 0; frame <= 60; frame++) {
    const state = evaluateMatchCut(a, b, frame / 60);
    assert.equal(state.fromOpacity + state.toOpacity, 1, 'never dim the shared hero');
    assert.equal(state.fromOpacity * state.toOpacity, 0, 'never show both owners');
  }
  assert.equal(evaluateMatchCut(a, b, 0).fromOpacity, 1);
  assert.equal(evaluateMatchCut(a, b, 1).toOpacity, 1);
  for (const invalid of [{...a, cx: NaN}, {...a, w: 0}, {...a, h: -1}, {...a, rx: 1000}]) {
    assert.throws(() => evaluateMatchCut(invalid, b, 0.5), /Invalid Match Cut/);
    assert.throws(() => assertMatchCutContinuity(invalid, b), /Invalid Match Cut/);
  }
  assert.throws(() => evaluateMatchCut(a, b, NaN), /Invalid Match Cut/);
  assert.throws(() => assertMatchCutContinuity(a, b, {maxCenterDeltaPx: NaN}), /Invalid Match Cut/);

  assert.throws(
    () => assertMatchCutContinuity(a, {cx: 800, cy: 600, w: 200, h: 160}),
    /Match cut jumped/,
  );
});

test('view angle cut: real 45°->60° passes, disguised zoom-only cut fails, anchor drift fails', () => {
  const good = verifyRealViewAngleCut({
    fromAzimuth: 45,
    toAzimuth: 60,
    anchorErrorPx: 0.0,
    phaseContinuous: true,
  });
  assert.equal(good.ok, true);
  assert.equal(good.deltaAzimuthDeg, 15);

  const fakeZoom = verifyRealViewAngleCut({
    fromAzimuth: 45,
    toAzimuth: 45,
    fromZoom: 1.0,
    toZoom: 1.35,
    anchorErrorPx: 0.0,
    phaseContinuous: true,
  });
  assert.equal(fakeZoom.ok, false);
  assert.match(fakeZoom.issues[0], /fake-angle-cut/);

  const drifted = verifyRealViewAngleCut({
    fromAzimuth: 45,
    toAzimuth: 60,
    anchorErrorPx: 14.2,
    phaseContinuous: true,
  });
  assert.equal(drifted.ok, false);
  assert.match(drifted.issues[0], /anchor-drift/);
});

test('extended QA: sliding-window static detector catches hidden 4.5s freeze outside caption band', () => {
  const frozen = makeRgbFrame([[80, 260, 200, 360, INK]]);
  const captionChanged = makeRgbFrame([
    [80, 260, 200, 360, INK],
    [40, 100, 300, 140, CORAL], // inside caption band y=0..169 — MUST NOT hide static graphics!
  ]);
  const samples = [];
  for (let i = 0; i <= 20; i++) {
    samples.push({
      timeSeconds: i * 0.25,
      rgb: i % 2 === 0 ? frozen : captionChanged,
    });
  }
  const report = detectStaticRuns(samples, {maxStaticSeconds: 3.6});
  assert.equal(report.defects.length, 1);
  assert.equal(report.defects[0].code, 'static-segment');
  assert.ok(report.maxStaticSecondsObserved >= 4.5);

  // Moving object inside graphics band clears the static defect
  const moving = Array.from({length: 21}, (_, i) => ({
    timeSeconds: i * 0.25,
    rgb: makeRgbFrame([[40 + i * 10, 260, 140 + i * 10, 360, CORAL]]),
  }));
  const clean = detectStaticRuns(moving, {maxStaticSeconds: 3.6});
  assert.equal(clean.defects.length, 0);
});

test('extended QA: global all-pairs repeat detector catches non-adjacent Scene 1 == Scene 4 recycle', () => {
  const s1 = makeRgbFrame([[60, 220, 280, 420, INK]]);
  const s2 = makeRgbFrame([[100, 240, 220, 300, CORAL]]);
  const s3 = makeRgbFrame([[50, 300, 310, 440, INK], [120, 200, 200, 260, CORAL]]);
  const s4 = makeRgbFrame([[60, 220, 280, 420, INK]]); // repeats s1 non-adjacently!
  const res = detectGlobalRepeatedCompositions([
    {beat: 'scene-01', rgb: s1},
    {beat: 'scene-02', rgb: s2},
    {beat: 'scene-03', rgb: s3},
    {beat: 'scene-04', rgb: s4},
  ]);
  assert.equal(res.pairs.length, 6); // 4 choose 2
  assert.equal(res.defects.length, 1);
  assert.equal(res.defects[0].code, 'non-adjacent-repeated-composition');
  assert.equal(res.defects[0].fromBeat, 'scene-01');
  assert.equal(res.defects[0].beat, 'scene-04');
});

test('extended QA: word/fragment sync detector catches action shifted +1.5s from spoken window', () => {
  const samples = Array.from({length: 25}, (_, i) => {
    const t = i * 0.25;
    // Object only moves after t = 3.5s
    const x = t < 3.5 ? 60 : Math.round(60 + (t - 3.5) * 60);
    return {timeSeconds: t, rgb: makeRgbFrame([[x, 260, x + 80, 360, CORAL]])};
  });
  const report = auditWordActionSync(
    [
      {id: 'late-word', region: [50,250,300,370], text: 'Чип принимает вершины', startSeconds: 0.5, endSeconds: 2.0},
      {id: 'synced-word', region: [50,250,300,370], text: 'Пиксели заполняют буфер', startSeconds: 3.5, endSeconds: 5.5},
    ],
    samples,
    {maxLagSeconds: 0.6},
  );
  assert.equal(report.defects.length, 1);
  assert.equal(report.defects[0].id, 'late-word');
  assert.equal(report.defects[0].code, 'word-action-desync');
  assert.equal(report.syncedRatio, 0.5);
});

test('extended QA: plan view-cut validator rejects fake zoom and per-scene Anatomy refs all exist on disk', () => {
  const planCheck = verifyPlanViewCuts({
    beats: [
      {id: 'real', viewCut: {fromAzimuth: 45, toAzimuth: 60, anchorErrorPx: 0, phaseContinuous: true}},
      {id: 'fake', viewCut: {fromAzimuth: 45, toAzimuth: 45, anchorErrorPx: 0, phaseContinuous: true}},
    ],
  });
  assert.equal(planCheck.checked.length, 2);
  assert.equal(planCheck.defects.length, 1);
  assert.equal(planCheck.defects[0].code, 'fake-angle-cut');

  const refsDir = path.resolve(process.cwd(), 'styles/anatomy/refs');
  const map: Record<string, {ref: string; rationale: string}> = {};
  for (let i = 1; i <= 5; i++) {
    const id = `scene-0${i}`;
    map[id] = sceneAnatomyRefFor('kit-probe', id);
  }
  const refAudit = auditSceneAnatomyRefs(map, refsDir);
  assert.equal(refAudit.count, 5);
  assert.equal(refAudit.defects.length, 0);
  // Every internal reference has a human-readable limit rather than claiming that
  // the plate proves the scene's mechanism, facts or motion.
  for (const info of Object.values(map)) assert.match(info.rationale, /Limit: .+/);
  assert.deepEqual(Object.values(map).map(r => r.ref), [11, 2, 14, 17, 12].map(i => `AnatomyUniversal-${i}.png`));
  assert.throws(() => sceneAnatomyRefFor('kit-probe', 'scene-06'), /Missing individual/);
});

test('extended QA: windowsFromTimeline extracts real silent caption pages (scene.pages) with startFrame/endFrame', () => {
  const wins = windowsFromTimeline({
    fps: 60,
    scenes: [
      {
        id: 'scene-01',
        from: 0,
        durationInFrames: 480,
        pages: [
          {text: 'Первая реплика.', startFrame: 0, endFrame: 120},
          {text: 'Вторая реплика.', startFrame: 120, endFrame: 240},
          {text: 'Третья реплика.', startFrame: 240, endFrame: 480},
        ],
      },
    ],
  });
  assert.equal(wins.length, 3);
  assert.equal(wins[0].mode, 'silent-fragment');
  assert.equal(wins[0].startSeconds, 0);
  assert.equal(wins[0].endSeconds, 2);
  assert.equal(wins[2].startSeconds, 4);
  assert.equal(wins[2].endSeconds, 8);
});

test('extended QA: auditBeatsHeroOccupancy flags blank and collapsed beats while passing framed heroes', () => {
  const blank = makeRgbFrame();
  const speck = makeRgbFrame([[168, 308, 192, 332, INK]]);
  const hero = makeRgbFrame([[70, 230, 290, 420, INK], [130, 260, 230, 340, CORAL]]);
  const report = auditBeatsHeroOccupancy([
    {beat: 'blank-beat', timeSeconds: 1.0, rgb: blank},
    {beat: 'tiny-beat', timeSeconds: 3.0, rgb: speck},
    {beat: 'ok-beat', timeSeconds: 5.5, rgb: hero},
  ]);
  assert.equal(report.checked.length, 3);
  assert.equal(report.defects.length, 2);
  assert.equal(report.defects[0].code, 'empty-graphics-band');
  assert.equal(report.defects[0].beat, 'blank-beat');
  assert.equal(report.defects[1].code, 'collapsed-hero');
  assert.equal(report.defects[1].beat, 'tiny-beat');
  assert.equal(report.checked[2].ok, true);
  assert.ok(report.maxAreaFraction > 0.1);
});

test('mainFrames scales the entire stroke, including its middle and final approach', () => {
  const sample=(n:number,t:number)=>evaluateChoreography(10+n*t,0,10+n,{anticipationFrames:10,mainFrames:n});
  for(const t of [0.1,0.5,0.9,1]){
    assert.ok(Math.abs(sample(40,t).main-sample(180,t).main)<1e-9);
  }
  assert.ok(sample(180,0.5).main<0.95);
  assert.ok(sample(180,0.9).main>0.95);
  assert.equal(sample(180,1).main,1);
});
