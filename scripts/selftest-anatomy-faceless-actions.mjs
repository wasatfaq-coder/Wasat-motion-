import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {tsImport} from 'tsx/esm/api';

const {twoHandAction, palmContact, propPoint, profileSpace, FACELESS_PROFILES} = await tsImport('../src/lib/anatomy-faceless-actions.ts', import.meta.url);
const {ANATOMY_GRIP_CASE} = await tsImport('../src/samples/AnatomyFacelessGripSample.tsx', import.meta.url);
const {AnatomyFacelessActor} = await tsImport('../src/components/AnatomyFacelessActor.tsx', import.meta.url);
const {iso} = await tsImport('../src/vendor/anatomy/iso-kit.ts', import.meta.url);
const {stand, len, sub} = await tsImport('../src/lib/rig.ts', import.meta.url);

const Grip = (y) => ({point: [0,y,0], forward: [1,0,0], palmNormal: [0,0,-1]});
const pose = (position, yaw = 0) => ({position, yaw});
const standing = () => stand([0,0,0]);
const spec = {
  initial: pose([16,0,50]), grips: {L: Grip(8), R: Grip(-8)},
  reachAt: .30, contactAt: 1, reactAt: 1.15,
  keys: [
    {time: 2, to: pose([16,0,55]), beat: 'lift'},
    {time: 3, to: pose([16,0,55], .16), beat: 'rotate'},
    {time: 4, to: pose([19,2,55], .16), beat: 'carry'},
    {time: 5, to: pose([20,2,55], .16), beat: 'insert'},
  ],
  release: {at: 5.25, end: 6},
};
const action = twoHandAction(spec, standing);
action.preflight(60);

for (const t of [0,.3,.7,.999,1,1.14,1.15])
  assert.deepEqual(action.sample(t).prop, spec.initial, 'no early prop motion');
assert.deepEqual(action.sample(.999).contact,{L:false,R:false});
assert.deepEqual(action.sample(1).contact,{L:true,R:true});
assert.ok(action.sample(1.75).prop.position[2] > 50);
assert.equal(action.sample(2.5).prop.position[2],55);
assert.ok(action.sample(2.5).prop.yaw > 0);
assert.ok(action.sample(3.5).prop.position[1] > 0);
assert.ok(action.sample(4.5).prop.position[0] > 19);
assert.deepEqual(action.sample(5.25).contact,{L:true,R:true});
assert.deepEqual(action.sample(5.251).contact,{L:false,R:false});
assert.deepEqual(action.sample(6).prop,action.sample(20).prop);
assert.deepEqual(action.sample(3.4),action.sample(3.4),'sampling is deterministic and stateless');

const projection = {origin:[540,1000],scale:5,azimuth:45,elevation:35.264};
const pivot = [0,0,0], origin = iso(pivot,projection);
const tall = profileSpace(FACELESS_PROFILES.tall,origin);
const stocky = profileSpace(FACELESS_PROFILES.stocky,origin);
assert.deepEqual(tall.project(origin),origin);
assert.deepEqual(stocky.project(origin),origin);
const shot = action.sample(2.84);
assert.ok(tall.project(iso(shot.skeleton.head,projection))[1] < stocky.project(iso(shot.skeleton.head,projection))[1]);
assert.ok(stocky.project([origin[0]+40,origin[1]])[0] > tall.project([origin[0]+40,origin[1]])[0]);

for (let frame=60;frame<=315;frame++) {
  const state=action.sample(frame/60);
  for (const side of ['L','R']) {
    const actual=palmContact(state.skeleton.hand[side]), target=propPoint(state.prop,spec.grips[side].point);
    assert.ok(len(sub(actual,target)) < .0001,`palm ${side} detached at ${frame}`);
    assert.deepEqual(state.grips[side].point,target);
    for (const p of [tall,stocky]) {
      const [x,y]=p.project(iso(actual,projection)), [a,b]=p.project(iso(target,projection));
      assert.ok(Math.hypot(x-a,y-b)<.001,`profile detached ${side} at ${frame}`);
    }
  }
}

const propGraphic = (state,P) => ({
  behind: createElement('path',{d:`M${iso(state.grips.L.point,P).join(' ')}L${iso(state.grips.R.point,P).join(' ')}`,'data-proof':'prop'}),
  inFront: createElement('path',{d:'M0 0L1 0','data-proof':'front'}),
});
const actor=(profile,outfit={hat:'cap'}) => renderToStaticMarkup(createElement(AnatomyFacelessActor,{projection,pivot,profile,outfit,state:shot,gripSolid:ANATOMY_GRIP_CASE,prop:propGraphic}));
const thinSvg=actor(FACELESS_PROFILES.tall),wideSvg=actor(FACELESS_PROFILES.stocky);
assert.notEqual(thinSvg,wideSvg);
for(const [svg,p] of [[thinSvg,tall],[wideSvg,stocky]]) {
  assert.ok(svg.startsWith(`<g class="ns" transform="${p.transform}">`),'one transformed group for actor and prop');
  assert.match(svg,/data-proof="prop".+<g>.+data-proof="front"/s);
  assert.doesNotMatch(svg,/<image|<foreignObject|data:image/i);
}
assert.throws(()=>actor(FACELESS_PROFILES.tall,{tool:'wrench'}),/cannot combine/);
assert.throws(()=>profileSpace({width:0,height:1},origin),/moderate finite/);

const badReach=structuredClone(spec);
badReach.initial.position=[90,0,50];
assert.throws(()=>twoHandAction(badReach,standing).sample(1),/palm cannot reach/);
const badRight=structuredClone(spec);
badRight.grips.R.point[1]=-48;
assert.throws(()=>twoHandAction(badRight,standing).preflight(60),/R palm cannot reach/);
const badYaw=structuredClone(spec);
badYaw.grips.R.palmNormal=[0,0,1];
assert.throws(()=>twoHandAction(badYaw,standing).sample(1),/R grip orientation is incompatible/);
const badClock=structuredClone(spec);
badClock.reactAt=.8;
assert.throws(()=>twoHandAction(badClock,standing),/contactAt <= reactAt/);
const badPair=structuredClone(spec);
badPair.grips.R.point=[0,8,2];
assert.throws(()=>twoHandAction(badPair,standing),/too close/);
const badInsert=structuredClone(spec);
badInsert.keys[3].to.yaw+=.15;
assert.throws(()=>twoHandAction(badInsert,standing),/insert key has incompatible motion/);
console.log('Faceless Anatomy: shared tall/stocky silhouette transforms, bilateral sliding tolerance, contact-first lift/rotate/carry/insert/release, rejected unreachable/invalid grips.');
