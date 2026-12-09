import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';

const {createPickCarryPlace}=await tsImport('../src/lib/anatomy-pick-carry-place.ts',import.meta.url);
const {ANATOMY_GRIP_CASE,pickupDemo}=await (async()=>{
  const {ANATOMY_GRIP_CASE}=await tsImport('../src/samples/AnatomyFacelessGripSample.tsx',import.meta.url);
  const {pickupDemo}=await tsImport('../src/samples/AnatomyPickCarryPlaceSample.tsx',import.meta.url);
  return {ANATOMY_GRIP_CASE,pickupDemo};
})();
const {palmContact}=await tsImport('../src/lib/anatomy-faceless-actions.ts',import.meta.url);
const {gripLocal,inspectGripSolid}=await tsImport('../src/lib/anatomy-grip-solid.ts',import.meta.url);
const {sub,len}=await tsImport('../src/lib/rig.ts',import.meta.url);

const D=(a,b)=>len(sub(a,b));
const near=(a,b,e=1e-5)=>Math.abs(a-b)<e;
const view = Array.from({length:420},(_,f)=>pickupDemo.sample(f/60));
assert.equal(pickupDemo.seconds,7);
assert.equal(view.length,420);
const at=(f)=>view[f];
const checkContactShape=(sample)=>{
  const checked=inspectGripSolid(sample.action,ANATOMY_GRIP_CASE);
  assert.ok(checked.ok,checked.errors.join('; '));
  if (checked.held) {
    assert.equal(checked.contacts.length,2);
    for(const c of checked.contacts) {
      assert.ok(Math.abs(c.gap)<1e-5);
      assert.ok(c.normalAlignment>.9999);
      assert.ok(c.endMargin>1.55);
    }
    for(const [side,y] of [['L',8],['R',-8]]) {
      const local=gripLocal(sample.action.prop,palmContact(sample.action.skeleton.hand[side]));
      assert.ok(D(local,[0,y,0])<1e-4,`locked ${side} palm moved relative to the same physical handle`);
    }
  }
};
const tracker={L:null,R:null};
const modes={L:[],R:[]};
const maxClearance={L:0,R:0};
let casesMoved=0;
for(const [f,sample] of view.entries()){
  const {action,feet}=sample;
  const seconds=f/60;
  const attached=seconds>=pickupDemo.marks.grip&&seconds<=pickupDemo.marks.release;
  assert.equal(action.contact.L,attached,`left contact at frame ${f}`);
  assert.equal(action.contact.R,attached,`right contact at frame ${f}`);
  checkContactShape(sample);
  assert.ok(feet.L.weight+feet.R.weight>.99,`no loaded support at frame ${f}`);
  assert.ok( feet.L.mode!=='air'||feet.R.mode!=='air',`both feet airborne at frame ${f}`);
  for(const side of ['L','R']){
    const foot=feet[side];
    const weights=foot.weight;
    if(weights>.01) assert.equal(foot.mode,'sole','weight is over the already planted main sole');
    for(const p of Object.values(foot.sole)) assert.ok(p[2]>=-1e-5,`sole dipped through floor at ${f}`);
    const anchor=foot.mode==='sole'?foot.sole.ball:foot.mode==='air'?null:foot.sole[foot.mode];
    if(anchor) {
      assert.ok(near(anchor[2],0),`contact anchor floated at frame ${f}`);
      if(tracker[side]?.mode===foot.mode) assert.ok(D(tracker[side].anchor,anchor)<1e-5,`sliding ${side}/${foot.mode} at ${f}`);
    }
    if(foot.mode==='air') maxClearance[side]=Math.max(maxClearance[side],Math.min(...Object.values(foot.sole).map(p=>p[2])));
    if(f>0) {
      const was=view[f-1].feet[side];
      if(was.mode==='sole'&&foot.mode==='ball')
        assert.ok(D(was.sole.ball,foot.sole.ball)<1e-5,'toe-off shifts the supporting ball');
      if(was.mode==='heel'&&foot.mode==='sole')
        assert.ok(D(was.sole.heel,foot.sole.heel)<1e-5,'lowering the foot shifts the touching heel');
    }
    tracker[side]={mode:foot.mode,anchor};
    if(modes[side].at(-1)!==foot.mode) modes[side].push(foot.mode);
  }
  if(f>0) {
    const prev=view[f-1];
    const propDelta=D(prev.action.prop.position,action.prop.position);
    assert.ok(propDelta<.25,'carrier jump');
    if(propDelta>.001) {
      casesMoved++;
      assert.ok(attached,`prop moved without both hands, frame ${f}`);
    }
    for(const side of ['L','R']){
      assert.ok(D(action.skeleton.ankle[side],prev.action.skeleton.ankle[side])<2.1,`ankle pops at ${f}`);
    }
  }
}
assert.deepEqual(modes,{L:['sole','ball','air','heel','sole'],R:['sole','ball','air','heel','sole']});
assert.ok(maxClearance.L>2&&maxClearance.R>2,'each actual swing needs visibly clear sole height');
assert.ok(casesMoved>180,'action must contain actual changing samples');
for(const [frame,phase] of [[18,'idle'],[106,'lift'],[202,'carry'],[286,'place'],[321,'set-down'],[355,'release'],[396,'open']])
  assert.equal(at(frame).phase,phase);
const z=frame=>at(frame).action.prop.position[2];
const x=frame=>at(frame).action.prop.position[0];
assert.ok(z(144)-z(89)>4.95 && near(x(144),x(89)),'lift: rise without horizontal skating');
assert.ok(x(270)-x(144)>15.9 && near(z(270),z(144)),'carry: translate case at constant carry height');
assert.ok(z(270)-z(318)>4.95 && near(x(270),x(318)),'place: lower without sliding');
assert.deepEqual(at(318).action.prop,at(419).action.prop,'set-down stays put through release');
assert.ok(near(z(321)+ANATOMY_GRIP_CASE.boxes[0].min[2],pickupDemo.destinationTop));
for(const [frame,minimum] of [[18,3],[64,0.2],[396,4]]){
  const s=at(frame);
  assert.ok(!s.action.contact.L&&!s.action.contact.R);
  for(const side of ['L','R'])
    assert.ok(D(palmContact(s.action.skeleton.hand[side]),s.action.grips[side].point)>minimum,`hand nominally released but position still touching at ${frame}`);
}
for(const f of [396,18,202,89,321]) assert.deepEqual(pickupDemo.sample(f/60),view[f],'random seek changed a frame');
pickupDemo.preflight(60);
const grip=y=>({point:[0,y,0],forward:[1,0,0],palmNormal:[0,0,-1]});
const args={origin:[7,-4,3],yaw:.48,seconds:8,solid:ANATOMY_GRIP_CASE,grips:{L:grip(8),R:grip(-8)}};
const alternate=createPickCarryPlace(args);
alternate.preflight(60);
assert.ok(near(alternate.sample(alternate.marks.place).action.prop.position[1]-
  alternate.sample(alternate.marks.carry).action.prop.position[1],16*Math.sin(.48)));
assert.throws(()=>createPickCarryPlace({...args,stride:50}),/moderate/);
assert.throws(()=>pickupDemo.sample(-.1),/outside/);
assert.throws(()=>createPickCarryPlace({...args,grips:{L:grip(-8),R:grip(8)}}).preflight(60),/grip|arm|palm/i);
console.log('Pick → carry 2 steps → place → release: 420 exact 60fps samples, sole/toe/heel anchors, bilateral rigid open/close, actual displacement, physical grips and retimed rotated reuse passed.');
