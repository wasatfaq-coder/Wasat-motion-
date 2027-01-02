import test from 'node:test';
import assert from 'node:assert/strict';
import {Assembly} from '../src/lib/assembly';
import {anatomyProjection} from '../src/lib/anatomy';
import {validateBlueprintIntegrity,type BlueprintSheet,type Point3} from '../src/lib/blueprint-sheet';
import {verifyBlueprintSeatsAtSnapshot,type SeatSolidBinding} from '../src/lib/blueprint-seat-contact';
import {buildAttentionBridge,SCENE05_BLUEPRINT} from '../src/projects/claude-how/scene05Attention.parts';

const sheet = (point:Point3=[0,0,2]):BlueprintSheet=>({
  objectId:'example-seat',kind:'mechanism',units:'kit',bounds:{width:20,depth:20,height:12},
  sources:[{id:'one',view:'section',ref:'docs/test-fixture'}],
  parts:[{id:'base',mount:'ground',purpose:'support',dimensions:[20,20,2]},
    {id:'head',mount:'base',purpose:'seated body',dimensions:[8,8,2]}],
  contacts:[{id:'seat',fromPart:'head',toPart:'base',fromPoint:point,toPoint:point,mode:'seat',tolerance:.1}],
});
function build(topZ=2){
  const a=new Assembly('fixture',anatomyProjection(10),{role:'prop'});
  a.slab('base',{x:-10,y:-10,w:20,d:20,r:0},0,2,{ground:true});
  a.cyl('head',0,0,4,topZ,2);
  return a;
}
const bindings:SeatSolidBinding[]=[{partId:'base',solidName:'fixture.base'},{partId:'head',solidName:'fixture.head'}];

test('real Assembly plate and cylinder satisfy local seat geometry; false points in same envelope do not',()=>{
  const a=build();
  assert.deepEqual(verifyBlueprintSeatsAtSnapshot(sheet(),a,bindings),{status:'pass',seatIdsChecked:['seat'],unverifiedOtherContactIds:[],issues:[]});
  for(const p of [[0,0,1],[0,0,3],[8,0,2],[0,0,2.01]] as Point3[]){
    assert.deepEqual(validateBlueprintIntegrity(sheet(p)),[],'old coordinate-only proof would pass');
    const report=verifyBlueprintSeatsAtSnapshot(sheet(p),a,bindings);
    assert.equal(report.status,'fail');assert.match(report.issues.join('\n'),/inside\/outside/);
  }
  for(const offset of [1.8,2.2])assert.equal(verifyBlueprintSeatsAtSnapshot(sheet(),build(offset),bindings).status,'fail','sunk or floating head');
});

test('two coincident surfaces with normals facing the same way cannot be called a seat',()=>{
  const same = new Assembly('fixture',anatomyProjection(10),{role:'prop'});
  same.slab('base',{x:-10,y:-10,w:20,d:20,r:0},0,2,{ground:true});
  same.cyl('head',0,0,4,0,2); // same upper surface; volumes are layered on top of each other
  const report=verifyBlueprintSeatsAtSnapshot(sheet(),same,bindings);
  assert.equal(report.status,'fail');assert.match(report.issues.join('\n'),/normals do not oppose/);
});

