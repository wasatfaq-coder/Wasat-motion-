import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tsImport} from 'tsx/esm/api';
import {edgeRetention, extras, views} from './lib/art-core-proof.mjs';

const load = path => tsImport('../src/' + path, import.meta.url);
const {KIT_PAGES, SCALE_SPOT_FREE} = await load('samples/UniversalKitSample.tsx');
const {A, Assembly, G, K} = await load('lib/assembly.ts');
const {coin, coinStack, noteStack, flowDots} = await load('lib/money.ts');
const {unitGrid} = await load('lib/units.ts');
const {scaleView} = await load('lib/scale.tsx');
const {footContacts} = await load('components/AnatomyFacelessActor.tsx');
const {solve} = await load('lib/rig.ts');
const {memoryWalkAt} = await load('lib/anatomy-memory-walk.ts');
const {objects} = JSON.parse(fs.readFileSync('src/lib/catalog.json', 'utf8'));
const modules = Object.keys(objects).filter(id => objects[id].kind === 'kit');
assert.deepEqual(Object.keys(views).sort(), modules.sort());
const names = [...KIT_PAGES.map(p => p.id), ...extras];
assert.equal(new Set(names).size, names.length, 'Each decoded phone proof must have a unique ID');
for (const id of modules) assert(names.includes(views[id]), 'No phone view for ' + id);

// Ratios are measured in world space before camera fitting. Normalise relative
// to width, so uniform scaling is allowed. Check actual functional parts, not
// only totals (a row of screws cannot replace the hinge or the axle).
const assemblies = {
  fruit: [[44.8, 44.8, 27.04], 'foot bowl pearstem appleleaf grapesstalk'],
  data: [[102, 89.5, 49.8], 'plinthfoot barsocket barcap piew ruleredge'],
  balance: [[47.4, 14, 24.4], 'balancepost balancebeam balancechain balancepan balanceweight'],
  docs: [[111.6, 40.6, 42.2], 'stamppad stampneck cabinetdivider drawerhandle drawerfolder'],
  map: [[94, 64, 39.5], 'tableleg tablebracket compassneedle routepinhead regiona'],
  chron: [[136, 42, 19], 'railtrack stationssign carriagewheel gearacap gearbcap'],
  storm: [[32.63, 22.78, 38.46], 'belly core bolt'],
  tangle: [[32.82, 32.87, 22.25], 'core loop end'],
  bloom: [[26.22, 26.22, 47.34], 'potsoil stemcollar petalpin stamen'],
  trapdoor: [[60, 39.7, 18.25], 'pit board leafbatten hingestrap'],
  crowd: [[30.04, 33.19, 17.2], 'fshoe fleg ftorso fhand fhead'],
  people: [[44.8, 51.7, 20.58], 'qshoe sknee sshin happyhead'],
  phone: [[46.4, 29.32, 2.9], 'padcable phoneglass phonescreen phoneport phonespeaker'],
  monitor: [[54, 14, 42], 'monitorcolumn monitorhinge monitorbezel monitorvent monitorcable'],
  cash: [[32.28, 48.24, 6.58], 'stackAface stackCface notesband loose'],
  lab: [[80, 34, 60.8], 'leg burnerknob hose tripodleg flaskliquid sinkdrain faucetaerator'],
  swatches: [[82, 34, 5.8], 'board peg tab swatchmetal swatchwood swatchfabric'],
};

function checkBuild(id, items) {
  const [dimensions, required] = assemblies[id];
  const parts = new Set(items.filter(i => i.shapes.length && i.svg.includes('<path'))
    .map(i => i.name.split('.').slice(1).join('').replace(/[^a-zA-Z]/g, '')));
  for (const part of required.split(' ')) assert(parts.has(part), id + ': missing ' + part);
  const boxes = items.flatMap(i => i.shapes).map(s => A.boundsOf(s));
  const size = dimensions.map((_, k) => Math.max(...boxes.map(b => b.max[k])) - Math.min(...boxes.map(b => b.min[k])));
  for (const k of [1, 2])
    assert(Math.abs(size[k] / size[0] * dimensions[0] / dimensions[k] - 1) < 0.025, id + ': distorted proportions');
}
const builds = new Set(KIT_PAGES.map(p => p.A));
for (const [id] of Object.entries(assemblies)) {
  const build = KIT_PAGES.find(p => p.id === id).A;
  checkBuild(id, build.R.items);
  builds.delete(build);
}
assert.equal(builds.size, 0, 'Unreviewed assembly in showcase');
const money = KIT_PAGES.find(p => p.id === "cash").svg();
assert(money.includes("iso-dots") && money.indexOf("iso-dots") < money.indexOf("iso-solid"), "route must sit behind coins");
const chron = KIT_PAGES.find(p => p.id === 'chron').A;
for (const name of ['chron.gear.a', 'chron.gear.b']) {
  const {svg} = chron.R.items.find(i => i.name === name);
  assert(svg.includes('iso-underpaint') && svg.indexOf('iso-underpaint') < svg.indexOf('iso-fill'),
    name + ': hidden tooth flanks must not cross the top face');
}
assert(KIT_PAGES.find(p => p.id === 'swatches').svg().includes('sample-grain'));
const monitor = KIT_PAGES.find(p => p.id === 'monitor').A;
assert.throws(() => checkBuild('monitor', monitor.R.items.filter(p => !p.name.endsWith('.hinge'))), /missing monitorhinge/);
const P = monitor.P;
const rod = new Assembly('test', P);
rod.cyl('tooHigh', 0, 0, 2, 0, 120);
assert.throws(() => checkBuild('monitor', [...monitor.R.items, ...rod.R.items]), /distorted proportions/);

