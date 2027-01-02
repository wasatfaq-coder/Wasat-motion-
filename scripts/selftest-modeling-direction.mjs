import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BoxGeometry,Mesh,OrthographicCamera,Vector3} from 'three';
import {validateSpec} from '../experiments/modeling-stack/stack.mjs';
import {controlShots,contactEvents,directionState,validateDirection,FPS,FRAME_COUNT} from '../experiments/modeling-stack/control-direction.mjs';
import {fitCamera} from '../experiments/modeling-stack/control-camera.mjs';
import {contactWave,RATE} from '../experiments/modeling-stack/control-audio.mjs';
const spec=validateSpec(JSON.parse(fs.readFileSync(new URL('../experiments/modeling-stack/control-mechanism.json',import.meta.url))));
const physics={status:'passed',fps:120,moving:'slider',stop:'stop',attached:spec.interaction.attached.map(a=>a.id),firstContactStep:272,
 expectedTravelMm:63,finalTravelMm:63,trace:Array.from({length:283},(_,i)=>[i+1,Math.min(63,(i+1)*63/272),i+1>=272])};
test('authored mechanism is detailed without pretending to be a sourced real product',()=>{
 assert.equal(spec.design.mode,'invented');assert.equal(spec.parts.length,55);
 assert.ok(spec.parts.every(p=>p.purpose));
 for(const edit of [s=>delete s.parts[0].purpose,s=>s.design.mode='literal',s=>s.parts[0].holes[0].radius=35,
  s=>s.parts[0].holes[1].center=s.parts[0].holes[0].center,s=>s.interaction.attached[0].parent='stop',s=>s.interaction.attached[1].id='slider-cap']){
  const bad=structuredClone(spec);edit(bad);assert.throws(()=>validateSpec(bad));
 }
});
test('all 1800 frame states share one stable scene, attached parts and causal contact timeline',()=>{
 validateDirection(spec,physics);
 const events=contactEvents(spec,physics);assert.deepEqual(events.map(e=>e.frame),[916,1516]);
 for(let frame=0;frame<FRAME_COUNT;frame++){
  const state=directionState(frame,spec,physics);
  assert.equal(Object.keys(state.offsets).length,55);
  if(state.mode==='drive'||state.mode==='result'||state.mode==='reset'){
   const root=state.offsets.slider;
   for(const id of physics.attached)assert.deepEqual(state.offsets[id],root);
  }
  assert.deepEqual(state,directionState(frame,spec,physics));
 }
 for(const event of events){assert.equal(directionState(event.frame-1,spec,physics).contact,false);assert.equal(directionState(event.frame,spec,physics).contact,true);}
 assert.equal(directionState(779,spec,physics).travelMm,0);
 assert.deepEqual(directionState(779,spec,physics).offsets,directionState(780,spec,physics).offsets);
 assert.deepEqual(directionState(1379,spec,physics).offsets,directionState(1380,spec,physics).offsets);
 assert.equal(directionState(959,spec,physics).travelMm,directionState(1559,spec,physics).travelMm);
 for(const edit of [s=>s[1].start++,s=>s[2].focus=['fake'],s=>s[4].focus=['handle'],s=>s[7].run=1,s=>s[0].witness='',s=>s[1].mode='closed']){
  const bad=structuredClone(controlShots);edit(bad);assert.throws(()=>validateDirection(spec,physics,bad));
 }
});
test('orthographic camera frames named world geometry rather than zooming blind',()=>{
 const a=new Mesh(new BoxGeometry(4,1,1)),b=new Mesh(new BoxGeometry(1,2,1));b.position.set(5,1,3);
 const camera=new OrthographicCamera(-1,1,1,-1,.001,100);
 fitCamera(camera,[a,b],[1,2,3],360/640,1.2,.65);
 for(const obj of [a,b])for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
  const p=new Vector3(x*obj.geometry.parameters.width,y*obj.geometry.parameters.height,z*obj.geometry.parameters.depth).applyMatrix4(obj.matrixWorld).project(camera);
  assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<.7);
 }
 assert.throws(()=>fitCamera(camera,[],[1,2,3],.5));
});
test('diagnostic contact cues begin only at the named physical event and stay silent elsewhere',()=>{
 const audio=contactWave(contactEvents(spec,physics));
 assert.equal(audio.samples.length,30*RATE);assert.equal(audio.wav.toString('ascii',0,4),'RIFF');
 for(const e of audio.events){
  assert.equal(e.sample,e.frame*RATE/FPS);
  assert.equal(audio.samples[e.sample-1],0);
  assert.ok(audio.samples.slice(e.sample,e.sample+100).some(v=>v!==0));
 }
 assert.equal(audio.samples[0],0);
 assert.equal(audio.samples[15*RATE],0);
 assert.equal(audio.samples.at(-1),0);
});