test('name-bound seat gate rejects missing/substr/duplicate bindings, detached SVG travel, cycles, and duplicate ids',()=>{
  const a=build();
  for (const bad of [bindings.slice(0,1),[bindings[0],{partId:'head',solidName:'head'}],
    [bindings[0],{partId:'head',solidName:'fixture.base'}],[...bindings,bindings[1]]]){
    assert.equal(verifyBlueprintSeatsAtSnapshot(sheet(),a,bad).status,'fail');
  }
  const duplicateShape=build();
  duplicateShape.R.solids.push({...duplicateShape.R.solids.find((solid:{name:string})=>solid.name==='fixture.head')});
  assert.match(verifyBlueprintSeatsAtSnapshot(sheet(),duplicateShape,bindings).issues.join('\n'),/one actual supported solid/);
  const ghost=build();
  ghost.R.solids.push({...ghost.R.solids.find((solid:{name:string})=>solid.name==='fixture.head'),name:'fixture.ghost'});
  assert.match(verifyBlueprintSeatsAtSnapshot(sheet(),ghost,[bindings[0],{partId:'head',solidName:'fixture.ghost'}]).issues.join('\n'),/no unique drawable owner/);
  const sliding=new Assembly('fixture',anatomyProjection(10),{role:'prop'});
  sliding.slab('base',{x:-10,y:-10,w:20,d:20,r:0},0,2,{ground:true});
  sliding.cyl('head',0,0,4,2,2,{piece:'head',move:[0,0,4]});
  assert.match(verifyBlueprintSeatsAtSnapshot(sheet(),sliding,bindings).issues.join('\n'),/unapplied SVG travel/);
  const cyclic=sheet();cyclic.parts.push({id:'loop',mount:'loop',dimensions:[1,1,1],purpose:'invalid'});
  assert.match(verifyBlueprintSeatsAtSnapshot(cyclic,a,bindings).issues.join('\n'),/mount cycle/);
  const dup=sheet();dup.parts.push({...dup.parts[0]});dup.contacts.push({...dup.contacts[0]});
  const report=verifyBlueprintSeatsAtSnapshot(dup,a,bindings);
  assert.match(report.issues.join('\n'),/Duplicate.*part id/);assert.match(report.issues.join('\n'),/Duplicate.*contact id/);
});

test('hinge, pin, flow and slide anchors are never called surface proof or an empty seat success',()=>{
  const a=build();const s=sheet();
  s.contacts=['hinge','pin','flow','slide'].map(mode=>({...s.contacts[0],id:mode,mode:mode as BlueprintSheet['contacts'][number]['mode']}));
  const r=verifyBlueprintSeatsAtSnapshot(s,a,[]);
  assert.equal(r.status,'not-applicable');assert.deepEqual(r.seatIdsChecked,[]);assert.deepEqual(r.unverifiedOtherContactIds,['hinge','pin','flow','slide']);
});

test('authored Claude attention bridge: exact name bindings of nine real seat contacts, hinge separately unverified',()=>{
  const realBindings:SeatSolidBinding[]=SCENE05_BLUEPRINT.parts.filter(p=>p.id!=='prism-core').map(p=>({partId:p.id,solidName:'attentionBridge.'+(p.id.startsWith('key-tower-')?p.id.replace('key-tower-','tower-socket-'):p.id)}));
  for(const frame of [0,120,240]){
    const a=buildAttentionBridge(frame).assembly;
    const r=verifyBlueprintSeatsAtSnapshot(SCENE05_BLUEPRINT,a,realBindings);
    assert.equal(r.status,'pass',r.issues.join('\n'));assert.equal(r.seatIdsChecked.length,9);assert.deepEqual(r.unverifiedOtherContactIds,['prism-on-saddle']);
    // Both endpoints still agree and are inside the broad declared envelope, but
    // moving the contact into the deck cannot prove real surface contact.
    const bad={...SCENE05_BLUEPRINT,contacts:SCENE05_BLUEPRINT.contacts.map(c=>c.id==='deck-on-plinth'?{...c,fromPoint:[0,0,14] as const,toPoint:[0,0,14] as const}:c)};
    assert.deepEqual(validateBlueprintIntegrity(bad),[]);
    const rejected=verifyBlueprintSeatsAtSnapshot(bad,a,realBindings);
    assert.equal(rejected.status,'fail');assert.match(rejected.issues.join('\n'),/Seat deck-on-plinth:.*inside\/outside/);
  }
});

