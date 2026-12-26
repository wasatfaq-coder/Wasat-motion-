import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
import {require as tsRequire} from 'tsx/cjs/api';
import {ball, orientedBox} from '../src/vendor/anatomy/audit.mjs';
import {jointTracker} from './lib/mechanical-joints.mjs';

const {createElement} = tsRequire('react', import.meta.url);
const {renderToStaticMarkup} = tsRequire('react-dom/server', import.meta.url);
const {crank: D, crankPose, crankJoints} = await tsImport('../src/lib/anatomy-crank.ts', import.meta.url);
const {AnatomyCrank} = tsRequire('../src/components/AnatomyCrank.tsx', import.meta.url);
const {crankStudy, crankFrames, CrankFrame} = tsRequire('../src/samples/craft/CrankStudy.tsx', import.meta.url);
const {detailView} = await tsImport('../src/lib/anatomy-art.ts', import.meta.url);
const {SAFE, ZONES} = await tsImport('../src/theme/layout.ts', import.meta.url);
const {FORMAT} = await tsImport('../src/theme/format.ts', import.meta.url);
const {axisX: x, axisY: y, radius: r, span: L, rail, shoe, halfSlot} = D;
const box = (cx, cy, w, h) =>
  orientedBox(
    [cx, cy, 0],
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [w / 2, h / 2, 1],
  );
const point = (x, y) => [x, y, 0];

// Sections through the pins, contact faces and guide in the front elevation.
// Only those sections are measured, not a collision envelope for the whole machine.
function contacts({bodies, sliderY: s, pinY: p, dx, kind}) {
  const pin = point(x + dx, p);
  const shapes = {
    stand: [ball(point(x, y), 55), box(x + rail + 20, 233, 40, 364)],
    wheel: [ball(point(x, y), 31), ball(pin, 33)],
    slider: [box(x, s, 2 * rail, 96)],
    link:
      kind === 'rod'
        ? [ball(point(x, s), 36), ball(pin, 45)]
        : [box(x, s, 86, 48), box(x, p - shoe - 11, 374, 22), box(x, p + shoe + 11, 374, 22)],
  };
  if (kind === 'yoke') shapes.shoe = [box(x + dx, p, 2 * shoe, 2 * shoe)];
  return {bodies, extra: Object.entries(shapes).map(([name, shapes]) => ({name, shapes}))};
}
const tracks = {rod: jointTracker(crankJoints('rod')), yoke: jointTracker(crankJoints('yoke'))};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b);
assert.equal(crankFrames, 720);
for (let f = 0; f < crankFrames; f++) {
  const {pose, focus, scale, x: cx, y: cy} = crankStudy(f);
  const {kind, angle, dx, sliderY, pinY} = pose;
  assert.equal(kind, f < 360 ? 'rod' : 'yoke');
  near(angle, (f * Math.PI) / 90);
  near(Math.hypot(dx, pinY - y), r);
  if (kind === 'rod') near(Math.hypot(dx, pinY - sliderY), L);
  else {
    near(pinY - sliderY, L);
    assert.ok(Math.abs(dx) + shoe <= halfSlot);
  }
  const screenY = (v) => cy + scale * (v - focus);
  // Anchor and overview come from the same world pose, even on a seek.
  const {inset} = crankStudy(f);
  near(inset.at[0], cx + dx * scale);
  near(inset.at[1], screenY(pinY));
  assert.ok(inset.opacity >= 0 && inset.opacity <= 1);
  if (f < 120 || f >= 600) near(inset.opacity, 0);
  if (f >= 180 && f <= 540) near(inset.opacity, 1);
  if (inset.opacity > 0) {
    const {cx: lx, cy: ly, radius, zoom, focus: [fx, fy]} = inset;
    assert.ok(lx - radius > cx + 329 * scale && lx + radius < FORMAT.width - SAFE.right);
    assert.ok(ly - radius > ZONES.graphicsTop && ly + radius < ZONES.graphicsBottom);
    assert.ok(zoom > 2 * scale);
    // Keep the entire moving bearing or all four corners of the shoe visible.
    const clearance = kind === 'rod' ? 45 : Math.SQRT2 * shoe;
    assert.ok(zoom * (Math.hypot(x + dx - fx, pinY - fy) + clearance) < radius);
  }
  if (f > 0) {
    const priorView = crankStudy(f - 1);
    assert.ok(Math.abs(priorView.x - cx) < 10 && Math.abs(priorView.scale - scale) < 0.02);
  }
  assert.ok(
    screenY(sliderY - 51) > ZONES.graphicsTop && screenY(pinY + 59) < ZONES.graphicsBottom,
    'joint cropped at ' + f,
  );
  // Include the stand, the top stroke, the full footprint and its shadow.
  assert.ok(screenY(20) > ZONES.graphicsTop && screenY(972) < ZONES.graphicsBottom, 'stand cropped at ' + f);
  assert.ok(cx - scale * 329 >= SAFE.left && cx + scale * 329 <= FORMAT.width - SAFE.right);
  tracks[kind](contacts(pose));
  if (f % 45 === 0) {
    const svg = renderToStaticMarkup(createElement(AnatomyCrank, {pose}));
    assert.ok(svg.includes('data-rig="pin" transform="translate(' + (x + dx) + ' ' + pinY + ')'));
    assert.ok(svg.includes('data-rig="slider" transform="translate(' + x + ' ' + sliderY + ')'));
    assert.equal(svg.includes('data-rig="shoe"'), kind === 'yoke');
  }
}
assert.throws(() => crankPose('rod', NaN));
const renderStudy = frame => renderToStaticMarkup(createElement(CrankFrame, {frame}));
for (const f of [0, 157, 225, 359, 360, 405, 539, 562, 719]) {
  const svg = renderStudy(f);
  const {inset} = crankStudy(f);
  assert.equal((svg.match(/data-rig="pin"/g) ?? []).length, 1);
  assert.equal(svg.includes('href="#crank-drive"'), inset.opacity > 0);
  if (inset.opacity > 0) {
    assert.ok(svg.includes('id="crank-drive"') && svg.includes('id="crank-detail"'));
    assert.ok(svg.includes('transform="' + inset.transform + '"'));
    assert.ok(svg.includes('clip-path="url(#crank-detail)"'));
  }
  renderStudy(719 - f);
  assert.equal(renderStudy(f), svg);
}
for (const bad of [NaN, 0, -2, Infinity]) {
  assert.throws(() => detailView([0, 0, 100, 100], [50, 50], [50, 50], bad, 1));
}
assert.throws(() => detailView([0, 0, 100, 100], [50, 50], [10, 10], 20, 1));
assert.throws(() => detailView([0, 0, 100, 100], [50, 50], [50, 50], 20, 2));
for (const kind of ['rod', 'yoke']) {
  near(crankPose(kind, 0).sliderY, y - L - r);
  near(crankPose(kind, Math.PI).sliderY, y - L + r);
  const bad = contacts(crankPose(kind, 1.1));
  bad.bodies.link.origin[1] += 1;
  assert.throws(() => tracks[kind](bad), /open joint/);
}
console.log('Crank and slotted yoke: all camera frames and bearing seats checked.');

