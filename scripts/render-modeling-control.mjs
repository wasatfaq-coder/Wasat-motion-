#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build as bundle} from 'esbuild';
import {build,verify} from '../experiments/modeling-stack/stack.mjs';
import {controlShots,validateDirection,contactEvents,FPS,FRAME_COUNT} from '../experiments/modeling-stack/control-direction.mjs';
import {contactWave} from '../experiments/modeling-stack/control-audio.mjs';
import {findBrowser} from './lib/browser.mjs';
import {createBrowserShutdown} from './lib/modeling-browser-close.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),modelDir=path.join(root,'experiments/modeling-stack');
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const required=(ok,msg)=>{if(!ok)throw Error(msg);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const refFiles=['AnatomyUniversal-10.png','AnatomyUniversal-17.png','AnatomyUniversal-20.png'];
const sourcePaths=['package-lock.json','src/theme/tokens.ts','scripts/render-modeling-control.mjs','scripts/lib/modeling-browser-close.mjs',
 'experiments/modeling-stack/control-direction.mjs','experiments/modeling-stack/control-camera.mjs',
 'experiments/modeling-stack/control-render-entry.mjs','experiments/modeling-stack/control-audio.mjs',
 'experiments/modeling-stack/control-mechanism.json','experiments/modeling-stack/control-blueprint.md'];
const sourceHashes=()=>Object.fromEntries(sourcePaths.map(file=>[file,sha(fs.readFileSync(path.join(root,file)))]));
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function verifyControlReport(out,localModel){
 const report=read(path.join(out,'report.json'));
 required(report.version===1&&report.releaseApproval===false&&report.status==='technical-render-verified'&&
  exact(report.sourceHashes,sourceHashes()),'stale or invalid control source receipt');
 required(report.modelReceiptSha===sha(fs.readFileSync(path.join(localModel,'receipt.json'))),'control model receipt mismatch');
 await verify(localModel);
 const spec=read(path.join(localModel,'spec.json')),physics=read(path.join(localModel,'physics.json'));
 required(exact(report.shots,controlShots)&&exact(report.audio,contactWave(contactEvents(spec,physics)).events),'stale shot or audio events');
 for(const f of report.frames){
  required(/^frames\/\d{4}\.png$/.test(f.file)&&!fs.lstatSync(path.join(out,f.file)).isSymbolicLink(),'unsafe control frame evidence');
  const bytes=fs.readFileSync(path.join(out,f.file));inspectPng(bytes);required(sha(bytes)===f.sha256,'control frame bytes differ');
 }
 required(new Set(report.frames.map(f=>f.frame)).size===report.frames.length&&report.frames.length>=30,'missing control evidence');
 for(const e of report.audio)required(report.frames.find(f=>f.frame===e.frame-1)?.contact===false&&report.frames.find(f=>f.frame===e.frame)?.contact===true,'missing exact before/contact frame evidence');
 required(report.referenceReview.status==='awaiting-independent-artistic-review'&&
  exact(report.referenceReview.selected,refFiles.map(name=>({file:'styles/anatomy/refs/'+name,sha256:sha(fs.readFileSync(path.join(root,'styles/anatomy/refs',name)))}))),'reference/source evidence changed');
 if(report.media)required(report.media.file==='control.mp4'&&report.media.sha256===sha(fs.readFileSync(path.join(out,'control.mp4'))),'control MP4 bytes differ');
 return report;
}

const command=(cmd,args)=>{
 const r=spawnSync(cmd,args,{encoding:null,maxBuffer:16*1024*1024,timeout:120000});
 required(!r.error&&r.status===0,cmd+' failed: '+(r.error?.message??r.stderr?.toString()??r.status));
 return r.stdout;
};
async function browserSession(executable,output){
 const proc=spawn(executable,['--headless=new','--allow-file-access-from-files','--no-sandbox','--disable-dev-shm-usage',
  '--disable-breakpad','--disable-background-networking','--single-process','--no-zygote','--use-gl=angle','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--remote-debugging-pipe','--user-data-dir='+path.join(output,'chrome-profile'),'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe']});
 const close=createBrowserShutdown(proc,{requestClose:()=>call('Browser.close')});
 let tail='',buffer='',seq=0;const pending=new Map();
 proc.stderr.on('data',v=>{tail=(tail+String(v)).slice(-4000);});
 const fail=error=>{for(const [id,{reject,timer}] of pending){clearTimeout(timer);reject(error);pending.delete(id);}};
 proc.on('error',fail);proc.on('exit',code=>fail(Error('Chromium exited '+code+': '+tail)));
 proc.stdio[3].on('error',fail);proc.stdio[4].on('error',fail);
 proc.stdio[4].on('data',v=>{
  buffer+=v.toString();let split;
  while((split=buffer.indexOf('\0'))>=0){
   const raw=buffer.slice(0,split);buffer=buffer.slice(split+1);if(!raw)continue;
   let msg;try{msg=JSON.parse(raw);}catch{continue;}
   if(msg.id&&pending.has(msg.id)){const {resolve,reject,timer}=pending.get(msg.id);pending.delete(msg.id);clearTimeout(timer);msg.error?reject(Error(JSON.stringify(msg.error))):resolve(msg.result);}
  }
 });
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('Chrome timeout: '+method+' '+tail));},45000);
  pending.set(id,{resolve,reject,timer});proc.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');
 });
 try{
  const {targetId}=await call('Target.createTarget',{url:'about:blank'}),{sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  await call('Page.enable',{},sessionId);await call('Runtime.enable',{},sessionId);
  await call('Page.navigate',{url:pathToFileURL(path.join(output,'index.html')).href},sessionId);
  const evaluate=async expression=>{
   const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
   if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
   return r.result.value;
  };
  let ready=false;
  for(let i=0;i<100;i++){await sleep(100);if(await evaluate('globalThis.renderControlReady===true')){ready=true;break;}}
  required(ready,'browser did not load exact Three.js model: '+tail);
  return {capture:async(frame,format='image/png')=>{
    const result=await evaluate('globalThis.renderControlFrame('+frame+','+JSON.stringify(format)+')');
    const {data,...meta}=result;
    required(meta.frame===frame&&typeof data==='string'&&data.startsWith('data:'+format+';base64,'),'wrong browser frame');
    const image=Buffer.from(data.split(',')[1],'base64');
    return {image,meta};
   },close};
 }catch(error){await close();throw error;}
}
function inspectPng(image){
 required(image.length>1000&&image.toString('hex',0,8)==='89504e470d0a1a0a'&&image.readUInt32BE(16)===360&&image.readUInt32BE(20)===640,'bad rendered PNG dimensions');
}
function pixelMotion(a,b){
 // Decode actual PNG into RGB bytes. Never certify pixels from only a declared frame number.
 const A=command('ffmpeg',['-v','error','-xerror','-i',a,'-f','rawvideo','-pix_fmt','rgb24','-']);
 const B=command('ffmpeg',['-v','error','-xerror','-i',b,'-f','rawvideo','-pix_fmt','rgb24','-']);
 let changed=0,forbidden=0;const w=360,y0=116,y1=519;
 for(let y=y0;y<y1;y++)for(let x=0;x<w;x++){
  const k=(y*w+x)*3,r=B[k],g=B[k+1],bl=B[k+2];
  if(Math.max(Math.abs(A[k]-r),Math.abs(A[k+1]-g),Math.abs(A[k+2]-bl))>12)changed++;
  const spread=Math.max(r,g,bl)-Math.min(r,g,bl);
  if(spread>85&&(g>r+20||bl>r+20))forbidden++;
 }
 return {changedPixels:changed,foreignHueFraction:forbidden/(w*(y1-y0))};
}
async function encodeFull(browser,output,audio){
 const audioFile=path.join(output,'contact.wav'),video=path.join(output,'control.mp4');
 fs.writeFileSync(audioFile,audio.wav,{flag:'wx'});
 const proc=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(FPS),'-i','pipe:0','-i',audioFile,
  '-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-movflags','+faststart',video],{stdio:['pipe','ignore','pipe']});
 let stderr='',failed=null;proc.stderr.on('data',v=>stderr+=v);proc.on('error',e=>failed=e);proc.stdin.on('error',e=>failed=e);
 const done=new Promise(resolve=>proc.once('close',resolve));
 try{
  for(let frame=0;frame<FRAME_COUNT;frame++){
   if(failed||proc.exitCode!==null)throw Error('FFmpeg failed: '+(failed?.message??stderr));
   const {image}=await browser.capture(frame,'image/jpeg');
   if(!proc.stdin.write(image))await Promise.race([once(proc.stdin,'drain'),done.then(()=>{throw Error('FFmpeg closed early: '+stderr);})]);
   if(frame%120===0)console.log('render frame '+frame+'/'+FRAME_COUNT);
  }
  proc.stdin.end();required(await done===0,'FFmpeg failed: '+stderr);
 }catch(error){proc.stdin.destroy();proc.kill('SIGTERM');await done;throw error;}
 const decoded=JSON.parse(command('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_type,width,height,r_frame_rate,nb_read_frames,duration','-of','json',video]).toString());
 const v=decoded.streams.find(s=>s.codec_type==='video'),a=decoded.streams.find(s=>s.codec_type==='audio');
 required(v.width===360&&v.height===640&&v.r_frame_rate==='60/1'&&+v.nb_read_frames===FRAME_COUNT&&Math.abs(+v.duration-30)<.05&&a&&Math.abs(+a.duration-30)<.05,'control media length/frame/audio mismatch');
 const raw=command('ffmpeg',['-v','error','-i',video,'-map','0:a:0','-f','s16le','-ac','1','-ar','48000','-']);
 const audioPeaks=audio.events.map(event=>{
  const start=event.sample,end=Math.min(raw.length/2-1,start+2400);let peak=0,at=start;
  for(let i=Math.max(0,start-960);i<=end;i++){let x=Math.abs(raw.readInt16LE(i*2));if(x>peak){peak=x;at=i;}}
  required(peak>500&&Math.abs(at-start)<1440,'rendered sound misses visual contact');
  return {run:event.run,contactFrame:event.frame,peakOffsetMs:(at-start)/48,peak};
 });
 return {file:'control.mp4',sha256:sha(fs.readFileSync(video)),frames:FRAME_COUNT,fps:FPS,width:360,height:640,duration:30,audio:'diagnostic contact cues only; no voiceover',audioPeaks};
}
export async function renderControl(output,{full=false,browserPath,modelPath}={}){
 const sourceSnapshot=sourceHashes();
 const out=path.resolve(output),parent=fs.realpathSync(path.dirname(out)),relative=path.relative(root,path.join(parent,path.basename(out)));
 required(relative.startsWith('..'+path.sep)||relative==='..'||relative.startsWith('out'+path.sep),'control output inside repository must be in out/');
 fs.mkdirSync(out);const localModel=modelPath?path.resolve(modelPath):path.join(out,'model');
 if(modelPath)await verify(localModel);else await build(path.join(modelDir,'control-mechanism.json'),localModel);
 const spec=read(path.join(localModel,'spec.json')),physics=read(path.join(localModel,'physics.json'));
 validateDirection(spec,physics);
 const events=contactEvents(spec,physics),audio=contactWave(events);
 await bundle({entryPoints:[path.join(modelDir,'control-render-entry.mjs')],bundle:true,format:'esm',outfile:path.join(out,'scene.js'),define:{
  __CONTROL_SPEC__:JSON.stringify(spec),__CONTROL_PHYSICS__:JSON.stringify(physics),__CONTROL_GLB__:JSON.stringify(fs.readFileSync(path.join(localModel,'model.glb')).toString('base64'))}});
 fs.writeFileSync(path.join(out,'index.html'),'<!doctype html><meta charset="UTF-8"><canvas width="360" height="640"></canvas><script type="module" src="scene.js"></script>');
 const executable=browserPath??findBrowser();required(executable,'no Chromium; specify --browser');
 let browser;
 try{
  browser=await browserSession(executable,out);
  const points=[...new Set([...controlShots.flatMap(s=>[s.start,Math.floor((s.start+s.end)/2),s.end-1]),...events.flatMap(e=>[e.frame-1,e.frame,e.frame+12])])].sort((a,b)=>a-b);
  const frameDir=path.join(out,'frames');fs.mkdirSync(frameDir);const frames=[];
  for(const at of points){
   const {image,meta}=await browser.capture(at);inspectPng(image);const name=String(at).padStart(4,'0')+'.png';fs.writeFileSync(path.join(frameDir,name),image);frames.push({...meta,file:'frames/'+name,sha256:sha(image)});
  }
  for(const at of [0,500,events[0].frame,events[1].frame,1799].reverse()){
   const repeat=await browser.capture(at),prior=frames.find(f=>f.frame===at);
   if(!prior){const again=await browser.capture(at);required(sha(repeat.image)===sha(again.image),'frame replay mismatch');}
   else required(sha(repeat.image)===prior.sha256,'frame replay mismatch at '+at);
  }
  for(const event of events){
   required(frames.find(f=>f.frame===event.frame-1)?.contact===false&&frames.find(f=>f.frame===event.frame)?.contact===true,'visible contact evidence does not match exact event');
  }
  const samplePairs=[[0,300],[780,870],[1380,1470],[1560,1799]];
  const metrics=samplePairs.map(([a,b])=>({start:a,end:b,...pixelMotion(path.join(frameDir,String(a).padStart(4,'0')+'.png'),path.join(frameDir,String(b).padStart(4,'0')+'.png'))}));
  required(metrics.every(m=>m.changedPixels>200&&m.foreignHueFraction<.005),'motion or palette failed in sampled actual pixels');
  const report={version:1,sourceHashes:sourceSnapshot,status:'technical-render-verified',releaseApproval:false,focus:'independent-review-required',audio:audio.events,
   modelReceiptSha:sha(fs.readFileSync(path.join(localModel,'receipt.json'))),shots:controlShots,frames,metrics,
   referenceReview:{selected:refFiles.map(name=>({file:'styles/anatomy/refs/'+name,sha256:sha(fs.readFileSync(path.join(root,'styles/anatomy/refs',name)))})),
    criteria:['recognizable geometry','purpose-driven detail','visible cause-action-result','quiet palette/contours','phone readability','cinematic continuity'],
    status:'awaiting-independent-artistic-review'},media:full?await encodeFull(browser,out,audio):null};
  await browser.close();
  required(exact(sourceSnapshot,sourceHashes()),'control source changed during render');
  write(path.join(out,'report.json'),report);
  await verifyControlReport(out,localModel);
  console.log('Spatial control: '+frames.length+' actual 360x640 PNGs, repeated frames identical, contact events tied to sound, camera focus no crop, no artistic release approval.');
  return report;
 }finally{await browser?.close();fs.rmSync(path.join(out,'chrome-profile'),{recursive:true,force:true,maxRetries:10,retryDelay:100});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let temp;
 try{
  const args=process.argv.slice(2);const full=args.includes('--full'),take=name=>{const i=args.indexOf(name);return i<0?undefined:args[i+1];};
  const output=take('--out')??path.join(temp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-control-')),'output');
  if(full&&!take('--out'))throw Error('--full requires an explicit output directory');
  await renderControl(output,{full,browserPath:take('--browser'),modelPath:take('--model')});
 }catch(error){console.error(error.stack);process.exitCode=1;}
 finally{if(temp)fs.rmSync(temp,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
}