import {verifyBlueprintContactTrajectory} from '../src/lib/blueprint-contact-trajectory';
import {descriptor,build as buildTrajectory,translations} from './fixtures/contact-trajectory.parts';
import {inspectCraftTrajectory} from './lib/craft-trajectory.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('actual moving slider and coaxial pin/bore are verified at all 101 authored frames',()=>{
  const report=verifyBlueprintContactTrajectory(descriptor,101,buildTrajectory,translations);
  assert.equal(report.status,'pass',report.issues.join('\n'));
  assert.equal(report.checkedFrames,101);
  assert.deepEqual(report.contactIds,['rail-seat','rail-slide','shaft-seat','bearing-axis']);
  for(const [fault,reason] of [['gap',/inside\/outside/],['sink',/inside\/outside/],['axis',/axes/],['interfere',/interference/],
    ['detached',/unapplied SVG/],['travel',/inside\/outside|translation/],['floating',/ground mount/]] as const){
    const r=verifyBlueprintContactTrajectory(descriptor,101,p=>buildTrajectory(p,fault),translations);
    assert.equal(r.status,'fail',fault);assert.match(r.issues.join('\n'),/frame 17/);assert.match(r.issues.join('\n'),reason);
  }
  for(const frameCount of [0,1,2.5,NaN])assert.equal(verifyBlueprintContactTrajectory(descriptor,frameCount,buildTrajectory).status,'fail');
});

test('missing contacts, coordinate-only flow, shortened travel and missing bindings never prove physical trajectory',()=>{
  const bad={...descriptor,sheet:{...descriptor.sheet,contacts:descriptor.sheet.contacts.filter(c=>c.id!=='rail-slide')}};
  assert.match(verifyBlueprintContactTrajectory(bad,5,buildTrajectory).issues.join('\n'),/no physical mount witness/);
  const flow={...descriptor,sheet:{...descriptor.sheet,contacts:descriptor.sheet.contacts.map(c=>c.id==='rail-slide'?{...c,mode:'flow' as const}:c)}};
  assert.match(verifyBlueprintContactTrajectory(flow,5,buildTrajectory).issues.join('\n'),/no physical mount witness/);
  const changedVector=[{...translations[0],vector:[15,0,0] as const}];
  assert.match(verifyBlueprintContactTrajectory(descriptor,5,buildTrajectory,changedVector).issues.join('\n'),/full declared travel/);
  assert.match(verifyBlueprintContactTrajectory({...descriptor,bindings:descriptor.bindings.slice(0,4)},5,buildTrajectory).issues.join('\n'),/cover every blueprint part/);
});

test('production craft helper requires actual inventory and complete named pose trajectory; empty deferred topic not promoted',async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-contact-'));
  try{
    const slug='trajectory',topic=path.join(root,'src','projects',slug),content=path.join(root,'projects',slug,'content');
    fs.mkdirSync(topic,{recursive:true});fs.mkdirSync(path.join(content,'mechanisms'),{recursive:true});
    const fixture=path.resolve('scripts/fixtures/contact-trajectory.parts.ts');
    const model=path.join(topic,'rig.parts.ts');
    fs.writeFileSync(model,'export {stateSweep,contactTrajectory,MECHANISM} from '+JSON.stringify(fixture)+';');
    const plan={parts:descriptor.sheet.parts.map(p=>({ids:[p.id],mount:p.mount})),motion:translations};
    fs.writeFileSync(path.join(content,'mechanisms','rig.craft.json'),JSON.stringify(plan));
    const reg={productionFlowVersion:1,scenes:{s:{mode:'mechanism',mechanism:'rig'}},mechanisms:{rig:{craft:{model:'rig.parts.ts'}}}};
    const timeline={scenes:[{id:'s',durationInFrames:101}]};
    const result=await inspectCraftTrajectory(root,slug,reg,timeline);
    assert.deepEqual(result.issues,[]);
    assert.equal(result.reports[0].checkedFrames,101);
    const literal={...reg,scenes:{s:{mode:'literal',mechanism:'rig'}}};
    assert.equal((await inspectCraftTrajectory(root,slug,literal,timeline)).reports.length,1);
    const orphan={...reg,scenes:{s:{mode:'literal',craft:{model:'rig.parts.ts'}}}};
    assert.match((await inspectCraftTrajectory(root,slug,orphan,timeline)).issues.join('\n'),/requires its topic-owned craft model/);
    const missing=structuredClone(reg);delete (missing.mechanisms.rig as Partial<typeof missing.mechanisms.rig>).craft;
    assert.match((await inspectCraftTrajectory(root,slug,missing,timeline)).issues.join('\n'),/requires its topic-owned craft model/);
    const badMotion={...plan,motion:[{...translations[0],members:['ghost']}]};
    fs.writeFileSync(path.join(content,'mechanisms','rig.craft.json'),JSON.stringify(badMotion));
    assert.match((await inspectCraftTrajectory(root,slug,reg,timeline)).issues.join('\n'),/bad craft mount/);
    assert.deepEqual(await inspectCraftTrajectory(root,slug,reg,{scenes:[]}),{issues:[],reports:[]});
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});

