import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';

const {twoHandAction,propPoint} = await tsImport('../src/lib/anatomy-faceless-actions.ts',import.meta.url);
const {assertGripSolid,inspectGripSolid,gripLocal,distanceToGripBox} = await tsImport('../src/lib/anatomy-grip-solid.ts',import.meta.url);
const {stand,len,sub} = await tsImport('../src/lib/rig.ts',import.meta.url);

const grip=y=>({point:[0,y,0],forward:[1,0,0],palmNormal:[0,0,-1]});
const pose=(position,yaw=0)=>({position,yaw});
const action=twoHandAction({
  initial:pose([16,0,50]),grips:{L:grip(8),R:grip(-8)},
  reachAt:.3,contactAt:1,reactAt:1.15,
  keys:[
    {time:2,to:pose([16,0,55]),beat:'lift'},
    {time:3,to:pose([16,0,55],.16),beat:'rotate'},
    {time:4,to:pose([19,2,55],.16),beat:'carry'},
    {time:5,to:pose([20,2,55],.16),beat:'insert'},
  ],
},()=>stand([0,0,0]));
const bar=(id,y)=>({id,a:[0,y-1.6,-1.15],b:[0,y+1.6,-1.15],radius:1.15,support:{box:y>0?'rail-foot-L':'rail-foot-R',point:[-.72,y,-2.015]}});
const model={
  body:'body',
  handles:{L:bar('near-rail',8),R:bar('far-rail',-8)},
  boxes:[
    {id:'body',min:[7,-14,-7],max:[22,14,0]},
    {id:'bridge-L',min:[0,11.8,-7.2],max:[8,14,-4.5]},
    {id:'bridge-R',min:[0,-14,-7.2],max:[8,-11.8,-4.5]},
    {id:'rail-foot-L',min:[-1.35,7.2,-6.8],max:[-.65,8.8,-1.99]},
    {id:'rail-foot-R',min:[-1.35,-8.8,-6.8],max:[-.65,-7.2,-1.99]},
    {id:'runner-L',min:[-1.35,7.2,-7.2],max:[8,8.8,-6.6]},
    {id:'runner-R',min:[-1.35,-8.8,-7.2],max:[8,-7.2,-6.6]},
  ],
};
for(let f=60;f<=300;f++){
  const state=action.sample(f/60);
  const proof=assertGripSolid(state,model);
  assert.equal(proof.held,true);
  assert.equal(proof.contacts.length,2);
  assert.equal(proof.contacts[0].handle,'near-rail');
  assert.equal(proof.contacts[1].handle,'far-rail');
  for(const c of proof.contacts){
    assert.ok(Math.abs(c.gap)<.00001);
    assert.ok(c.normalAlignment>.9999);
  }
  const p=[1.8,7.55,-3.3];
  assert.ok(len(sub(gripLocal(state.prop,propPoint(state.prop,p)),p))<.00001,'moving prop inverse frame loses precision');
}

const state=action.sample(2.5);
const old=structuredClone(model);
old.boxes=[{id:'old-full-slab',min:[-6,-15,-6],max:[21,15,0]}];
const rejected=inspectGripSolid(state,old);
assert.equal(rejected.ok,false);
for(const hand of ['L','R']) assert.ok(rejected.errors.some(x=>x.startsWith(`${hand} finger`)&&x.includes('old-full-slab')));
assert.throws(()=>assertGripSolid(state,old),/intersects closed solid old-full-slab/);

const unsupported=structuredClone(model);
unsupported.handles.L.a[2]-=1.5;
unsupported.handles.L.b[2]-=1.5;
assert.ok(inspectGripSolid(state,unsupported).errors.some(x=>x.includes('L palm does not meet the supported surface')));
const longBar=structuredClone(model);
longBar.handles.L.b[1]=11.8;
assert.ok(inspectGripSolid(state,longBar).errors.some(x=>x.includes('L finger 5')&&x.includes('centerline enters handle')));
const wrongSide=structuredClone(model);
[wrongSide.handles.L,wrongSide.handles.R]=[wrongSide.handles.R,wrongSide.handles.L];
assert.equal(inspectGripSolid(state,wrongSide).ok,false);
const disconnected=structuredClone(model);
disconnected.boxes=disconnected.boxes.filter(b=>b.id!=='runner-L');
assert.ok(inspectGripSolid(state,disconnected).errors.some(x=>x.includes('L handle near-rail has no physical connection')));
const falseWitness=structuredClone(model);
falseWitness.handles.R.support.point[0]=-.5;
assert.ok(inspectGripSolid(state,falseWitness).errors.some(x=>x.includes('R handle far-rail has no physical connection')));
const absent=structuredClone(model);
delete absent.handles.R;
assert.ok(inspectGripSolid(state,absent).errors.some(x=>x.includes('R requires a distinct')));
const box={min:[0,0,0],max:[2,2,2]};
assert.equal(distanceToGripBox([-1,1,1],[3,1,1],box),0,'midpoint crossing matters even with both ends outside');
assert.ok(Math.abs(distanceToGripBox([-.3,0,2.4],[-.3,1,2.4],box)-.5)<1e-10);
console.log('Solid grip: 241 held samples across lift/rotate/carry/insert; two finite tangent handle surfaces; old slab, floating/swapped grips and long bar in finger detected.');
