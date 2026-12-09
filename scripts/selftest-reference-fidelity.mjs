import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkReferenceFidelity,checkReferenceFidelityReview} from './lib/reference-fidelity.mjs';
const src={id:'vendor',kind:'manufacturer-photo',url:'https://manufacturer.example/device-a',variant:'revision A',locator:'Image gallery 2–3'};
const object={id:'device',role:'hero',maker:'Vendor',model:'Device',variant:'revision A',identityNote:'The gallery and packaging both identify revision A.',
 sources:[src],views:[{view:'front',source:'vendor',locator:'Image 2'},{view:'top',source:'vendor',locator:'Image 3'}],
 landmarks:['silhouette','proportions','arrangement','signature-detail'].map((kind,j)=>({id:kind,kind,view:'front',source:'vendor',expectation:['Angled shell end','Width is greater than height','Two vents face right','Single oval button above vent'][j]})),section:{mode:'none'}};
const register={referenceFidelity:{required:true,objects:[object]},scenes:{'scene-01':{realObjects:['device'],realObjectViews:{device:['front']}}}};
const meta=(r)=>{const m=[];checkReferenceFidelity(r,(kind,msg)=>{assert.equal(kind,'error');m.push(msg);});return m.join('\n');};
const SHA='0a'.repeat(32);
const review={status:'pass',sha256:SHA,reviewer:{name:'Review session',kind:'model',independent:true},checks:object.landmarks.map(l=>({object:'device',scene:'scene-01',view:'front',landmark:l.id,source:'vendor',frame:14,evidence:'frame-0014.png and manufacturer photo 2',observation:l.expectation,result:'pass'}))};
const timeline={fps:60,totalFrames:60,scenes:[
 {id:'intro',from:0,durationInFrames:12},
 {id:'scene-01',from:12,durationInFrames:24},
 {id:'outro',from:36,durationInFrames:24},
]};
const exact=(r,v,h=SHA,tl=timeline)=>{const m=[];checkReferenceFidelityReview(r,v,h,(kind,msg)=>{assert.equal(kind,'error');m.push(msg);},tl);return m.join('\n');};
const edit=(fn)=>{const c=structuredClone(register);fn(c,c.referenceFidelity.objects[0]);return c;};
assert.equal(meta({}),'');
assert.equal(meta(register),'');
assert.equal(meta({referenceFidelity:{required:true,objects:[]},scenes:{empty:{realObjects:[]}}}),'');
assert.match(meta(edit((r)=>delete r.scenes['scene-01'].realObjects)),/needs realObjects/);
assert.match(meta(edit((r)=>r.scenes['scene-01'].realObjects.push('wrong'))),/undeclared object/);
assert.match(meta(edit((r)=>r.scenes['scene-01'].realObjectViews.device.push('rear'))),/unsupported view/);
assert.match(meta(edit((r,o)=>o.sources[0].variant='revision B')),/match the declared variant/);
assert.match(meta(edit((r,o)=>o.sources[0].url='file:///temp/reference.png')),/HTTPS URL/);
assert.match(meta(edit((r,o)=>o.views.pop())),/two distinct exterior views/);
assert.match(meta(edit((r,o)=>o.landmarks.pop())),/signature-detail landmark/);
assert.match(meta(edit((r,o)=>o.section.mode='sourced')),/same-variant interior evidence/);
assert.match(meta(edit((r,o)=>{o.section.mode='sourced';o.views.push({view:'section',source:'vendor',locator:'Image 2'});o.landmarks.push({id:'spoof',kind:'interior',view:'section',source:'vendor',expectation:'Interior guessed from outside'}); })),/section evidence/);
assert.match(meta(edit((r,o)=>o.section={mode:'schematic'})),/visible schematic label/);
const schematic=edit((r,o)=>{o.section={mode:'schematic',label:'Схема, не точный разрез',omissions:'Mount and fasteners not shown'};r.scenes['scene-01'].realObjectViews.device.push('section');});
assert.equal(meta(schematic),'');
assert.equal(exact(register,review),'');
assert.match(exact(register,review,'bb'.repeat(32)),/exact render/);
assert.match(exact(register,{...review,checks:[]}),/frame evidence/);
assert.match(exact(register,{...review,reviewer:{...review.reviewer,independent:false}}),/separate reviewer/);
assert.match(exact(schematic,review),/view «section»/);
assert.equal(exact(schematic,{...review,checks:[...review.checks,{object:'device',scene:'scene-01',view:'section',landmark:'schematic-label',labelVisible:true,frame:30,evidence:'frame-0030.png',observation:'Label is on-screen through cutaway',result:'pass'}]}),'');
const checksAt=frame=>({...review,checks:review.checks.map(check=>({...check,frame}))});
for (const frame of [12,35]) assert.equal(exact(register,checksAt(frame)),'');
for (const frame of [0,11,36,59,1_000_000_000]) {
 const result=exact(register,checksAt(frame));
 assert.match(result,/global frame .* outside its timed scene \[12, 36\)/);
 assert.match(result,/has no visual comparison evidence/);
}
assert.match(exact(register,review,SHA,null),/requires a valid timed scene timeline/);
assert.match(exact(register,review,SHA,{...timeline,scenes:[...timeline.scenes,{id:'scene-01',from:60,durationInFrames:1}],totalFrames:61}),/unique scene IDs/);
assert.match(exact(register,review,SHA,{...timeline,scenes:timeline.scenes.map(s=>s.id==='outro'?{...s,from:35}:s)}),/contiguous safe integer frame ranges/);
assert.match(exact(register,review,SHA,{...timeline,totalFrames:65}),/totalFrames disagrees/);
assert.match(exact(register,review,SHA,{...timeline,scenes:timeline.scenes.map(s=>s.id==='scene-01'?{...s,id:'unknown'}:s)}),/does not exist in the actual timed timeline/);
assert.equal(exact({referenceFidelity:{required:false,objects:[object]}},null,SHA,null),'');
assert.equal(exact({referenceFidelity:{required:true,objects:[]}},null,SHA,null),'');

