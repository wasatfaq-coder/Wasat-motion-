import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';

const {ANATOMY_TECHNIQUES, anatomyTechniqueById, sampleAnatomyTechnique: sample} =
  await tsImport('../src/lib/anatomy-technique-catalog.ts', import.meta.url);
const {cascadeConfig, assertCascadeCausality, cascadePose} = await tsImport('../src/lib/anatomy-cascade.ts', import.meta.url);
const {cutawayConfig, cutawayState, cutawayFrameLayout, assertViewCutContinuity, assertReassemblyMatch} =
  await tsImport('../src/lib/anatomy-cutaway.ts', import.meta.url);

const ids = ANATOMY_TECHNIQUES.map((entry) => entry.id);
assert.equal(ids.length, 10);
assert.equal(new Set(ids).size, ids.length);
assert.throws(() => anatomyTechniqueById('unknown'), /Unknown Anatomy technique/);

for (const e of ANATOMY_TECHNIQUES) {
  assert.ok(e.purpose && e.when && e.avoid && e.verification);
  assert.ok(existsSync(new URL('../' + e.implementation, import.meta.url)), e.implementation);
  if ('existingExample' in e) assert.ok(existsSync(new URL('../' + e.existingExample, import.meta.url)), e.existingExample);
  assert.equal(e.fps, 60);
  for (const f of [-1, 0.5, e.frames]) assert.throws(() => sample(e.id, f), /outside/);
  const frames = [0, Math.floor(e.frames / 3), Math.floor(e.frames * 2 / 3), e.frames - 1];
  const baseline = frames.map((f) => sample(e.id, f));
  for (const i of [3, 0, 2, 1]) assert.deepEqual(sample(e.id, frames[i]), baseline[i], e.id + ' order dependent');
}

const trace = (id) => Array.from({length: anatomyTechniqueById(id).frames}, (_, f) => sample(id, f));
const cut = trace('shared-anchor-match-cut');
assert.equal(cut[0].fromOpacity, 1);
assert.equal(cut.at(-1).toOpacity, 1);
for (let i = 0; i < cut.length; i++) {
  const s = cut[i];
  assert.equal(s.fromOpacity + s.toOpacity, 1);
  assert.equal(s.fromOpacity * s.toOpacity, 0);
  if (i > 0) assert.ok(s.cx >= cut[i - 1].cx && s.cx - cut[i - 1].cx < 1);
}
const settled = trace('rigid-settle');
assert.equal(settled[0].main, 0);
assert.equal(settled.at(-1).main, 1);
settled.forEach((state, i) => {
  assert.equal(state.anticipation, 0);
  assert.ok(state.main >= 0 && state.main <= 1);
  if (i > 0) assert.ok(state.main >= settled[i - 1].main);
});
const signal = trace('causal-signal-contact');
const firstContact = signal.findIndex((s) => s.clamped);
const stamped = signal.findIndex((s) => s.stampDepth > 0);
const firstConfirmation = signal.findIndex((s) => s.interlockEngaged);
assert.ok(firstContact > signal[0].driveArrival && stamped >= firstContact && firstConfirmation > firstContact);
assert.ok(signal.slice(0, signal[0].driveArrival).every((s) => s.fraction === 0));
assert.ok(Math.abs(signal[firstContact].clampBottom - cascadeConfig.rig.stop) <= 0.5);
assertCascadeCausality(Array.from({length: cascadeConfig.frames}, (_, f) => cascadePose(f)));

const exploded = trace('explode-reassemble');
assert.ok(exploded[0].seated && exploded.at(-1).seated);
assert.deepEqual(exploded[0].lidOffset, exploded.at(-1).lidOffset);
assert.deepEqual(exploded[0].shroudOffset, exploded.at(-1).shroudOffset);
assert.ok(exploded.some((s) => s.lidOffset[2] > 0 && s.shroudOffset[1] > 0));
assert.ok(exploded.every((s) => s.lidOffset[0] === 0 && s.lidOffset[1] === 0 && s.shroudOffset[0] === 0 && s.shroudOffset[2] === 0));
assertReassemblyMatch(cutawayState(0), cutawayState(cutawayConfig.frames - 1));

for (const [boundary, oldAzimuth, newAzimuth] of [[cutawayConfig.viewCutIn, 45, 60], [cutawayConfig.viewCutOut, 60, 45]]) {
  const before = sample('fixed-view-cut', boundary - 1);
  const after = sample('fixed-view-cut', boundary);
  assert.deepEqual([before.azimuth, after.azimuth], [oldAzimuth, newAzimuth]);
  assert.ok(after.turns > before.turns);
  assertViewCutContinuity(cutawayFrameLayout(boundary - 1), cutawayFrameLayout(boundary));
}

const zooms = trace('detail-zoom');
assert.equal(zooms[0].context, 1);
assert.ok(Math.abs(zooms.at(-1).context) < 1e-8);
assert.ok(zooms.at(-1).cam.zoom > zooms[0].cam.zoom);
zooms.forEach((p, i) => {
  assert.equal(p.cam.azimuth ?? 45, 45);
  assert.ok(Number.isFinite(p.cam.zoom));
  if (i > 0) assert.ok(p.cam.zoom + 1e-8 >= zooms[i - 1].cam.zoom);
});
for (const p of trace('sequential-peel')) {
  const v = Object.values(p);
  assert.ok(v.filter((x) => x > 0 && x < 1).length <= 1);
  assert.ok(v[0] >= v[1] && v[1] >= v[2]);
}
assert.deepEqual(sample('sequential-peel', 60), {cover: 1, shield: 1, panel: 1});

const semantic = trace('semantic-term-update');
for (const s of semantic) {
  const columns = s.find((t) => t.id === 'columns');
  assert.deepEqual(columns.layers, [{key: 'stable', value: '8', opacity: 1, lift: 0}]);
}
assert.deepEqual(semantic[0].find((t) => t.id === 'total').layers.map((l) => l.value), ['24']);
assert.deepEqual(semantic.at(-1).find((t) => t.id === 'total').layers.map((l) => l.value), ['32']);
for (const p of trace('exclusive-meaning-handover')) assert.ok(p.out * p.in === 0, 'old and new meaning overlap');
assert.deepEqual(sample('exclusive-meaning-handover', 0), {out: 1, in: 0});
assert.deepEqual(sample('exclusive-meaning-handover', 60), {out: 0, in: 1});

const front = trace('distance-front');
assert.deepEqual(front[0], {near: 0, far: 0});
assert.deepEqual(front.at(-1), {near: 1, far: 1});
assert.ok(front.some((p) => p.near > 0 && p.far === 0));
assert.ok(front.every((p) => p.near >= p.far));

console.log(`Anatomy technique catalogue: ${ids.length} executable examples, exact endpoint/causality checks and out-of-order probes passed.`);
