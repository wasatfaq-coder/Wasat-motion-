import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const {
  switchPose,
  switchSize: D,
  morphContour,
  explodedView,
} = await tsImport('../src/lib/anatomy-switch.ts', import.meta.url);
const {AnatomySwitch} = await tsImport('../src/components/AnatomySwitch.tsx', import.meta.url);
const {studyView} = await tsImport('../src/samples/craft/StudyFrame.tsx', import.meta.url);
const {SAFE, ZONES} = await tsImport('../src/theme/layout.ts', import.meta.url);
const {FORMAT} = await tsImport('../src/theme/format.ts', import.meta.url);
assert.throws(() => studyView(40, 20, 0));
assert.throws(() => studyView(40, 0, 20, 2));
const {switchFrames, switchStudy} = await tsImport('../src/samples/craft/SwitchStudy.tsx', import.meta.url);
const {crankStudy} = await tsImport('../src/samples/craft/CrankStudy.tsx', import.meta.url);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b);
const tri = [
  [0, 0],
  [1, 0],
  [0, 1],
];
assert.deepEqual(
  morphContour(
    tri,
    [
      [0, 0],
      [3, 0],
      [0, 3],
    ],
    0.5,
  ),
  [
    [0, 0],
    [2, 0],
    [0, 2],
  ],
);
assert.throws(() => morphContour(tri, [], 0.2));
assert.throws(() => morphContour(tri, tri, NaN));
assert.throws(() =>
  morphContour(
    tri,
    [
      [0, 0],
      [1, 0],
      [1, Infinity],
    ],
    0,
  ),
);
const unit = {id: 'cap', from: 0, until: 1, offset: [0, 1]};
assert.throws(() => explodedView([unit, unit], 1));
assert.throws(() => explodedView([{...unit, from: 1}], 0.5));
for (const t of [-1, 13, NaN]) assert.throws(() => switchPose(t));
assert.equal(switchFrames, 720);
assert.ok(switchPose(0.125).forceY < switchPose(0).forceY);
assert.equal(switchPose(1.3).needle, 0);
assert.ok(switchPose(1.45).needle > 0 && switchPose(1.45).needle < 1);
assert.ok(switchPose(2).needle > switchPose(2.2).needle && switchPose(2).heat > 0 && !switchPose(2).closed);
assert.ok(switchPose(4.6).stemBottom < switchPose(4.6).edge - D.bridge);
const contours = new Set();
for (let frame = 0; frame < switchFrames; frame++) {
  const t = frame / 60,
    {pose: p, gauge, x, y, focus, scale} = switchStudy(frame);
  assert.deepEqual(p, switchPose(t));
  assert.equal(gauge === null, p.closed);
  if (gauge) {
    const [a, b, c, d] = gauge.points;
    near(a[1], p.edge);
    near(b[1], p.edge);
    near(c[1], p.terminal);
    near(d[1], p.terminal);
    near(b[0], c[0]);
    assert.ok(x + (b[0] + 8) * scale < FORMAT.width - SAFE.right);
    assert.ok(gauge.opacity >= 0 && gauge.opacity <= 1);
  }
  const screenY = (v) => y + scale * (v - focus);
  assert.ok(x - 448 * scale >= SAFE.left && x + 448 * scale <= FORMAT.width - SAFE.right);
  assert.ok(screenY(1226 + p.base) < ZONES.graphicsBottom);
  if (p.diagram < 1) assert.ok(screenY(p.capY - 2) > ZONES.graphicsTop);
  if (p.arrow > 0) assert.ok(screenY(p.forceY - 107) > ZONES.graphicsTop);
  const local = frame % 480;
  assert.equal(p.closed, local >= 78 && local < 116);
  assert.ok(p.edge <= p.terminal + 1e-7);
  if (p.closed) near(p.edge, p.terminal);
  if (local < 78) assert.equal(p.heat, 0);
  assert.ok(p.springBottom > p.springTop);
  if (p.exploded > 0) {
    assert.equal(p.travel, 0);
    assert.equal(p.diagram, 0);
    assert.equal(p.heat, 0);
    assert.ok(p.springTop >= p.capY + D.cap - 1e-7 && p.springBottom <= D.seat);
    assert.ok(p.stemBottom <= p.edge - p.plateHeight + 1e-7);
  } else {
    near(p.springTop, p.capY + D.cap);
    near(p.springBottom, D.seat);
    near(p.stemBottom, p.edge - p.plateHeight);
    near(p.edge - p.plateHeight - 32, 566 + p.travel + 26 * p.diagram);
    near(p.terminal - p.edge, D.stroke - p.travel);
  }
  const svg = renderToStaticMarkup(createElement(AnatomySwitch, {pose: p}));
  assert.doesNotMatch(svg, /NaN|Infinity/);
  assert.equal((svg.match(/data-terminal=/g) || []).length, 2);
  const plate = svg.match(/data-switch="bridge" d="([^"]+)"/)[1];
  const v = plate.match(/-?[\d.]+/g).map(Number);
  assert.equal(v.length, 12);
  near(v[1], 0);
  near(v[11], 0);
  near(v[5], -p.plateHeight);
  assert.ok(v[0] < -D.contactX && v[10] > D.contactX);
  contours.add(plate);
}
assert.ok(contours.size > 80);
for (let f = 174; f <= 276; f++) {
  const a = switchPose(f / 60),
    b = switchPose((552 - f) / 60);
  for (const k of ['capY', 'springTop', 'springBottom', 'stemBottom', 'terminal', 'edge']) near(a[k], b[k]);
}
// Match cut through the wheel axle and moving pin on the rod-to-yoke edit.
const a = crankStudy(359),
  b = crankStudy(360);
assert.notEqual(a.pose.kind, b.pose.kind);
near(a.scale, b.scale);
assert.ok(Math.hypot(a.pose.dx - b.pose.dx, a.pose.pinY - a.focus - b.pose.pinY + b.focus) * a.scale < 10);
for (const name of ['AnatomyPress', 'AnatomyCrank', 'AnatomySwitch']) {
  const s = readFileSync(new URL('../src/components/' + name + '.tsx', import.meta.url), 'utf8');
  const lines = s.match(/strokeWidth=(?:"[^"]*"|\{[^}]*\})/g);
  assert.ok(
    lines.length > 0 && lines.every((l) => /\b(?:STROKE|W)\.(?:main|secondary|micro)\b/.test(l)),
    name,
  );
}
console.log(
  'Switch: both contact cycles, 720 poses and SVG plates, reversible disassembly, contour tokens and crank cut passed.',
);
