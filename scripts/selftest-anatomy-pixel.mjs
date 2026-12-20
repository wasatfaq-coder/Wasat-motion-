import assert from 'node:assert/strict';
import {motionCounter} from './lib/export-motion.mjs';
import {tsImport} from 'tsx/esm/api';

function measure(count, draw) {
  const meter = motionCounter();
  for (let i = 0; i < count; i++) {
    const frame = Buffer.alloc(90 * 160);
    draw(frame, i);
    meter.add(frame);
  }
  return meter.finish();
}
assert.match(measure(1800, (f, i) => f.fill(i < 900 ? 0 : 255)).problem, /single cut/);
assert.match(measure(180, (f, i) => f.fill((i % 2) * 200, 0, 1800)).problem, /titles only/);
assert.match(measure(540, (f, i) => f.fill(Math.min(i, 120), 4500, 5100)).problem, /unchanged/);
assert.equal(measure(540, (f, i) => f.fill(255, 4500 + i, 4700 + i)).problem, null, 'slow drift');
assert.equal(measure(540, (f, i) => f.fill(255, 4500 + 10 * i, 4600 + 10 * i)).problem, null);

const {lanePose, neighborhood} = await tsImport(
  '../src/samples/gpu-lighthouse/GpuLighthouse.tsx',
  import.meta.url,
);
const w = await tsImport('../src/samples/gpu-lighthouse/LighthouseWorld.tsx', import.meta.url);
const {gridTransform} = await tsImport('../src/components/AnatomyTransfer.tsx', import.meta.url);
assert.deepEqual(
  neighborhood[1],
  w.PINCELLS.map((c) => c.fill),
);
for (let i = 0; i < 9; i++) {
  for (const j of [0, 1, 2]) {
    const cell = w.PINCELLS[i];
    assert.equal(neighborhood[j][i], w.sourceColor(cell.x + w.DX * (0.5 + 3 * (j - 1)), cell.y + w.DY / 2));
  }
}
assert.deepEqual(lanePose(34.75, 1), {x: 817, y: 1421, step: 74, tilt: 0});
assert.deepEqual(lanePose(40.4, 1), {x: 540, y: 598, step: 44, tilt: 0});
for (const j of [0, 1, 2]) {
  let last;
  for (let f = 2085; f <= 2424; f++) {
    const pose = lanePose(f / 60, j);
    assert.doesNotMatch(gridTransform(pose), /NaN|Infinity/);
    if (last) assert.ok(Math.hypot(pose.x - last.x, pose.y - last.y) < 18, 'carrier teleports');
    last = pose;
  }
}
const front = w.camera(0),
  turned = w.camera(1);
assert.deepEqual(front(554, 200, 100), front(554, 200, -100));
assert.ok(turned(554, 200, -100)[0] - turned(554, 200, 100)[0] > 100, 'depth must affect the projection');
for (const pan of [0, 0.5, 1]) {
  const view = w.viewAt(pan);
  const door = view.find((x) => x.id === 'door');
  assert.equal(w.sampleView(view, door.l + 1, door.t + 1), door.fill);
}
console.log(
  'Anatomy: holds, title-only, single cut, slow drift, 27 real samples, continuous carrier paths and depth projection passed.',
);
const {wordReveal, wordStyle} = await tsImport('../src/lib/captionTiming.ts', import.meta.url);
for (const onset of [0, 30, 90]) {
  for (let f = onset - 10; f <= onset + 6; f++) {
    assert.deepEqual(
      wordStyle(wordReveal(f, onset)),
      f < onset ? {visibility: 'hidden', opacity: 0} : {visibility: 'visible', opacity: 1},
    );
  }
}
console.log('Caption onset tests passed.');
const {keyWordIndex} = await tsImport('../src/lib/captionTiming.ts', import.meta.url);
const page = {
  startFrame: 0,
  endFrame: 64,
  words: [
    {text: 'Да,', startFrame: 0, endFrame: 20},
    {text: 'да!', startFrame: 20, endFrame: 40},
    {text: 'сейчас', startFrame: 42, endFrame: 60},
  ],
};
assert.equal(keyWordIndex(page, [{frame: 20, word: 'да'}]), 1);
assert.equal(keyWordIndex(page, [{frame: 19, word: 'да'}]), 0);
assert.equal(keyWordIndex(page, [{frame: 41, word: 'да'}]), 1);
assert.equal(keyWordIndex(page, [{frame: 64, word: 'да'}]), -1);
assert.equal(keyWordIndex(page, [{frame: 43, word: 'другой'}]), -1);
