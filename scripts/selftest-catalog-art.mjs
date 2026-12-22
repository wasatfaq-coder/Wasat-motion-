import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
import {checkCatalogPhone} from './lib/catalog-phone.mjs';
const load = (p) => tsImport('../src/' + p, import.meta.url);
const {KIT_PAGES} = await load('samples/UniversalKitSample.tsx');
const {PART_NORM, Assembly, K} = await load('lib/assembly.ts');
const {screenChart, monitor, phone, screenCorners} = await load('lib/device.ts');
const {crowdStride, strideLength} = await load('lib/crowd-stride.ts');
const {figure} = await load('lib/crowd.ts');
const {dispatchStudy} = await load('samples/craft/Dispatch.tsx');
const {SAFE, ZONES} = await load('theme/layout.ts');
const {FORMAT} = await load('theme/format.ts');
const {ART_LINES} = await load('lib/anatomy-art.ts');
const {ANATOMY_CSS} = await load('theme/anatomy.ts');
const {camFitSvg} = await load('lib/camera.tsx');
const names = KIT_PAGES.map((p) => p.id);
assert.equal(new Set(names).size, names.length);
const page = (id) => KIT_PAGES.find((x) => x.id === id);
const P = page('phone').A.P;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b);
assert.match(ANATOMY_CSS, /:is\(path,rect,ellipse,circle,line,polygon,polyline\):not\(\[data-section\]\)\{vector-effect:non-scaling-stroke/);
assert.match(ANATOMY_CSS, /blur\(calc\([^)]*var\(--anatomy-zoom/);
const basePlan = {x: 2, y: 1, w: 8, d: 6, r: 0.5};
for (const height of [1, 25]) {
  const post = new Assembly('post', P);
  const opt = {ground: true, shadow: 'hero'};
  const box = post.slab('post', basePlan, 3, height, opt);
  const pin = post.cyl('pin', 12, 4, 2, 3, height, opt);
  const ring = [[20, 1], [22, 1], [20, 4]];
  const wedge = post.extruded('wedge', ring, 3, height, opt);
  for (const [part, expected] of [
    [box, K.planOutline(basePlan, 3, P)],
    [pin, K.onTop(K.circleRing(12, 4, 2, 32), 3, P, true)],
    [wedge, K.onTop(ring, 3, P, true)],
  ]) assert.deepEqual([...part.svg.matchAll(/class="iso-halo" d="([^"]+)"/g)].map(m => m[1]), [expected]);
}
for (const [build, width, vertical, height] of [[phone, 14, 'd', 29], [monitor, 54, 'h', 32]]) {
  const original = new Assembly('unit', P);
  const corners = screenCorners(build(original, [0, 0, 0]));
  const origin = [5, 7, 2];
  const positions = a => a.R.items.filter(i => !i.route).map(i => i.pos);
  for (const scale of [0.75, 1, 1.5]) {
    const model = new Assembly('unit', P);
    const size = scale < 1 ? {[vertical]: height * scale} : {w: width * scale};
    let ui;
    const rect = build(model, origin, {...size, ui: s => { ui = s; return ''; }});
    assert.deepEqual(ui, rect);
    const expected = [...corners, ...positions(original)];
    const actual = [...screenCorners(rect), ...positions(model)];
    assert.equal(actual.length, expected.length);
    actual.forEach((v, i) => v.forEach((n, j) => near(n, origin[j] + expected[i][j] * scale)));
  }
  for (const w of [0, -1, NaN, Infinity])
    assert.throws(() => build(new Assembly('unit', P), origin, {w}), /Invalid device/);
}
for (const p of KIT_PAGES) {
  assert.ok(p.A.parts >= PART_NORM[p.A.role], p.id + ' missing geometry');
  assert.ok(p.coral?.trim(), p.id + ' missing accent policy');
}
assert.equal(page('trapdoor').A.name, 'trapdoor');
// The rear face carries local metalwork. Hidden surface marks must not
// bleed through the panel, nor enter the camera fit in their local units.
const back = new Assembly('monitor', {...P, azimuth: -147, elevation: 21});
monitor(back, [0, 0, 0]);
back.settle();
assert.deepEqual(back.lint(), []);
const rearAudit = back.audit();
assert.equal(rearAudit.failures, 0, rearAudit.report);
const rearSvg = back.svg();
const order = back.paintPlan().order;
const panel = order.findIndex(name => name.endsWith('.housing'));
assert.ok(panel >= 0);
for (const name of order.filter(name => /\.(?:vent|port)\d+$/.test(name))) {
  assert.ok(order.indexOf(name) > panel, name + ' is painted behind the rear housing');
}
assert.doesNotMatch(page('monitor').A.svg(), /data-(?:louvre|receptacle|drive)=/);
assert.equal((rearSvg.match(/data-louvre=/g) ?? []).length, 16);
assert.equal((rearSvg.match(/data-receptacle=/g) ?? []).length, 4);
assert.equal((rearSvg.match(/data-drive=/g) ?? []).length, 4);
assert.match(rearSvg, /data-axle="left"/);
assert.doesNotMatch(rearSvg, /data-axle="right"/);
const rearCam = camFitSvg(rearSvg);
assert.ok(rearCam.zoom > 0 && rearCam.focus.every(Number.isFinite));
for (const part of ['bracket', 'bearing', 'journal', 'cap']) {
  const pos = side => back.R.items.find(i => i.name.endsWith('.' + part + '.' + side)).pos;
  const [x, y, z] = pos('left');
  const [right, depth, height] = pos('right');
  near((x + right) / 2, 27);
  near(y, depth);
  near(z, height);
}
for (const id of [
  'fruit',
  'data',
  'balance',
  'map',
  'docs',
  'chron',
  'phone',
  'monitor',
  'lab',
  'people',
  'crowd',
  'bloom',
  'swatches',
]) {
  assert.match(page(id).A.svg(), /class="iso-halo"/, id + ' missing support shadow');
}
for (const id of ['storm', 'tangle']) assert.doesNotMatch(page(id).A.svg(), /class="iso-halo"/);
const stand = new Assembly('check', P);
for (const [i, options] of [
  {ground: true},
  {shadow: 'part'},
  {ground: true, shadow: 'hero', halo: false},
].entries()) {
  stand.cyl('test' + i, i * 10, 0, 1, 0, 1, options);
}
assert.doesNotMatch(stand.svg(), /class="iso-halo"/);
assert.match(ART_LINES, /path,rect,ellipse,circle,line,polygon,polyline/);
assert.match(ART_LINES, /not\(\[data-section\]\)/);
let drawn;
const surface = monitor(new Assembly('display', P), [0, 0, 0], {
  ui: (s) => {
    drawn = s;
    return screenChart(P, s, [0.25, 1]);
  },
});
assert.deepEqual(screenCorners(surface), screenCorners(drawn));
for (const values of [[], [NaN], [-0.1], [2]]) assert.throws(() => screenChart(P, surface, values));
// A superficially correct silhouette or a solid accent alone must not pass.
const blank = {width: 360, height: 640, rgb: Buffer.alloc(360 * 640 * 3, 245)};
for (const [id, reason, count] of [
  ['monitor', /chart bar/, 5],
  ['phone', /list row/, 3],
]) {
  const {errors} = checkCatalogPhone(blank, page(id));
  assert.equal(errors.filter((e) => reason.test(e)).length, count);
  assert.ok(errors.some((e) => /contour/.test(e)));
}
assert.throws(() => checkCatalogPhone({...blank, width: 361}, page('data')));
assert.throws(() => crowdStride(NaN));
let prev;
for (let f = 0; f <= 240; f++) {
  const step = f / 240;
  const {feet, bob} = crowdStride(step);
  assert.ok(feet.some((p) => p.planted && p.z === 0));
  for (const [i, p] of feet.entries()) {
    near(Math.hypot(p.x - p.kneeX, p.z - p.kneeZ), 2.9);
    near(Math.hypot(p.kneeX, 5.8 + bob - p.kneeZ), 2.9);
    assert.ok(p.z >= 0);
    if (prev) {
      const q = prev[i];
      if (p.planted && q.planted) near(p.x + step * strideLength, q.x + (step - 1 / 240) * strideLength);
      assert.ok(Math.hypot(p.kneeX - q.kneeX, p.kneeZ - q.kneeZ) < 0.1);
    }
  }
  prev = feet;
}
assert.deepEqual(crowdStride(1), crowdStride(0));
for (const step of [0, 0.25, 0.5, 0.75]) {
  const body = new Assembly('walker', P);
  figure(body, 'one', {at: [0, 0, 0], yaw: 0, step});
  const shadows = (body.svg().match(/class="iso-halo"/g) ?? []).length;
  assert.equal(shadows, step % 0.5 === 0 ? 2 : 1);
}
let one = false;
for (let f = 0; f < 12 * FORMAT.fps; f++) {
  const {view, lanes, chapter, state} = dispatchStudy(f);
  assert.equal(view.transform, dispatchStudy(0).view.transform);
  for (const lane of lanes) {
    assert.equal(lane.lit, state['lane-' + lane.id] === 1);
    if (chapter !== 1) {
      assert.ok(lane.tx - 29 >= SAFE.left && lane.tx + 29 <= FORMAT.width - SAFE.right);
      assert.ok(lane.ty - 29 > ZONES.graphicsTop && lane.ty + 29 < ZONES.graphicsBottom);
    }
  }
  if (lanes[0].lit && !lanes[1].lit) one = true;
}
assert.ok(one);
assert.throws(() => dispatchStudy(-1));
console.log(
  'Catalogue: ' +
    names.length +
    ' pages, contact shadows, display anchors, stride and dispatch callouts pass.',
);