import {rotationDescriptor,rotation,buildRotation} from './fixtures/contact-trajectory.parts';
test('rotating sleeve has real coaxial bearing plus a material off-axis witness; stationary hinge cannot prove motion',()=>{
  const ok=verifyBlueprintContactTrajectory(rotationDescriptor,101,p=>buildRotation(p),[...translations,rotation]);
  assert.equal(ok.status,'pass',ok.issues.join('\n'));
  const staticWitness={...rotationDescriptor,pointsAt:(p:number,id:string)=>rotationDescriptor.pointsAt!(id==='handle-seat'?0:p,id)};
  const still=verifyBlueprintContactTrajectory(staticWitness,101,p=>buildRotation(p,0),[...translations,rotation]);
  assert.match(still.issues.join('\n'),/full declared visible angular travel not reached/);
  const early=verifyBlueprintContactTrajectory(rotationDescriptor,101,p=>buildRotation(p,Math.abs(p-.17)<1e-8?p+.3:p),[...translations,rotation]);
  assert.match(early.issues.join('\n'),/frame 17/);
  const symmetric=verifyBlueprintContactTrajectory(rotationDescriptor,5,buildRotation,[...translations,{...rotation,witness:'bearing'}]);
  assert.match(symmetric.issues.join('\n'),/off-axis material witness/);
});

import {dispatchPoint,dispatchProgress,dispatchState,DISPATCH_SECONDS,stateSweep as dispatchSweep} from '../src/samples/craft/Dispatch.parts';
import dispatchPlan from '../src/samples/craft/dispatch.craft.json';

test('authored dispatch mechanism: support chain and both carriages checked with actual per-frame motion clock',()=>{
  const parts:BlueprintSheet['parts']=[{id:'base',mount:'ground',purpose:'foundation',dimensions:[124,68,5]}];
  const contacts:BlueprintSheet['contacts']=[];
  const homePoints=new Map<string,{part:string;point:Point3}>();
  const seat=(id:string,mount:string,dimensions:Point3,point:Point3,mode:'seat'|'slide'='seat')=>{
    parts.push({id,mount,purpose:'actual assembly support',dimensions});
    contacts.push({id:id+'-seat',fromPart:id,toPart:mount,fromPoint:point,toPoint:point,mode,tolerance:.1});
    homePoints.set(id+'-seat',{part:id,point});
  };
  for(const [lane,y] of [['a',16],['b',45]] as const){
    seat('bed-'+lane,'base',[114,24,2.4],[62,y+2,5]);
    seat('rail-'+lane,'bed-'+lane,[96,7.8,2.8],[50,y+4,7.4]);
    seat('shoe-'+lane,'rail-'+lane,[19.9,10.3,3.8],[24.25,y+4,10.2],'slide');
    seat('tile-'+lane,'shoe-'+lane,[11.5,8,2.8],[23.15,y+3.8,14]);
    seat('clamp-'+lane,'shoe-'+lane,[3.7,6.6,1.6],[31.25,y+3.3,14]);
    seat('shoe-pin-'+lane,'shoe-'+lane,[2,2,.88],[16,y+3.4,14]);
  }
  const realSheet:BlueprintSheet={objectId:'dispatch-trajectory-proof',kind:'mechanism',units:'kit',
    bounds:{width:250,depth:136,height:30},sources:[{id:'model',view:'section',ref:'src/samples/craft/Dispatch.parts.ts'}],parts,contacts};
  const frameCount=DISPATCH_SECONDS*60;
  const phaseOf=(p:number)=>dispatchProgress(p*(frameCount-1)/60);
  const proof=verifyBlueprintContactTrajectory({sheet:realSheet,
    bindings:parts.map(p=>({partId:p.id,solidName:'dispatch.'+p.id})),
    pointsAt:(p,id)=>{const h=homePoints.get(id)!;
      const translated=dispatchPoint(h.part,[...h.point],dispatchState(phaseOf(p)));
      return {fromPoint:translated,toPoint:translated};}},frameCount,p=>dispatchSweep.dispatch(phaseOf(p)),
    dispatchPlan.motion.map(m=>({...m,kind:'translate' as const,vector:m.vector as unknown as Point3})));
  assert.equal(proof.status,'pass',proof.issues.join('\n'));assert.equal(proof.checkedFrames,720);
  assert.equal(proof.contactIds.length,12);
});