// Exercise the release entry point, not just the library: disk timeline and media SHA are independent of the report.
const tmp=mkdtempSync(join(tmpdir(),'wasat-reference-frames-'));
try {
 const reviewDir=join(tmp,'reviews'), mediaFile=join(tmp,'fixture-output.mp4'), timelineFile=join(tmp,'timeline.json');
 mkdirSync(reviewDir);
 const fixture=Buffer.from('Exact release fixture bytes; test render identity and timeline, not media decoding.');
 writeFileSync(mediaFile,fixture);
 writeFileSync(join(tmp,'visual-register.json'),JSON.stringify(register)); // reference-only; anatomyStyle absent
 writeFileSync(timelineFile,JSON.stringify(timeline));
 const renderSha=createHash('sha256').update(fixture).digest('hex');
 const reportPath=join(reviewDir,'reference-fidelity.json');
 const cli=()=>spawnSync(process.execPath,['scripts/check-reference-release.mjs','--diagnostic','--topic','test-reference-frames',
   '--content',tmp,'--timeline',timelineFile,'--file',mediaFile],{encoding:'utf8'});
 writeFileSync(reportPath,JSON.stringify({...checksAt(35),sha256:renderSha}));
 assert.equal(cli().status,0);
 writeFileSync(reportPath,JSON.stringify({...checksAt(1_000_000_000),sha256:renderSha}));
 const tooLate=cli();
 assert.equal(tooLate.status,1);
 assert.match(tooLate.stderr,/global frame 1000000000 is outside its timed scene/);
 writeFileSync(reportPath,JSON.stringify({...checksAt(35),sha256:renderSha}));
 rmSync(timelineFile);
 const noTimeline=cli();
 assert.equal(noTimeline.status,1);
 assert.match(noTimeline.stderr,/cannot read timed scene timeline/);
 writeFileSync(join(tmp,'visual-register.json'),JSON.stringify({...register,referenceFidelity:{...register.referenceFidelity,required:false}}));
 assert.equal(cli().status,0,'legacy topics without required reviews need no timeline');
} finally {rmSync(tmp,{recursive:true,force:true});}
console.log('reference fidelity: traceability, exact vs schematic sections, render SHA and actual global scene bounds checked');