for (const factor of [0.25, 1, 3]) {
  const grid = new Assembly('grid', P);
  const {w, d} = unitGrid(grid, 'tray', [0, 0, 0], 12, {cols: 4, marked: 3, cell: 4 * factor});
  assert(Math.abs(w / factor - 22) < 1e-6 && Math.abs(d / factor - 16.8) < 1e-6);
  assert.equal(grid.R.items.length, 13);
  assert.equal(grid.R.items.filter(i => i.svg.includes('data-lit')).length, 3);
  const cash = new Assembly('money', P);
  coinStack(cash, 'coins', [0, 0, 0], 3, {r: 4 * factor, t: 0.8 * factor});
  const height = noteStack(cash, 'notes', [14, 0, 0], 3, {w: 30 * factor, d: 14 * factor});
  assert(Math.abs(height / factor - 1.15) < 1e-7);
  assert.equal(cash.R.items.filter(i => i.svg.includes('iso-halo')).length, 2);
  assert(!/NaN|Infinity/.test(grid.svg() + cash.svg()));
}
assert.throws(() => unitGrid(rod, 'oops', [0, 0, 0], 3, {marked: 4}), /invalid count/);
assert.throws(() => coin(rod, 'oops', [0, 0, 0], {t: 0}), /invalid dimensions/);
assert.throws(() => flowDots(P, [[0, 0, 0], [1, 0, 0]], 0, {spacing: 0}), /spacing/);
const post = rod.turned('post', [[1, 2], [12, 4]], G.frameAlong([4, 5, 6], [0, 0, 1]), {ground: true, shadow: 'part'});
assert(post.svg.includes('class="iso-halo" d="' + K.onTop(K.circleRing(4, 5, 2, 32), 7, P, true) + '"'));

assert(SCALE_SPOT_FREE);
const level = {id: 'outer', box: [[0, 0, 0], [4, 4, 4]], draw: () => null};
const chain = factor => [{...level, inner: {at: [1, 1, 4], factor, mounted: true}}, {...level, id: 'inner'}];
assert.throws(() => scaleView(chain(0), 0.5), /factor/);
for (let frame = 0; frame <= 60; frame++) {
  const {cam, layers} = scaleView(chain(4), frame / 60);
  assert.equal(layers[1].localZoom, cam.zoom / 4);
  assert.equal(layers[1].opacity, 1);
}
let lifted = false;
for (let frame = 60; frame < 180; frame++) {
  const s = solve(memoryWalkAt(frame).walker);
  const contacts = footContacts(s, P, 0);
  assert(contacts.some(c => c.opacity > 0.9), 'lost stance at ' + frame);
  if (contacts.some(c => c.opacity < 0.3)) lifted = true;
  const raised = footContacts({...s, ankle: {...s.ankle, L: G.add3(s.ankle.L, [0, 0, 8])}}, P, 0);
  assert.deepEqual(raised[0].points, contacts[0].points);
  assert(raised[0].opacity < contacts[0].opacity);
}
assert(lifted);
const chart = {width: 360, height: 640, rgb: Buffer.alloc(360 * 640 * 3, 245)};
const blank = {...chart, rgb: Buffer.from(chart.rgb)};
for (let y = 200; y < 400; y++) chart.rgb.fill(30, (360 * y + 100) * 3, (360 * y + 200) * 3);
assert.equal(edgeRetention(chart, chart), 1);
assert.equal(edgeRetention(chart, blank), 0);
assert.equal(edgeRetention(blank, blank), 0);
console.log('Art core:', modules.length, 'modules,', Object.keys(assemblies).length, 'assemblies,', names.length, 'views.');