const {dispatchPoint, dispatchProgress, dispatchState, DISPATCH_SECONDS, stateSweep} = await tsImport(
  '../src/samples/craft/Dispatch.parts.ts',
  import.meta.url,
);
const end = (part, anchor) => ({part, shape: 'dispatch.' + part, anchor});
const joints = [];
function fix(a, b, pt) {
  joints.push({kind: 'fixed', parent: end(a, pt), child: end(b, pt)});
}
fix('base', 'nameplate', [57, 4, 5]);
for (const [l, y] of [
  ['a', 16],
  ['b', 45],
]) {
  const q = [24, y + 3.5, 10.2];
  joints.push({
    kind: 'slide',
    axis: [1, 0, 0],
    min: 0,
    max: 75,
    parent: end('rail-' + l, q),
    child: end('shoe-' + l, q),
  });
  for (const [name, x] of [
    ['tile', 23],
    ['clamp', 31.2],
    ['shoe-pin', 16],
  ])
    fix('shoe-' + l, name + '-' + l, [x, y + 3.4, 14]);
  fix('base', 'bed-' + l, [56, y + 3, 5]);
  for (const [name, x, dy] of [
    ['pin-i', 9, -4.8],
    ['pin-j', 115, -4.8],
    ['rail', 20, 3],
    ['guide', 26, 12],
    ['home', 10, 4],
    ['dock', 113, 5],
  ])
    fix('bed-' + l, name + '-' + l, [x, y + dy, 7.4]);
  fix('home-' + l, 'home-pin-' + l, [10, y + 4, 12.1]);
  fix('dock-' + l, 'dock-pin-' + l, [113.5, y + 7.6, 15.4]);
  fix('dock-' + l, 'socket-' + l, [113.5, y + 2.7, 15.4]);
  fix('socket-' + l, 'lens-' + l, [113.5, y + 2.7, 16.75]);
}
const track = jointTracker(joints);
const ids = new Set(joints.flatMap((j) => [j.parent.part, j.child.part]));
assert.equal(ids.size, 32);
let previous;
const visited = new Map();
for (let f = 0; f < DISPATCH_SECONDS * 60; f++) {
  const p = dispatchProgress(f / 60);
  // Identical states on the holds can reuse their solids.
  const assembly = p === previous?.p ? previous.assembly : stateSweep.dispatch(p);
  previous = {p, assembly};
  assert.equal(assembly.R.solids.length, ids.size);
  const bodies = {};
  for (const part of ids)
    bodies[part] = {origin: dispatchPoint(part, [0, 0, 0], dispatchState(p)), x: [1, 0, 0], y: [0, 1, 0]};
  for (const lane of ['shoe-a', 'shoe-b']) {
    const pos = bodies[lane].origin[0];
    if (f === 0) near(pos, 0);
    if (f === DISPATCH_SECONDS * 60 - 1) near(pos, 75);
    assert.ok(pos >= (visited.get(lane) ?? 0));
    visited.set(lane, pos);
  }
  track({assembly, bodies});
}
console.log('Dispatch:', joints.length, 'mounts over', DISPATCH_SECONDS * 60, 'frames.');
