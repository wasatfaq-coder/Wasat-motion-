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
