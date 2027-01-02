import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ball, tube} from '../src/vendor/anatomy/audit.mjs';
import {jointTracker, mechanicalProblems} from './lib/mechanical-joints.mjs';

const {pressDrive, pressPose, AnatomyPress} = await tsImport(
  '../src/components/AnatomyPress.tsx',
  import.meta.url,
);
const {checkLinearDrive, linearDrive} = await tsImport('../src/lib/anatomy-linear-drive.ts', import.meta.url);
const {SHADOW} = await tsImport('../src/theme/tokens.ts', import.meta.url);
const contact = {feed: 1, down: 1, lift: 0, exit: 0};
for (const state of [
  {...contact, feed: 0.7},
  {...contact, down: 0.5, lift: 0.1},
  {...contact, exit: 0.1},
])
  assert.throws(() => pressPose(state), /order/);
let previousShadow;
for (const f of [0, 0.5, 1]) {
  const seats = linearDrive(pressDrive, f);
  for (const key of ['axis', 'top', 'bottom']) {
    const broken = structuredClone(seats);
    broken[3][key] += 1;
    assert.throws(() => checkLinearDrive(pressDrive, broken, f), /hub/);
  }
  const svg = renderToStaticMarkup(createElement(AnatomyPress, {state: {...contact, down: f}}));
  assert.deepEqual(
    [...svg.matchAll(/data-press="([^"]+)"/g)].map((m) => m[1]),
    ['frame', ...(f === 1 ? ['print'] : []), 'shadow', 'ram', 'pad', 'plate', 'hub', 'rod', 'clamp', 'piston', 'guide'],
  );
  assert.ok(svg.includes('data-press="ram" transform="translate(400 ' + seats[0].top + ')"'));
  assert.ok(svg.includes('height="199"'));
  const shadow = svg.match(/<ellipse data-press="shadow"[^>]+>/)[0];
  const value = (name) => Number(shadow.match(new RegExp(name + '="([^"]+)"'))[1]);
  assert.equal(value('cy'), pressDrive.stop + SHADOW.drop);
  assert.ok(value('opacity') >= SHADOW.opacityMin && value('opacity') <= SHADOW.opacityMax);
  if (previousShadow) {
    assert.ok(value('rx') < previousShadow.radius);
    assert.ok(value('opacity') > previousShadow.opacity);
  }
  if (f === 1) assert.equal(value('cx'), pressDrive.axis);
  previousShadow = {radius: value('rx'), opacity: value('opacity')};
}
assert.throws(() => linearDrive({...pressDrive, guideStart: 190}, 1), /guide/);
assert.throws(() => linearDrive({...pressDrive, guideEnd: 265}, 0), /guide/);
assert.throws(() => linearDrive({...pressDrive, stop: 499}, 1), /stop/);

const base = [0, 0, 0];
const body = (origin, angle = 0) => ({
  origin,
  angle,
  x: [Math.cos(angle), Math.sin(angle), 0],
  y: [-Math.sin(angle), Math.cos(angle), 0],
});
const parent = {part: 'unit/base', shape: 'anchor', anchor: base},
  child = {part: 'unit/arm', shape: 'tip', anchor: base};
const track = (kind, opts = {}) => jointTracker([{parent, child, kind, ...opts}]);
const model = (at, turn = 0, spin = 0) => ({
  bodies: {'unit/base': body(base, spin), 'unit/arm': body(at, turn)},
  assembly: {R: {solids: [tube([base, [0, 0, 5]], [0.4, 0.4], {name: 'anchor'})]}},
  extra: [{name: 'tip', shapes: [ball(at, 0.5)]}],
});
const fixed = track('fixed'),
  hinge = track('hinge'),
  slide = track('slide', {axis: [0, 0, 1], min: 0, max: 4});
const mesh = track('mesh', {radii: [2, 1]});
for (let i = 0; i <= 120; i++) {
  const t = i / 120;
  fixed(model(base, t, t));
  hinge(model(base, t));
  slide(model([0, 0, 4 * t]));
  mesh(model([3, 0, 0], -2 * t, t));
}
assert.throws(() => fixed(model(base, 0.1)), /rotation/);
assert.throws(() => hinge(model([0.01, 0, 0])), /open joint/);
const tilted = model(base);
tilted.bodies['unit/arm'].y = [0, 0, 1];
assert.throws(() => hinge(tilted), /tilted/);
assert.throws(() => slide(model([0.001, 0, 2])), /guide/);
assert.throws(() => slide(model([0, 0, 4.1])), /travel/);
assert.throws(() => mesh(model([3, 0, 0], 1, 1)), /ratio/);
assert.throws(() => mesh(model([3.01, 0, 0], -2, 1)), /spacing/);
const fake = model(base);
fake.extra[0].shapes = [ball([3, 0, 0], 0.5)];
assert.throws(() => fixed(fake), /anchor off solid/);

