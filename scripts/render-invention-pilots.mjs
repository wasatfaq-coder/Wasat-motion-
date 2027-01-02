#!/usr/bin/env node
/** Reproducible, silent 360×640 SVG/Assembly/Chromium probe for invention tests.
 * No generated media is checked in. All frames come from the same model tested
 * on every integer frame and are decoded with FFmpeg after rendering. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {findBrowser} from './lib/browser.mjs';
import {createBrowserShutdown} from './lib/modeling-browser-close.mjs';
import {pilotPlan} from './fixtures/mechanism-invention-pilot-plans.mjs';
import {explanationChoiceProblems} from './lib/anatomy-explanation-choice.mjs';
import {mechanismInventionProblems} from './lib/mechanism-invention.mjs';
import {buildPilot,pilotProblems,pilotTopics,pilotMarkup,PILOT_FPS,PILOT_FRAMES,pilotDesigns} from './fixtures/mechanism-invention-pilots.ts';

const assert=(ok,m)=>{if(!ok)throw Error(m)};
const sha=b=>createHash('sha256').update(b).digest('hex');
const browser=process.env.WASAT_CHROME??findBrowser();
const output=path.resolve(process.argv[2]??path.join(fs.mkdtempSync(path.join(os.tmpdir(),'wasat-invention-pilots-')),'render'));
assert(browser,'configure verified Chromium with WASAT_CHROME');
assert(!fs.existsSync(output),'output must be a new directory');
fs.mkdirSync(output,{recursive:true});
const keyFrames=[0,60,90,150,240,299];
const sources=['package-lock.json','src/lib/assembly.ts','src/lib/depth.ts','src/lib/room-projection.ts','src/theme/anatomy.ts','src/theme/tokens.ts','scripts/fixtures/mechanism-invention-pilots.ts','scripts/fixtures/mechanism-invention-pilot-plans.mjs','scripts/render-invention-pilots.mjs','src/lib/anatomy-mechanical-nodes.ts','scripts/lib/mechanism-invention.mjs','scripts/lib/anatomy-explanation-choice.mjs'];
const sourceHashes=()=>Object.fromEntries(sources.map(p=>[p,sha(fs.readFileSync(p))]));
const report={sourceHashes:sourceHashes(),videoContainsCopy:false,version:1,releaseApproval:false,referenceReview:'not-independently-approved',exactPhoneDimensions:[360,640],fps:PILOT_FPS,frames:PILOT_FRAMES,topics:[]};
const chrome=spawn(browser,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-breakpad','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+path.join(output,'chrome-profile'),'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe']});
let seq=0,buf='',tail=''; const pending=new Map();
const fail=e=>{for(const [id,p] of pending){clearTimeout(p.timer);p.reject(e);pending.delete(id)}};
chrome.stderr.on('data',v=>{tail=(tail+v).slice(-4096)});
chrome.on('error',fail);chrome.on('exit',code=>fail(Error('Chromium exit '+code+' '+tail)));
chrome.stdio[3].on('error',fail);chrome.stdio[4].on('error',fail);
chrome.stdio[4].on('data',v=>{
 buf+=v.toString();let i;
 while((i=buf.indexOf('\0'))!==-1){
  const raw=buf.slice(0,i);buf=buf.slice(i+1);if(!raw)continue;
  const m=JSON.parse(raw),p=pending.get(m.id);if(!p)continue;
  clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);
 }
});
const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
 const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method+' '+tail));},45000);
 pending.set(id,{resolve,reject,timer});chrome.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');
});
const close=createBrowserShutdown(chrome,{requestClose:()=>call('Browser.close')});
const command=(cmd,args)=>{
 const r=spawnSync(cmd,args,{encoding:'utf8',timeout:120000});
 assert(!r.error&&r.status===0,cmd+' failed: '+(r.error?.message??r.stderr));return r.stdout;
};
const raw=(args)=>{
 const r=spawnSync('ffmpeg',args,{encoding:null,maxBuffer:8*1024*1024,timeout:120000});
 assert(!r.error&&r.status===0,'ffmpeg frame decode failed: '+(r.error?.message??r.stderr?.toString()));
 return r.stdout;
};
function decodedFrameError(video,frame,png){
 const A=raw(['-v','error','-i',video,'-vf','select=eq(n\\,'+frame+')','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','-']);
 const B=raw(['-v','error','-i',png,'-pix_fmt','rgb24','-f','rawvideo','-']);
 assert(A.length===360*640*3&&B.length===A.length,'missing or invalid decoded keyframe');
 let difference=0;
 for(let i=0;i<A.length;i++)difference+=Math.abs(A[i]-B[i]);
 return difference/A.length;
}

try{
 const {targetId}=await call('Target.createTarget',{url:'about:blank'}),{sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
 await call('Page.enable',{},sessionId);await call('Runtime.enable',{},sessionId);
 await call('Emulation.setDeviceMetricsOverride',{width:360,height:640,deviceScaleFactor:1,mobile:false},sessionId);
 const evaluate=async expression=>{
  const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
  assert(!r.exceptionDetails,'browser expression failed '+JSON.stringify(r.exceptionDetails));return r.result.value;
 };
 await evaluate(`document.body.style.cssText='margin:0;padding:0;overflow:hidden'; document.head.innerHTML='<style>#root{transform:scale(0.3333333333);transform-origin:top left;width:1080px;height:1920px} body{width:360px;height:640px}</style>'; document.body.innerHTML='<div id="root"></div>'; true`);
 const capture=async (markup,format='png')=>{
  await evaluate(`document.getElementById('root').innerHTML=${JSON.stringify(markup.svg)}; new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))`);
  const result=await call('Page.captureScreenshot',{format,...(format==='jpeg'?{quality:94}:{}),fromSurface:true,clip:{x:0,y:0,width:360,height:640,scale:1}},sessionId);
  const bytes=Buffer.from(result.data,'base64');
  if(format==='png')assert(bytes.readUInt32BE(16)===360&&bytes.readUInt32BE(20)===640,'unexpected exact PNG dimensions');
  return bytes;
 };
 const exactWitnesses=new Map();
 for(const topic of pilotTopics){
   const dir=path.join(output,topic);fs.mkdirSync(dir);
   const plan=pilotPlan(topic),issues=[...explanationChoiceProblems(plan,{version:3}),...mechanismInventionProblems(plan,{scriptScene:{source:['pilot-law']}})];
   assert(!issues.length,topic+' invalid author plan '+issues.join('; '));
   const witnesses=[];
   for(const frame of keyFrames){
     const markup=pilotMarkup(topic,frame,true),p=buildPilot(topic,frame);
     const problems=pilotProblems(p);
     assert(!problems.length,topic+' frame '+frame+': '+problems.join('; '));
     const png=await capture(markup),file='frame-'+String(frame).padStart(3,'0')+'.png';
     fs.writeFileSync(path.join(dir,file),png);
     const noText=pilotMarkup(topic,frame,false),muted=await capture(noText);
     const repeat=await capture(noText);assert(sha(muted)===sha(repeat),topic+' non-deterministic exact mute frame '+frame);
     fs.writeFileSync(path.join(dir,file.replace('.png','-no-text.png')),muted);
     witnesses.push({frame,file,sha256:sha(png),noTextSha256:sha(muted),state:markup.state,partCount:markup.partCount,contacts:p.contacts.length+p.node.contacts.length});
   }
   exactWitnesses.set(topic,witnesses);
 }
 console.log('All 36 exact key images ready: '+output);
 for(const topic of pilotTopics){
   const dir=path.join(output,topic);
   const contactsCount=[],states=[];
   const video=path.join(dir,'silent.mp4');
   const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(PILOT_FPS),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',video],{stdio:['pipe','ignore','pipe']});
   let err='',failed;ff.stderr.on('data',v=>err+=v);ff.on('error',e=>failed=e);ff.stdin.on('error',e=>failed=e);const done=new Promise(r=>ff.once('close',r));
   const witnesses=exactWitnesses.get(topic);
   const renderedCache=new Map();let physicalCaptures=0,cachedIdenticalFrames=0;
   try{
    for(let frame=0;frame<PILOT_FRAMES;frame++){
      const p=buildPilot(topic,frame),issues=pilotProblems(p);
      assert(!issues.length,topic+' frame '+frame+': '+issues.join('; '));
      assert(p.a.parts>=30,topic+' incomplete mechanism part inventory');
      assert(!p.a.lint().length,topic+' geometry lint failure');
      contactsCount.push(p.contacts.length+p.node.contacts.length);states.push(p.node.state);
      const markup=pilotMarkup(topic,frame,false);
      const key=sha(markup.svg);let jpeg=renderedCache.get(key);
      if(!jpeg){jpeg=await capture(markup,'jpeg');physicalCaptures++;renderedCache.set(key,jpeg);}else cachedIdenticalFrames++;
      assert(!failed&&ff.exitCode===null,'ffmpeg closed: '+err);
      if(!ff.stdin.write(jpeg))await Promise.race([once(ff.stdin,'drain'),done.then(()=>{throw Error('ffmpeg stopped early: '+err)})]);
      if(frame%60===0)console.log(topic,frame+'/'+PILOT_FRAMES);
    }
    ff.stdin.end();assert(await done===0,'ffmpeg '+err);
   }catch(e){ff.stdin.destroy();ff.kill('SIGTERM');await done;throw e}
   const probe=JSON.parse(command('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_type,width,height,r_frame_rate,nb_read_frames','-of','json',video]));
   const streams=probe.streams;assert(streams.length===1&&streams[0].codec_type==='video'&&streams[0].width===360&&streams[0].height===640&&streams[0].r_frame_rate==='60/1'&&Number(streams[0].nb_read_frames)===PILOT_FRAMES,'incorrect video decode inventory');
   command('ffmpeg',['-v','error','-xerror','-i',video,'-f','null','-']);
   assert(new Set(witnesses.map(w=>w.noTextSha256)).size>=3,'no meaningful rendered state changes');
   for(const witness of witnesses){
    const error=decodedFrameError(video,witness.frame,path.join(dir,witness.file.replace('.png','-no-text.png')));
    assert(error<=5,topic+' decoded MP4 witness mismatch at '+witness.frame+': '+error);witness.decodedMeanRgbError=error;
   }
   fs.writeFileSync(path.join(dir,'states.json'),JSON.stringify(states,null,2));
   report.topics.push({topic,design:pilotDesigns[topic],inventionPlan:pilotPlan(topic),frames:PILOT_FRAMES,physicalCaptures,cachedIdenticalFrames,contactSamples:contactsCount.reduce((a,b)=>a+b,0),minContacts:Math.min(...contactsCount),partCount:witnesses[0].partCount,videoSha256:sha(fs.readFileSync(video)),witnesses,statesSha256:sha(fs.readFileSync(path.join(dir,'states.json'))),independentArtApproval:false});
 }
 assert(JSON.stringify(report.sourceHashes)===JSON.stringify(sourceHashes()),'pilot sources changed during render; rerender exact final revision');
 fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));
 console.log('verified silent invention pilot clips: '+output);
}finally{
 await close();
 fs.rmSync(path.join(output,'chrome-profile'),{recursive:true,force:true,maxRetries:4,retryDelay:100});
}