test('topic that selects CAD cannot omit or substitute exact proof at the timed stage',async()=>{
 const {modelingEvidenceProblems}=await import('./lib/modeling-evidence.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {createHash}=await import('node:crypto');
 const root=mkdtempSync(join(tmpdir(),'wasat-modeling-evidence-')),slug='topic',scene='scene-01';
 try{
  const node={mode:'engineering-reference',artifact:'hero',purpose:'Measure the selected physical part.',expectedParts:['slider']};
  const register={productionFlowVersion:1,modelingStack:{required:true,scenes:{[scene]:node}}};
  const manifest={scenes:[{id:scene}]},timeline={scenes:[{id:scene}]};
  assert.deepEqual(await modelingEvidenceProblems({register,manifest,slug,root}),[]);
  assert.match((await modelingEvidenceProblems({register,timeline,slug,root})).join(),/hash/);
  const dir=join(root,'out',slug,'modeling','hero');mkdirSync(dir,{recursive:true});
  const receipt=Buffer.from('{}');writeFileSync(join(dir,'receipt.json'),receipt);writeFileSync(join(dir,'spec.json'),JSON.stringify(spec));
  node.receiptSha256=createHash('sha256').update(receipt).digest('hex');
  const verifyModel=async()=>({status:'verified',parts:['slider'],releaseApproval:false});
  assert.deepEqual(await modelingEvidenceProblems({register,timeline,slug,root,verifyModel}),[]);
  node.expectedParts=['missing'];assert.match((await modelingEvidenceProblems({register,timeline,slug,root,verifyModel})).join(),/every named/);
  node.expectedParts=['slider'];writeFileSync(join(dir,'receipt.json'),'stale');
  assert.match((await modelingEvidenceProblems({register,timeline,slug,root,verifyModel})).join(),/stale/);
  node.mode='three-release';assert.match((await modelingEvidenceProblems({register,timeline,slug,root,verifyModel})).join(),/does not authorize/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('browser shutdown waits for late filesystem writes and shares one closure promise',async()=>{
 const {spawn}=await import('node:child_process');
 const {once}=await import('node:events');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createBrowserShutdown}=await import('./lib/modeling-browser-close.mjs');
 const dir=fs.mkdtempSync(join(tmpdir(),'wasat-browser-close-'));
 const child=spawn(process.execPath,['-e',
  "const fs=require('node:fs'); process.on('SIGTERM',()=>setTimeout(()=>{fs.writeFileSync(process.argv[1]+'/late-file','closed');process.exit(0)},100)); console.log('ready');setInterval(()=>{},1000)",dir],
  {stdio:['ignore','pipe','pipe']});
 const close=createBrowserShutdown(child,{termMs:2000});
 try{
  await once(child.stdout,'data');
  const first=close();assert.equal(first,close());await first;
  assert.equal(child.exitCode,0);
  assert.equal(fs.readFileSync(join(dir,'late-file'),'utf8'),'closed');
  fs.rmSync(dir,{recursive:true,force:true});
  assert.equal(fs.existsSync(dir),false);
 }finally{await close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('browser shutdown permits CDP disconnection but requires actual process closure',async()=>{
 const {spawn}=await import('node:child_process');
 const {once}=await import('node:events');
 const {createBrowserShutdown}=await import('./lib/modeling-browser-close.mjs');
 const child=spawn(process.execPath,['-e',"process.stdin.once('data',()=>setTimeout(()=>process.exit(0),100)); console.log('ready')"],
  {stdio:['pipe','pipe','pipe']});
 const close=createBrowserShutdown(child,{requestClose:()=>{child.stdin.write('Browser.close');return Promise.reject(Error('CDP disconnected'));},graceMs:2000});
 try{await once(child.stdout,'data');await close();assert.equal(child.exitCode,0);assert.equal(child.signalCode,null);}
 finally{await close();}
});
