import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {compileAnatomyAutoDraft,visibleKey,draftPosition,orderedDraftParts} from '../src/lib/anatomy-auto-draft.ts';
import {createAuthorRequest,createDraftFromScope,draftFromHostResponse} from './lib/anatomy-auto-author.mjs';
import {proposeTopicScope,approveTopicScope,makeScopeReceipt} from './lib/topic-intake.mjs';
import {autoDraftExample} from '../src/samples/anatomyAutoDraftExample.ts';

const compile=(edit=()=>{})=>{const d=structuredClone(autoDraftExample);edit(d);return compileAnatomyAutoDraft(d);};
const model=compile();
assert.equal(model.score.totalFrames,456);
assert.deepEqual(model.brief.map(s=>[s.part,s.from,s.through]),[['lid',0,227],['slug',228,455]]);
assert.equal(model.score.sample(1).phase,'before');
const lid=autoDraftExample.parts[2],a=draftPosition(lid,model.score.sample(0).state);
const b=draftPosition(lid,model.score.sample(220).state);
assert.notDeepEqual(a,b);
assert.equal(model.score.sample(220).phase,'result');
assert.equal(model.score.sample(430).state[visibleKey('slug')],1);
for(let f=0;f<model.score.totalFrames;f++){
 const order=orderedDraftParts(autoDraftExample.parts,model.score.sample(f).state).map(x=>x.part.id);
 assert.ok(order.indexOf('base')<order.indexOf('track')&&order.indexOf('track')<order.indexOf('slug'));
}
assert.throws(()=>compile(d=>{d.steps[1].changes[0].to=[60,0,14];}),/moves a supported part off/);
assert.throws(()=>compile(d=>{d.steps[1].answerTo='unrelated';}),/previous step/);
assert.throws(()=>compile(d=>{d.steps[1].handoff='';}),/handoff/);
assert.throws(()=>compile(d=>{d.steps[0].changes=[{part:'lid',kind:'mark'}];}),/not count/);
assert.throws(()=>compile(d=>{d.steps[0].changes[0].to=[-6,0,28];}),/move.*visibly/);
assert.throws(()=>compile(d=>{d.steps[0].sources=['unverified'];}),/checked source IDs/);
assert.throws(()=>compile(d=>{d.limitSeconds=5;}),/duration limit/);
assert.throws(()=>compile(d=>{d.parts[0].shape='plate';}),/intrinsically flat/);
assert.throws(()=>compile(d=>{d.steps[1].result=d.steps[1].action.toUpperCase();}),/separate question/);
// The same compiler stages a visual analogy (no reused physical mechanism required).
const abstract=compile(d=>{
 d.title='Два воспоминания о прогулке';
 d.parts[0].purpose='Стол для сравнения двух воспоминаний';
 d.parts[2].purpose='Слои обычной прогулки';
 d.steps[0].changes=[{part:'lid',kind:'cutaway'}];
 d.steps[1].result='Карточка нового события оказывается рядом со старой';
});
assert.equal(abstract.score.sample(210).state[visibleKey('lid')],0);
const now=JSON.parse(fs.readFileSync('docs/short-platform-profiles.json','utf8')).checkedOn;
const analysis={audience:'Начинающий зритель',question:'Что под крышкой?',answer:'Деталь на площадке видна после снятия крышки.',
 units:[{id:'cause',question:'Что под крышкой?',outcome:'Видна движущаяся деталь',sourceRefs:['design-note'],
  narratedSeconds:7,visualSeconds:8,readHoldSeconds:2,dependsOn:[]}]};
