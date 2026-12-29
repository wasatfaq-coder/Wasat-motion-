import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {sceneAnatomyRefFor} from '../src/lib/anatomy-choreography';
import {actionFrame, pacedTravel} from '../src/lib/action-clock';
import {speechGain} from '../src/lib/speech-gain';
import {auditDirectingPlan} from './lib/anatomy-directing-audit.mjs';
import {
  auditWordActionSync,
  windowsFromTimeline,
  sampleFrames360Step,
  probeTimeline,
  detectStaticRuns,
} from './lib/anatomy-qa-extended.mjs';
import {compileEventBoard, checkInventory} from './lib/event-board.mjs';
import {
  anchorProblems,
  anchorIndices,
  motionTrack,
  peakFrame,
  soundCue,
  retimeDirection,
} from './lib/event-timing.mjs';
import {STAGE5_TOPICS, validateVoiceoverManifest} from './voice-sync-pack.mjs';
import {checkAnatomyTrackSync} from './lib/anatomy-track-sync.mjs';
import {speechWords} from './lib/speech-tokens.mjs';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

test('empty coverage, missing targets and unrelated motion cannot earn a perfect score', () => {
  const empty = auditWordActionSync([], []);
  assert.equal(empty.syncedRatio, null);
  assert.equal(empty.defects.length, 1);
  const a = Buffer.alloc(360 * 640 * 3),
    b = Buffer.from(a);
  for (let y = 230; y < 265; y++) b.fill(255, 3 * (y * 360 + 40), 3 * (y * 360 + 70));
  const samples = [
    {timeSeconds: 0, rgb: a},
    {timeSeconds: 0.25, rgb: b},
  ];
  const w = {id: 'press', text: 'Press', startSeconds: 0, endSeconds: 0.25};
  assert.equal(auditWordActionSync([w], samples).syncedRatio, 0);
  assert.equal(auditWordActionSync([{...w, region: [190, 230, 260, 350]}], samples).syncedRatio, 0);
  assert.equal(auditWordActionSync([{...w, region: [35, 200, 105, 300]}], samples).syncedRatio, 1);
  assert.equal(auditWordActionSync([{...w, endSeconds: 2, region: [35, 200, 105, 300]}], samples).syncedRatio, 0);
  assert.throws(() => sceneAnatomyRefFor('unregistered', 's'), /individual/);
});

test('same voiced word on screen and in the transcript, including repeated occurrences', () => {
  assert.deepEqual(anchorIndices([{word: 'шаг'}, {word: 'шаг'}], ['Шаг', 'и', 'шаг.']), [0, 2]);
  assert.ok(
    anchorProblems({beats: [{word: 'текстуры'}], fragments: [{display: 'Текстура', tts: 'Берём текстуры'}]})
      .length,
  );
  assert.throws(
    () => windowsFromTimeline({fps: 60, audioMode: 'voiced', scenes: [{pages: [{text: 'слово'}]}]}),
    /missing word/,
  );
  const word = {text: 'речь', startFrame: 12, endFrame: 24, status: 'verified'};
  const tl = {fps: 60, audioMode: 'voiced', scenes: [{from: 60, durationInFrames: 60, pages: [{words: [word]}]}]};
  const [w] = windowsFromTimeline(tl);
  assert.deepEqual([w.mode, w.startSeconds, w.endSeconds], ['voiced-words', 1.2, 1.4]);
  word.status = 'approximate';
  assert.throws(() => windowsFromTimeline(tl), /unverified/);
});

