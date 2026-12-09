import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
const {handleSampleAction,ANATOMY_GRIP_CASE}=await tsImport('../src/samples/AnatomyFacelessGripSample.tsx',import.meta.url);
const {drawCharacter,upperSleeveSocket}=await tsImport('../src/lib/character.ts',import.meta.url);
const {sdf}=await tsImport('../src/vendor/anatomy/audit.mjs',import.meta.url);
const {len,sub}=await tsImport('../src/lib/rig.ts',import.meta.url);
const {assertGripSolid}=await tsImport('../src/lib/anatomy-grip-solid.ts',import.meta.url);
const views=[{origin:[0,0],scale:11.35,azimuth:52,elevation:25},{origin:[0,0],scale:15.6,azimuth:310,elevation:27}];
handleSampleAction.preflight(60);
for(let f=0;f<=180;f++)assertGripSolid(handleSampleAction.sample(f/60),ANATOMY_GRIP_CASE);
for(const t of [0,.5,1,1.2,1.5,2.42,3]){
 const {skeleton:s}=handleSampleAction.sample(t);
 for(const p of views){
  const drawn=drawCharacter(s,p,{hat:'hardhat'});
  const torso=drawn.items.find(x=>x.name==='torso');
  assert.ok(torso);
  for(const side of ['L','R']){
   const sock=upperSleeveSocket(s,side),upper=drawn.items.find(x=>x.name==='upper-sleeve'+side),lower=drawn.items.find(x=>x.name==='forearm'+side);
   assert.ok(upper&&lower);
   assert.deepEqual(upper.seg[0],sock);
   assert.ok(len(sub(sock,s.chest))<len(sub(s.shoulder[side],s.chest)),'sleeve must go inside toward torso');
   assert.ok(torso.shapes.some(x=>sdf(x,sock)<0),'authored sleeve root must overlap clothed torso');
   assert.ok(upper.shapes.some(x=>sdf(x,s.shoulder[side])<0),'anatomical shoulder lies inside sleeve');
   assert.ok(!drawn.items.some(x=>x.name==='shoulder'+side),'no detached painted shoulder ball');
   assert.deepEqual(lower.seg[1],s.wrist[side]);
  }
 }
}
console.log('Painted grip: real authored case clears the fingers; integrated sleeve roots and independent forearm depth in two projections');