import {screwRig} from './fixtures/contact-trajectory.parts';
import {craftProblems} from './lib/mechanism-craft.mjs';

test('real shaft, bore and visible material witness obey signed screw lead over two complete turns',()=>{
  for(const [lead,angle] of [[1.25,720],[-.75,720],[.75,-720]]){
    const {descriptor,screw,build}=screwRig(lead,angle);
    const r=verifyBlueprintContactTrajectory(descriptor,101,build,[screw]);
    assert.equal(r.status,'pass',r.issues.join('\n'));assert.equal(r.checkedFrames,101);
    assert.deepEqual(r.contactIds,['shaft-seat','nut-pin','marker-seat']);
  }
  const {descriptor,screw,build}=screwRig(1.25);
  for(const lead of [-1.25,2.5]){
    const r=verifyBlueprintContactTrajectory(descriptor,101,build,[{...screw,lead}]);
    assert.equal(r.status,'fail');assert.match(r.issues.join('\n'),/screw fails declared lead/);
  }
  for(const lead of [NaN,Infinity,0]){
    assert.equal(verifyBlueprintContactTrajectory(descriptor,101,build,[{...screw,lead}]).status,'fail');
  }
  const malformed=verifyBlueprintContactTrajectory(descriptor,4,build,[{...screw,angleDeg:720}]);
  assert.match(malformed.issues.join('\n'),/missing exact trajectory binding/);
  const deformation=verifyBlueprintContactTrajectory(descriptor,101,p=>build(p,true),[screw]);
  assert.match(deformation.issues.join('\n'),/frame 17.*nut fails rigid angular geometry/);
  const clearance=verifyBlueprintContactTrajectory(descriptor,101,p=>build(p,false,true),[screw]);
  assert.match(clearance.issues.join('\n'),/frame 17.*radial interference/);
});
test('geometry and multi-joint inventory are fail-closed when motion is omitted, duplicated, grounded or assigned to moving guides',()=>{
  assert.match(verifyBlueprintContactTrajectory(descriptor,5,buildTrajectory,[]).issues.join('\n'),/unassigned part or stationary guide changed geometry/);
  assert.match(verifyBlueprintContactTrajectory(descriptor,5,buildTrajectory,[...translations,{...translations[0],id:'duplicate'}]).issues.join('\n'),/reused or grounded moving part/);
  assert.match(verifyBlueprintContactTrajectory(descriptor,5,buildTrajectory,[...translations,{...translations[0],members:['bearing'],guide:'shaft'}]).issues.join('\n'),/duplicate motion group ID/);
  assert.match(verifyBlueprintContactTrajectory(descriptor,5,buildTrajectory,[...translations,{id:'ground',kind:'translate',members:['base'],guide:'shaft',vector:[1,0,0]}]).issues.join('\n'),/grounded moving part/);
  assert.match(verifyBlueprintContactTrajectory(rotationDescriptor,5,buildRotation,[...translations,{...rotation,members:['bearing'],witness:'bearing'}]).issues.join('\n'),/attachment must follow/);
  assert.match(verifyBlueprintContactTrajectory(rotationDescriptor,5,buildRotation,[...translations,rotation,
    {id:'nested',kind:'translate',members:['rail'],guide:'bearing',vector:[1,0,0]}]).issues.join('\n'),/compound-joint verification/);
  // Keep the correct marker and signed-distance contacts, but alter one
  // otherwise hidden moving solid size; centre-only verification passed this.
  const transformed=verifyBlueprintContactTrajectory(descriptor,101,p=>buildTrajectory(p,'reshape'),translations);
  assert.match(transformed.issues.join('\n'),/frame 17.*slider fails rigid translation geometry/);
});
test('craft JSON gate permits screw kinematics only with a real signed lead and declared witness',()=>{
  const rig=screwRig(1.25);
  const plan={limit:'Thread profile is represented only by a cylindrical envelope.',claims:[{part:'nut',claim:'fixture claim',source:'docs/test'}],
    parts:rig.descriptor.sheet.parts.map(part=>({ids:[part.id],mount:part.mount,purpose:part.purpose,
      ...(part.id==='nut'?{claim:'nut'}:{})})),
    motion:[{...rig.screw,action:'Rotate and advance',result:'Nut rises'}]};
  assert.deepEqual(craftProblems(plan,plan.claims),[]);
  for(const fault of [{lead:0},{lead:NaN},{angleDeg:0},{witness:'ghost'}]){
    assert.match(craftProblems({...plan,motion:[{...plan.motion[0],...fault}]},plan.claims).join('; '),/screw requires/);
  }
});