test('all three productions use complete plans and monotone, seekable clocks in both modes', () => {
  let scenes = 0,
    anchors = 0;
  for (const slug of STAGE5_TOPICS) {
    const base = 'projects/' + slug + '/content/';
    const tl = json('src/projects/' + slug + '/data/timeline.json');
    const plan = json(base + 'directing-plan.json'),
      reg = json(base + 'visual-register.json');
    const voices = json(base + 'voiceover-script.json');
    const refs = Object.fromEntries(tl.scenes.map((s) => [s.id, sceneAnatomyRefFor(slug, s.id)]));
    assert.equal(auditDirectingPlan(plan).benchmark.score, null);
    assert.ok(validateVoiceoverManifest(process.cwd(), slug).ok);
    const script = json(base + 'script.json');
    checkInventory(tl, script);
    const incomplete = structuredClone(tl);
    incomplete.scenes[0].pages.pop();
    assert.throws(() => checkInventory(incomplete, script), /caption/);
    const partial = structuredClone(tl);
    partial.scenes[0].beats.pop();
    assert.throws(() => checkInventory(partial, script), /event/);
    // The rendering plan and shortened timeline can agree while silently losing
    // the authored result hold. Compare against the independent script inventory.
    const shortened = structuredClone(tl);
    const shortenedPlan = structuredClone(plan);
    const last = shortened.scenes.at(-1)!;
    last.durationInFrames -= 6;
    last.pages.at(-1)!.endFrame -= 6;
    for (const word of last.pages.at(-1)!.words) word.endFrame -= 6;
    shortened.totalFrames -= 6;
    shortenedPlan.beats.at(-1)!.endSeconds -= 6 / tl.fps;
    shortenedPlan.beats.at(-1)!.holdFrame -= 6;
    assert.doesNotThrow(() => compileEventBoard(shortened, shortenedPlan, refs));
    assert.throws(() => checkInventory(shortened, script), /authored silent duration/);
    assert.throws(() => checkInventory({...tl, fps: 30}, script), /frame rate/);
    assert.throws(() => checkInventory(tl, {...script, fps: 30}), /frame rate/);
    const detached = structuredClone(plan);
    detached.beats[0].witnesses[0].box = [48, 510, 108, 570];
    detached.beats[0].actionBox = [600, 750, 750, 950];
    assert.throws(() => compileEventBoard(tl, detached, refs), /detached from named witness/);
    const board = compileEventBoard(tl, plan, refs);
    scenes += board.cards.length;
    anchors += board.actions.length;
    assert.throws(() => compileEventBoard(tl, {...plan, beats: plan.beats.slice(1)}, refs));
    assert.throws(() => compileEventBoard({...tl, totalFrames: tl.totalFrames + 1}, plan, refs));
    assert.throws(() => compileEventBoard(tl, plan, {}));
    let cursor = 0;
    for (const [i, s] of tl.scenes.entries()) {
      assert.equal(actionFrame(s, 40), 40);
      const v = voices.scenes[i];
      assert.deepEqual(anchorProblems(v), []);
      let time = 6;
      // In-memory timing fixture only. No synthetic evidence is written to a topic.
      const pages = v.fragments.map((f) => ({
        text: f.display,
        words: speechWords(f.display).map((text) => {
          const startFrame = time;
          time += 16;
          return {text, startFrame, endFrame: time, status: 'verified'};
        }),
      }));
      const words = pages.flatMap((p) => p.words);
      const indices = anchorIndices(
        v.beats,
        words.map((w) => w.text),
      );
      const beats = v.beats.map((b, j) => ({
        ...b,
        status: 'verified',
        wordIndex: indices[j],
        frame: words[indices[j]].startFrame,
      }));
      const duration = time + 32;
      const motion = motionTrack(s, beats, duration);
      assert.throws(() => motionTrack(s, [...beats].reverse(), duration));
      Object.assign(s, {from: cursor, durationInFrames: duration, beats, pages, motion, audio: 'fixture'});
      cursor += duration;
      let prior = -1;
      for (let f = 0; f < duration; f++) {
        const val = actionFrame(s, f);
        assert.ok(val >= prior && val <= motion.duration - 1);
        prior = val;
      }
      for (const [f, x] of motion.knots) assert.equal(actionFrame(s, f), x);
    }
    tl.totalFrames = cursor;
    tl.audioMode = 'voiced';
    reg.eventDirection.trackSync.mode = 'voiced';
    retimeDirection(tl, plan, reg);
    const voiced = compileEventBoard(tl, plan, refs);
    assert.ok(voiced.windows.every((w) => w.mode === 'voiced-words'));
    checkAnatomyTrackSync(reg, tl, (_, message) => assert.fail(message));
  }
  assert.equal(scenes, 17);
  assert.equal(anchors, 34);
  assert.deepEqual(
    [0, 5, 50, 95, 100].map((f) => pacedTravel(f, 5, 95)),
    [0, 0, 0.5, 1, 1],
  );
});

test('real local effect peak lands on the cue and speech attenuation recovers', () => {
  const file = 'audio/sfx/switch.wav';
  const lead = peakFrame('public/' + file, 60);
  assert.ok(lead > 0);
  const event = {file, offset: 0, volume: 0.5, align: 'peak', duck: true};
  const sfx = soundCue(event, 60, lead, 120, true);
  assert.equal(sfx.frame + lead, 60);
  assert.equal(sfx.duck, true);
  assert.throws(() => soundCue(event, 0, lead, 120, true), /clipped/);
  const scene = {pages: [{words: [{startFrame: 10, endFrame: 20}]}]};
  assert.deepEqual(
    [0, 10, 20, 32].map((f) => speechGain(scene, f)),
    [1, 0.4, 0.4, 1],
  );
});

test('170-second MP4 covers its last frame and exposes a freeze after 100 s', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'wasat-tail-'));
  try {
    const file = path.join(dir, 'long.mp4');
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=s=90x160:r=4:d=160',
      '-vf',
      'tpad=stop_mode=clone:stop_duration=10',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      file,
    ]);
    const opts = {fps: 4, totalFrames: 680};
    probeTimeline(file, opts);
    assert.throws(() => probeTimeline(file, {...opts, totalFrames: 681}));
    assert.throws(() => probeTimeline(file, {...opts, audioMode: 'voiced'}));
    const samples = await sampleFrames360Step(file, opts);
    assert.equal(samples.length, 680);
    assert.equal(samples.at(-1).timeSeconds, 169.75);
    assert.ok(detectStaticRuns(samples).defects.some((d) => d.startSeconds > 150));
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});
