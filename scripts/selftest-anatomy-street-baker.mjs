import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';

const {STREET_TRAY,STREET_COUNTER_TOP,STREET_COUNTER:counter,streetBakerAt}=
  await tsImport('../src/lib/anatomy-street-baker.ts',import.meta.url);
const {inspectGripSolid,distanceToGripBox}=await tsImport('../src/lib/anatomy-grip-solid.ts',import.meta.url);
const {palmContact}=await tsImport('../src/lib/anatomy-faceless-actions.ts',import.meta.url);
const {BODY_R,len,segDist,sub}=await tsImport('../src/lib/rig.ts',import.meta.url);
const {drawCharacter}=await tsImport('../src/lib/character.ts',import.meta.url);
const {STREET_PROJECTION}=await tsImport('../src/lib/anatomy-memory-walk.ts',import.meta.url);

const sides=['L','R'],delta=(a,b)=>len(sub(a,b));
let last,sliding=0,minFinger=Infinity,maxPalm=0,maxShoulder=0,maxElbow=0;
for(let f=450;f<820;f++){
 const state=streetBakerAt(f),sk=state.skeleton;
 const report=inspectGripSolid(state,STREET_TRAY);
 assert.ok(report.ok,`frame ${f}: ${report.errors.join('; ')}`);
 const base=state.prop.position[2]+STREET_TRAY.boxes[0].min[2];
 assert.ok(base>=STREET_COUNTER_TOP&&base-STREET_COUNTER_TOP<.09,`tray cannot intersect or float above the counter at ${f}`);
 if(last&&delta(last.prop.position,state.prop.position)>1e-5){
  assert.ok(last.contact.L&&last.contact.R&&report.held&&report.contacts.length===2,`both palms must be set on the handles before the tray responds at ${f}`);
  sliding++;
 }
 for(const side of sides){
  if(state.contact[side])
   assert.ok(delta(palmContact(sk.hand[side]),state.grips[side].point)<1e-4,`palm slides off grip ${side} at ${f}`);
  assert.ok(segDist(sk.elbow[side],sk.pelvis,sk.chest).d>BODY_R.torso+BODY_R.upper,`elbow inside baker ${side} at ${f}`);
  assert.ok(distanceToGripBox(sk.elbow[side],sk.wrist[side],counter)>BODY_R.fore,`forearm enters counter ${side} at ${f}`);
  for(const [j,finger] of sk.hand[side].chain.entries())
   for(let i=1;i<finger.length;i++){
    const r=sk.hand[side].radii[j]*(1-(i-1)*.1);
    minFinger=Math.min(minFinger,distanceToGripBox(finger[i-1],finger[i],counter)-r);
   }
  if(last){
   assert.ok(delta(sk.ankle[side],last.skeleton.ankle[side])<1e-7,`planted foot moved at ${f}`);
   maxPalm=Math.max(maxPalm,delta(palmContact(sk.hand[side]),palmContact(last.skeleton.hand[side])));
   maxShoulder=Math.max(maxShoulder,delta(sk.shoulder[side],last.skeleton.shoulder[side]));
   maxElbow=Math.max(maxElbow,delta(sk.elbow[side],last.skeleton.elbow[side]));
  }
 }
 last=state;
}
assert.ok(sliding>85,'a full visible slide, not a few manually sampled poses');
assert.ok(minFinger>0,'no finger penetrates the physical tabletop');
assert.ok(maxPalm<.28&&maxShoulder<.18&&maxElbow<.43,'a reach, grip or slide must not produce an IK snap');
assert.ok(delta(streetBakerAt(500).prop.position,streetBakerAt(753).prop.position)>15);
for(const frame of [594,672]){
 const {items}=drawCharacter(streetBakerAt(frame).skeleton,STREET_PROJECTION,{appearance:'baker',hat:'cap',accent:'none'});
 const ids=items.map(x=>x.name);
 for(const part of ['head','torso','jacket-sleeveL','jacket-sleeveR','handL','handR'])
  assert.ok(ids.includes(part),`waist-up baker needs a complete visible ${part}`);
 assert.ok(!ids.some(name=>/(shoe|seat|thigh|shin|knee|foot)/i.test(name)),'baker behind a counter must not draw lower body fragments');
}
console.log(`Street baker: 370 frames; ${sliding} loaded slide frames. Two held edges, tabletop and planted feet verified; maximum palm step ${maxPalm.toFixed(3)} units.`);