test('ordered production craft trajectory uses screw lead from the registered craft JSON and rejects a wrong lead',async()=>{
  const rig=screwRig(1.25),root=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-screw-'));
  try{
    const slug='screw',topic=path.join(root,'src','projects',slug),content=path.join(root,'projects',slug,'content');
    fs.mkdirSync(topic,{recursive:true});fs.mkdirSync(path.join(content,'mechanisms'),{recursive:true});
    const fixture=path.resolve('scripts/fixtures/contact-trajectory.parts.ts');
    fs.writeFileSync(path.join(topic,'rig.parts.ts'),
      'export {screwStateSweep as stateSweep,screwContactTrajectory as contactTrajectory,SCREW_MECHANISM as MECHANISM} from '+JSON.stringify(fixture)+';');
    const plan={parts:rig.descriptor.sheet.parts.map(p=>({ids:[p.id],mount:p.mount})),motion:[rig.screw]};
    const file=path.join(content,'mechanisms','rig.craft.json');fs.writeFileSync(file,JSON.stringify(plan));
    const reg={productionFlowVersion:1,scenes:{s:{mode:'mechanism',mechanism:'rig'}},mechanisms:{rig:{craft:{model:'rig.parts.ts'}}}};
    const timeline={scenes:[{id:'s',durationInFrames:101}]};
    const ok=await inspectCraftTrajectory(root,slug,reg,timeline);
    assert.deepEqual(ok.issues,[]);assert.equal(ok.reports[0].checkedFrames,101);
    fs.writeFileSync(file,JSON.stringify({...plan,motion:[{...rig.screw,lead:-rig.screw.lead}]}));
    const bad=await inspectCraftTrajectory(root,slug,reg,timeline);
    assert.match(bad.issues.join('\n'),/screw fails declared lead/);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});

import {contactTrajectory as attentionProof, stateSweep as attentionSweep, motion as attentionMotion} from './fixtures/attention-slide.parts';

test('documented AI adapter follows both carriage and emitter across the powered stroke',()=>{
  const report=verifyBlueprintContactTrajectory(attentionProof.slide,196,attentionSweep.slide,attentionMotion);
  assert.deepEqual(report.issues,[]);
  assert.equal(report.status,'pass');
  assert.equal(report.checkedFrames,196);
});
