import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readPlate, checkPlates, samples} from './check-art-study.mjs';
const load = (p) => tsImport('../src/' + p, import.meta.url);
const {artFrames, artPose, poses, ArtPlate, armPose, envelopes} = await load('samples/craft/ArtStudy.tsx');
const {artView, hinge} = await load('lib/anatomy-art.ts');
const {lidPose, lidPin} = await load('components/AnatomyKettle.tsx');
const {roofPin, hatchPose} = await load('components/AnatomyHatchback.tsx');
const {strutPose} = await load('components/AnatomyStrut.tsx');
const {pressPose} = await load('components/AnatomyPress.tsx');
const {reachAround} = await load('lib/anatomy-reach.ts');
const {stand} = await load('lib/rig.ts');
const initial = stand([0, 0, 0]);
assert.throws(() => reachAround(initial, 'L', 0, [1, 2, 3], 0));
for (const side of ['L', 'R']) {
  for (const progress of [0, 0.6, 1])
    assert.equal(reachAround(initial, side, progress, [3, 0, 0], 0.6), initial);
  const mid = reachAround(initial, side, 0.2, [3, 0, 0], 0.6);
  assert.ok(Math.abs(mid['hand' + side][0] - initial['hand' + side][0] - 3) < 1e-6);
  assert.equal(mid[side === 'L' ? 'handR' : 'handL'], initial[side === 'L' ? 'handR' : 'handL']);
}
let previous, velocity;
const {DIM} = await load('lib/rig.ts');
const {SAFE} = await load('theme/layout.ts');
const {FORMAT} = await load('theme/format.ts');
const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' != ' + y);
assert.equal(artFrames, 750);
for (const n of [-1, 0.5, 750, NaN]) assert.throws(() => artPose(n));
for (const bounds of [
  [0, 0, 0, 1],
  [0, 0, 1, -1],
  [0, NaN, 1, 1],
])
  assert.throws(() => artView(bounds));
assert.throws(() => hinge([0, 0], Infinity));
const size = {barrel: 50, rod: 40, clearance: 4, engagement: 8};
for (const end of [
  [0, 0],
  [53, 0],
  [0, 83],
  [NaN, 0],
])
  assert.throws(() => strutPose([0, 0], end, size));
near(strutPose([0, 0], [0, 82], size).overlap, 8);
near(strutPose([0, 0], [-54, 0], size).angle, 180);
let length = 0;
for (let frame = 0; frame < artFrames; frame++) {
  const {subject, view, open, state, cover, cooler} = artPose(frame);
  const [l, t, r, b] = envelopes[subject];
  assert.equal(view.transform, artPose(frame - (frame % poses)).view.transform);
  assert.ok(
    view.x - ((r - l) * view.scale) / 2 >= SAFE.left &&
      view.x + ((r - l) * view.scale) / 2 <= FORMAT.width - SAFE.right,
  );
  assert.ok(
    view.y - ((b - t) * view.scale) / 2 >= SAFE.top &&
      view.y + ((b - t) * view.scale) / 2 <= FORMAT.height - SAFE.bottom,
  );
  if (subject === 'car') {
    const {lid, strut: s} = hatchPose(open);
    near(distance(lid.point(roofPin), roofPin), 0);
    near(distance(roofPin, s.end), Math.hypot(91, 69));
    assert.ok(s.overlap >= 12 && s.length >= length);
    length = s.length;
    const a = (s.angle * Math.PI) / 180;
    near(s.socket[0] + s.length * Math.cos(a), s.end[0]);
    near(s.socket[1] + s.length * Math.sin(a), s.end[1]);
  }
  if (subject === 'kettle') {
    const lid = lidPose(open);
    near(distance(lid.point(lidPin), lidPin), 0);
    near(distance(lid.point([168, 294]), lidPin), Math.hypot(372, 1));
  }
  if (subject === 'press') {
    const p = pressPose(state);
    assert.equal(p.marked, frame >= 374);
    assert.ok(p.bottom <= 500);
    if (p.bottom === 500) near(p.cardX, 400);
  }
  if (subject === 'gpu') assert.ok(cover >= cooler);
  if (subject === 'figure') {
    const s = armPose(open);
    const points = ['L', 'R'].flatMap((side) => [s.elbow[side], s.wrist[side], ...s.hand[side].chain.flat()]);
    if (previous) {
      const step = points.map((p, i) => p.map((x, k) => x - previous[i][k]));
      for (const [i, p] of points.entries()) {
        assert.ok(distance(p, previous[i]) < 2, 'Hand jumped at frame ' + frame);
        if (velocity)
          assert.ok(distance(step[i], velocity[i]) < 1, 'Hand reversed abruptly at frame ' + frame);
      }
      velocity = step;
    }
    previous = points;
    for (const side of ['L', 'R']) {
      near(distance(s.shoulder[side], s.elbow[side]), DIM.upper);
      near(distance(s.elbow[side], s.wrist[side]), DIM.fore);
      near(distance(s.ankle[side], armPose(0).ankle[side]), 0);
    }
  }
}
for (const frame of samples) {
  const svg = renderToStaticMarkup(createElement(ArtPlate, {frame}));
  assert.doesNotMatch(svg, /<text\b|<image\b|NaN|Infinity/);
  assert.ok(svg.includes('non-scaling-stroke'));
  assert.equal(svg.includes('data-detail="imprint"'), frame === 449);
  if (frame < 150) assert.ok(svg.includes(lidPose(artPose(frame).open).transform));
  if (frame >= 450 && frame < 600)
    assert.ok(
      svg.includes('data-joint="strut"') && svg.includes(hatchPose(artPose(frame).open).lid.transform),
    );
}
const pixels = Buffer.alloc(360 * 640 * 3, 245);
assert.throws(() => readPlate(pixels), /weak contour/);
pixels.fill(30, 3 * (360 * 300 + 30), 3 * (360 * 300 + 290));
assert.equal(readPlate(pixels).width, 260);
pixels.fill(0, 3 * 360 * 300, 3 * 360 * 300 + 3);
assert.throws(() => readPlate(pixels), /safe area/);
assert.throws(() => checkPlates([]), /Missing/);
// Exercise the decoded-frame checker without rendering in CI.
const readings = samples.map((_, i) => ({
  width: 260,
  height: 320,
  y0: [240, 180, 130, 290, 150, 140, 190, 190, 190, 255, 245, 215, 120, 125, 133][i],
  y1: 450,
  x1: i === 14 ? 245 : 180,
  accent: 90,
  accentY: i === 7 ? 339 : 300,
  chip: i === 5 ? 90 : 0,
  print: i === 8 ? 80 : 0,
  result: i === 8 ? 400 : 0,
}));
checkPlates(readings);
for (const [i, change, reason] of [
  [1, {y0: 240}, /Lid/],
  [5, {chip: 0}, /GPU/],
  [7, {print: 50}, /Stamp/],
  [8, {result: 0}, /Stamp/],
  [8, {print: 0}, /Stamp/],
  [10, {accent: 0}, /Hatch/],
  [11, {y1: 442}, /base/],
  [14, {x1: 180}, /hand/],
  [13, {height: 150}, /Small/],
]) {
  const broken = structuredClone(readings);
  Object.assign(broken[i], change);
  assert.throws(() => checkPlates(broken), reason);
}

console.log(
  'Anatomy art: five actions, 750 poses, 15 uncaptioned SVGs, stroke limits and phone failure cases pass',
);
