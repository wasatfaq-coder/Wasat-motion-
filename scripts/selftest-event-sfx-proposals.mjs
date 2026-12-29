import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {proposeEventSfx} from './lib/event-sfx-proposals.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(root, 'public/audio/sfx/licenses.json'), 'utf8'));
const plan = {beats: Array.from({length: 6}, (_, i) => ({id: `beat-${i}`, startSeconds: i * 2,
  endSeconds: i * 2 + 2, actionSeconds: i * 2 + 0.25, resultSeconds: i * 2 + 1.5}))};
const req = (i, effect, extra = {}) => ({id: `cue-${i}`, beatId: `beat-${i}`, effect, phase: 'action', reason: 'Author-specified cue', ...extra});
const run = (requests, catalog = manifest) => proposeEventSfx({root, plan, requests, manifest: catalog});

test('all supported intents refer to actual licensed bytes and authored beat phase, deterministically', () => {
  const effects = ['page-turn', 'click', 'switch', 'shutter', 'fast-motion'];
  const requests = effects.map((effect, i) => req(i, effect, {phase: i === 3 ? 'result' : 'action'}));
  const report = run(requests);
  assert.deepEqual(run([...requests].reverse()), report);
  assert.equal(report.status, 'proposals-only');
  assert.equal(report.proposals[3].targetSeconds, 7.5);
  assert.deepEqual(report.proposals.map(p => p.candidates.map(c => c.id)), [
    ['page-turn'], ['mouse-click'], ['switch'], ['shutter-modern'], ['whoosh', 'whip']]);
  for (const p of report.proposals) {
    assert.equal(p.status, 'proposal'); assert.equal(p.requiresListening, true);
    for (const c of p.candidates) {assert.equal(c.license, 'CC0'); assert.equal(c.sha256, manifest.sfx[c.id].sha256); assert.equal(c.materialVerified, false);}
  }
});

test('unsupported materials, effects, corrupt bytes and unlicensed records fail closed with explicit gaps', () => {
  const changed = structuredClone(manifest);
  changed.sfx['mouse-click'].sha256 = '0'.repeat(64);
  changed.sfx.switch.license = 'unknown';
  delete changed.sfx['shutter-modern'];
  const report = run([req(0, 'page-turn', {material: 'paper'}), req(1, 'click'), req(2, 'switch'),
    req(3, 'shutter'), req(4, 'glass-break'), req(5, 'material-impact', {material: 'metal'})], changed);
  assert.equal(report.status, 'gaps');
  assert.deepEqual(report.proposals.map(p => p.gap), ['no-verified-material-effect', 'no-eligible-local-candidate',
    'no-eligible-local-candidate', 'no-eligible-local-candidate', 'unsupported-effect', 'no-verified-material-effect']);
  assert.ok(report.proposals.every(p => p.candidates.length === 0));
  assert.equal(report.proposals[1].unavailable[0].reason, 'bytes-hash-mismatch');
  assert.equal(report.proposals[2].unavailable[0].reason, 'unverified-local-license-record');
  assert.equal(report.proposals[3].unavailable[0].reason, 'missing-or-excluded-catalog-entry');
});

test('repetitions are warnings, not substitution; no requests never passes; malformed beat references are rejected', () => {
  const report = run([req(0, 'click'), req(1, 'click'), req(2, 'click')]);
  assert.deepEqual(report.proposals.map(p => p.candidates[0].id), ['mouse-click', 'mouse-click', 'mouse-click']);
  assert.deepEqual(report.warnings.map(w => w.requestId), ['cue-1', 'cue-2']);
  assert.equal(run([]).status, 'no-requests');
  assert.throws(() => run([req(0,'click',{beatId:'unknown'})]), /unknown beat/);
  assert.throws(() => run([req(0,'click'),req(0,'click')]), /duplicate/);
  assert.throws(() => run([req(0,'click',{phase:'mystery'})]), /Invalid explicit/);
  assert.throws(() => proposeEventSfx({root, plan: {beats: [{...plan.beats[0], actionSeconds: 100}]}, requests:[req(0,'click')]}), /invalid authored event time/);
});