const register = {
  scenes: {
    demo: {
      mode: 'mechanism',
      constructionDetail: {
        parts: [
          {layer: 'unit', part: 'base', modelParts: ['anchor'], mount: {relation: 'base'}},
          {layer: 'unit', part: 'arm', mount: {relation: 'hinge', target: 'unit/base'}, dynamic: true},
        ],
      },
    },
  },
};
const timeline = {fps: 60, scenes: [{id: 'demo', from: 80, durationInFrames: 121}]};
const spec = {
  id: 'demo',
  fps: 60,
  frames: 121,
  pose: (f) => model(base, f / 120),
  joints: [{parent, child, kind: 'hinge'}],
};
const check = async (patch) =>
  (await mechanicalProblems({register, timeline, load: async () => [{...spec, ...patch}]})).join();
assert.equal(await check({}), '');
assert.match(await check({pose: () => model(base)}), /stationary/);
assert.match(
  await check({joints: [{parent: {...parent, shape: 'wrong'}, child, kind: 'hinge'}]}),
  /unregistered/,
);
assert.match(await check({frames: 120}), /duration/);
assert.match(await check({joints: []}), /missing or duplicate/);
assert.match(await check({pose: (f) => model(f === 67 ? [0, 0, 0.1] : base)}), /frame 67 .*147.*arm/);
console.log('Mechanical joints: rigid ram, slide, hinge, mesh and mid-stroke failures checked.');

// Independent scene-level screw-frame proof. The actual cylindrical
// shaft/bore fit and off-axis solid's rigid trajectory are additionally
// required in the blueprint/craft gate.
const {disc,ring}=await import('../src/vendor/anatomy/audit.mjs');
const screwParent={part:'unit/base',shape:'anchor',anchor:[0,0,0]};
const screwChild={part:'unit/arm',shape:'tip',anchor:[1.5,0,0]};
const screwJoint={parent:screwParent,child:screwChild,kind:'screw',lead:1.25,min:0,max:2.5};
const F=o=>({o,a:[0,0,1],u:[1,0,0],v:[0,1,0]});
const screwModel=(z,angle,dx=0)=>({
  bodies:{'unit/base':body(base),'unit/arm':body([dx,0,z],angle)},
  assembly:{R:{solids:[disc(F(base),-2,6,1,{name:'anchor'}),ring(F([dx,0,z]),-1,1,1.04,2,{name:'tip'})]}},
});
const screwTracker=jointTracker([screwJoint]);
for(let i=0;i<=120;i++)screwTracker(screwModel(2.5*i/120,4*Math.PI*i/120));
const freshScrew=()=>{
  const t=jointTracker([screwJoint]);t(screwModel(0,0));return t;
};
assert.throws(()=>freshScrew()(screwModel(.25,0)),/screw advance/);
assert.throws(()=>freshScrew()(screwModel(-.3125,Math.PI/2)),/screw advance/);
assert.throws(()=>freshScrew()(screwModel(.3125,Math.PI/2,.01)),/coaxial/);
assert.throws(()=>freshScrew()(screwModel(.625,Math.PI)),/half-turn/);
const negative=jointTracker([{...screwJoint,lead:-1.25,min:-2.5,max:0}]);
for(let i=0;i<=120;i++)negative(screwModel(-2.5*i/120,4*Math.PI*i/120));
const screwRegister=structuredClone(register);
screwRegister.scenes.demo.constructionDetail.parts[1].mount.relation='drive';
screwRegister.scenes.demo.constructionDetail.parts[1].modelParts=['tip'];
const screwSpec={...spec,joints:[screwJoint],pose:f=>screwModel(2.5*f/120,4*Math.PI*f/120)};
const screwCheck=async patch=>(await mechanicalProblems({register:screwRegister,timeline,load:async()=>[{...screwSpec,...patch}]})).join();
assert.equal(await screwCheck({}),'');
assert.match(await screwCheck({pose:f=>screwModel(2.5*f/120+(f===67?.1:0),4*Math.PI*f/120)}),/frame 67.*screw advance/);
console.log('Mechanical screw joint: signed lead and rotation, coaxial frames, bounded travel, mid-frame failures checked.');