const proposal=proposeTopicScope({topic:'Видимая деталь',target:'youtube-shorts',analysis,now});
const approval=approveTopicScope(proposal,{option:'single',witness:proposal.fingerprint,approvedBy:'Wasat',now});
const receipt=makeScopeReceipt(approval,{slug:'visible-draft',index:1,now});
const request=createAuthorRequest(receipt,autoDraftExample,{now});
assert.equal(request.scopeFingerprint,receipt.fingerprint);
assert.equal(request.brief.topic,'Видимая деталь');
assert.equal(request.brief.approvedUnits[0].id,'cause');
const host={version:1,scopeFingerprint:request.scopeFingerprint,draft:{...autoDraftExample,maker:'wrong',audience:'wrong',limitSeconds:999}};
const authored=draftFromHostResponse(receipt,autoDraftExample,host,{now});
assert.equal(authored.maker,'anatomy-auto-draft-author');
assert.equal(authored.audience,analysis.audience);
assert.equal(authored.limitSeconds,request.brief.limitSeconds);
assert.equal(compileAnatomyAutoDraft(authored).score.totalFrames,456);
assert.throws(()=>draftFromHostResponse(receipt,autoDraftExample,{...host,scopeFingerprint:'stale'},{now}),/scope fingerprint/);
assert.throws(()=>draftFromHostResponse({...receipt,slug:'changed'},autoDraftExample,host,{now}),/no confirmed/);
assert.throws(()=>draftFromHostResponse(receipt,autoDraftExample,{...host,draft:[]},{now}),/no draft/);
let launched=0;
const made=createDraftFromScope(receipt,autoDraftExample,{now,runner(cmd,args){
 launched++;assert.equal(cmd,'claude');assert.ok(args.includes('anatomy-auto-draft-author'));assert.match(args.at(-1),/Начинающий зритель/);
 return {status:0,stdout:JSON.stringify({result:JSON.stringify(autoDraftExample)})};
}});
assert.equal(launched,1);
assert.equal(made.maker,'anatomy-auto-draft-author');
assert.equal(made.audience,analysis.audience);
assert.equal(compileAnatomyAutoDraft(made).score.totalFrames,456);
assert.throws(()=>createDraftFromScope({...receipt,slug:'changed'},autoDraftExample,{now,runner(){throw Error('unapproved process');}}),/no confirmed/);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'anatomy-auto-draft-'));
try{
 const out=path.join(tmp,'draft');
 const go=()=>spawnSync(process.execPath,['--import','tsx','scripts/author-anatomy-draft.mjs','--demo','--out',out],{encoding:'utf8'});
 const run=go();
 assert.equal(run.status,0,run.stderr);
 const proof=JSON.parse(run.stdout);
 assert.equal(proof.status,'draft-planned');
 assert.equal(proof.releaseApproval,false);
 assert.equal(JSON.parse(fs.readFileSync(path.join(out,'staging-plan.json'))).videoSha256,null);
 assert.notEqual(go().status,0,'new production cannot overwrite a separate draft');
 const scopePath=path.join(tmp,'scope.json'),packet=path.join(tmp,'packet'),responsePath=path.join(tmp,'author-response.json');
 fs.writeFileSync(scopePath,JSON.stringify(receipt));
 fs.writeFileSync(responsePath,JSON.stringify(host));
 // These subprocesses exercise the same CLI routes as Dot/ChatGPT Work; they must not dispatch Claude.
 const cli=(...extra)=>spawnSync(process.execPath,['--import','tsx','scripts/author-anatomy-draft.mjs','--provider','host','--scope',scopePath,...extra],{encoding:'utf8'});
 const prepared=cli('--out',packet);
 if(prepared.status===0){
  assert.equal(JSON.parse(prepared.stdout).status,'host-author-required');
  assert.equal(JSON.parse(fs.readFileSync(path.join(packet,'author-request.json'))).scopeFingerprint,request.scopeFingerprint);
  const accepted=cli('--out',path.join(tmp,'host-draft'),'--host-response',responsePath);
  assert.equal(accepted.status,0,accepted.stderr);
  assert.equal(JSON.parse(accepted.stdout).status,'draft-planned');
 }else{
  // CI may run after the checked platform rules expire; rejection is correct then.
  assert.match(prepared.stderr,/no longer supports|stale|refresh.*profile/i);
 }
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
console.log('Auto Anatomy: procedural parts, exact frame ranges, causal transitions, meaningful action, source/length checks, two topics, draft only.');
