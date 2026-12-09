import assert from 'node:assert/strict';
import {planTopicEpisodes} from './lib/topic-episode-planner.mjs';

const unit = (id, opts = {}) => ({
  id, question: `Question for ${id}?`, outcome: `Answer by ${id}.`,
  sourceRefs: [`source-${id}`], narratedSeconds: 12, visualSeconds: 15,
  readHoldSeconds: 2, dependsOn: [], ...opts,
});
const brief = (...units) => ({
  question: 'How does the mechanism work?', answer: 'The controls change the final state.', units,
});
const bridge = (...covers) => ({
  question: 'What does the action now change?', recap: 'The prior part has set the starting state.',
  seconds: 5, covers,
});
const plan = (analysis, maxSeconds = 180, preferredShortSeconds) => planTopicEpisodes(
  analysis, {maxSeconds, preferredShortSeconds},
);

const easy = plan(brief(unit('cause'), unit('effect', {dependsOn: ['cause']})));
assert.equal(easy.recommendation, 'single');
assert.deepEqual(easy.options.map(({id}) => id), ['single']);
assert.equal(easy.options[0].episodes[0].seconds, 42);
assert.deepEqual(easy.options[0].episodes[0].unitIds, ['cause', 'effect']);

const mediumBrief = brief(
  unit('supply', {narratedSeconds: 60, breakAfter: true}),
  unit('apply', {narratedSeconds: 56, dependsOn: ['supply'], entryBridge: bridge('supply')}),
);
const medium = plan(mediumBrief);
assert.equal(medium.recommendation, 'single');
assert.equal(medium.options[0].seconds, 136);
assert.deepEqual(medium.options.map(({id}) => id), ['single', 'series']);
assert.deepEqual(medium.options[1].episodes[1].sourceRefs, ['source-apply', 'source-supply']);
assert.equal(medium.options[1].episodes[1].question, bridge('supply').question);

const capped = plan(mediumBrief, 75);
assert.equal(capped.recommendation, 'series');
assert.deepEqual(capped.options[0].episodes.map(({unitIds}) => unitIds), [['supply'], ['apply']]);
assert.ok(capped.options[0].episodes.every(({seconds}) => seconds <= 75));
assert.equal(capped.options[0].episodes[1].entryBridge.covers[0], 'supply');

const noRecap = plan(brief(
  unit('a', {breakAfter: true}),
  unit('b'),
  unit('c', {dependsOn: ['a']}),
), 46);
assert.equal(noRecap.status, 'needs-restructure', 'dependency may arise after the new episode starts');
assert.ok(noRecap.issues.some(issue => issue.includes('lacks a short recap')));
assert.deepEqual(noRecap.options, []);

const keepTogether = plan(brief(
  unit('cause', {breakAfter: true, keepWithNext: true}),
  unit('effect', {entryBridge: bridge('cause'), breakAfter: true}),
  unit('rest'),
), 39);
assert.equal(keepTogether.status, 'needs-restructure');
assert.ok(keepTogether.issues.some(issue => issue.includes('cause → effect')));

const nonGreedy = plan(brief(
  unit('first', {breakAfter: true}),
  unit('second', {breakAfter: true}),
  unit('third', {dependsOn: ['first']}),
  unit('fourth', {entryBridge: bridge('third')}),
), 46);
assert.equal(nonGreedy.status, 'needs-restructure');
const possible = plan(brief(
  unit('first', {breakAfter: true}),
  unit('second', {breakAfter: true, entryBridge: bridge('first')}),
  unit('third', {dependsOn: ['first']}),
), 47);
assert.equal(possible.recommendation, 'series');
assert.deepEqual(possible.options[0].episodes.map(({unitIds}) => unitIds), [['first'], ['second', 'third']]);

const fallback = plan(brief(unit('calculation', {narratedSeconds: undefined, wordCount: 60})));
assert.equal(fallback.options[0].seconds, 40);
assert.throws(() => plan(brief(unit('same'), unit('same'))), /unique/);
assert.throws(() => plan(brief(unit('a', {dependsOn: ['b']}), unit('b'))), /earlier/);
assert.throws(() => plan(brief(unit('a', {sourceRefs: []}))), /sourceRefs/);
assert.throws(() => plan(brief(unit('a', {entryBridge: {...bridge(), seconds: 13}}))), /entryBridge/);
assert.throws(() => plan(brief(unit('a')), 0), /maxSeconds/);

console.log('topic-episode-planner: ready, alternative series, cap, whole-range dependencies, causal boundaries, timing, and input validation passed');
