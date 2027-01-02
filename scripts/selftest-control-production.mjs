#!/usr/bin/env node
// Synthetic diagnostic signal, not generated speech and not an independent review.
// Everything (including any final-named adversarial copy) lives in an isolated temp
// directory and is removed. No active topic, paid request or release receipt.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {tsImport} from 'tsx/esm/api';
import {hashFileSha256,hashDecodedAudioSha256,isSha256} from './lib/audio-provenance.mjs';
import {peakFrame} from './lib/event-timing.mjs';
import {findBrowser} from './lib/browser.mjs';
import {inspectExportMotion} from './lib/export-motion.mjs';

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-control-production-'));
const live=process.argv.includes('--live');
const topic='control-probe-fixture',id='scene-01',fps=60,sr=48000;
const words=[
  {text:'Крышка',startMs:200,endMs:400},
  {text:'открывается',startMs:650,endMs:1000},
  {text:'зубья',startMs:1350,endMs:1550},
  {text:'видны',startMs:1750,endMs:2000},
];
const publicDir=path.join(root,'public');
const content=path.join(root,'projects',topic,'content');
const transcriptFile=path.join(content,'transcripts',id+'.json');
const timelineFile=path.join(root,'timeline.json');
const voiceFile=path.join(publicDir,topic,'audio','vo',id+'.mp3');
const sfxRel='audio/sfx/switch.wav',sfxFile=path.join(publicDir,sfxRel);
const evidenceFile=path.join(root,'fixture-provenance.json');
const json=(file,v)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(v,null,2));};
const ff=(args)=>execFileSync('ffmpeg',['-hide_banner','-v','error','-nostdin','-threads','2',...args],{maxBuffer:24*1024*1024});
const run=(file,args)=>spawnSync(process.execPath,[path.join(repo,'scripts',file),...args],{cwd:root,encoding:'utf8'});
const succeed=(r)=>{assert.equal(r.status,0,r.stderr+'\n'+r.stdout);return r;};
const reject=(r,re)=>{assert.notEqual(r.status,0,r.stdout);assert.match(r.stderr+'\n'+r.stdout,re);};

function testSignal(file, hz=1100) {
  // Audio markers have deliberately known boundaries; the transcript is a
  // constructed lexical timing fixture, never represented as Whisper evidence.
  const dur=2.45,n=Math.round(sr*dur),pcm=Buffer.alloc(n*2);
  for(const w of words) {
    const a=w.startMs*sr/1000,b=w.endMs*sr/1000;
    for(let i=a;i<b;i++){
      const envelope=Math.min(1,(i-a)/240,(b-i)/240);
      pcm.writeInt16LE(Math.round(1800*envelope*Math.sin(2*Math.PI*hz*(i-a)/sr)),i*2);
    }
  }
  fs.mkdirSync(path.dirname(file),{recursive:true});
  execFileSync('ffmpeg',['-v','error','-nostdin','-y','-f','s16le','-ar',String(sr),'-ac','1','-i','pipe:0','-c:a','libmp3lame','-b:a','96k',file],{input:pcm});
}
function decoded(file){
  return ff(['-i',file,'-map','0:a:0','-ac','1','-ar',String(sr),'-f','s16le','pipe:1']);
}
function rms(pcm, atMs, spanMs=30) {
  const start=Math.max(0,Math.round((atMs-spanMs/2)*sr/1000));
  const end=Math.min(pcm.length/2,Math.round((atMs+spanMs/2)*sr/1000));
  assert.ok(end>start,'missing samples at '+atMs);
  let squares=0;
  for(let i=start;i<end;i++)squares+=pcm.readInt16LE(i*2)**2;
  return Math.sqrt(squares/(end-start));
}
function verifyMarkers(pcm, offsetMs){
  // The actual decoded signal must be present in each test word, and silent
  // in the first pre-word gap. The fixture cannot pass with a truncated file.
  for(const w of words) {
    assert.ok(rms(pcm,offsetMs+(w.startMs+w.endMs)/2)>300,'missing decoded marker '+w.text);
  }
  assert.ok(rms(pcm,offsetMs+70)<60,'audio starts before the first marker');
}
function measuredPeak(pcm,scene){
  const expected=(scene.sfx[0].peakFrame/fps)*1000;
  let peak=0,index=0;
  for(let i=0;i<pcm.length/2;i++){const a=Math.abs(pcm.readInt16LE(i*2));if(a>peak){peak=a;index=i;}}
  assert.ok(peak>2200,'expected a real audible effect in the mux');
  const actual=index/sr*1000;
  assert.ok(Math.abs(actual-expected)<55,'decoded effect transient shifted away from the result cue: '+actual+' vs '+expected);
  return {effectPeakMs:Math.round(actual),expectedPeakMs:Math.round(expected)};
}
function expectHandoffRefusals(file){
  const fakeFinal=path.join(root,'final.mp4');
  fs.copyFileSync(file,fakeFinal);
  json(path.join(root,'master-report.json'),{version:2,disposition:'blocked-fixture',artisticApproval:false});
  reject(run('verify-handoff.mjs',['--file',fakeFinal]),/strict master has not passed/);
  const review=path.join(root,'preview-review.json');
  json(review,{version:1,role:'preview',status:'pending',artifacts:[{sha256:hashFileSha256(file)}]});
  reject(run('verify-handoff.mjs',['--file',file,'--preview-review',review]),/structured passing independent review/);
}
function decodedFrame(file,frame) {
  const w=360,h=640;
  const pixels=ff(['-i',file,'-map','0:v:0','-an','-sn','-vf',`select=eq(n\\,${frame}),scale=${w}:${h}:flags=area,format=rgb24`,'-frames:v','1','-f','rawvideo','-threads','1','pipe:1']);
  assert.equal(pixels.length,w*h*3,'missing decoded frame '+frame);
  return pixels;
}
function captionInk(pixels){
  let count=0;
  // Actual shared caption band (y262..450) scaled to 360x640.
  for(let y=87;y<150;y++)for(let x=21;x<302;x++){
    const i=3*(360*y+x);
    if(Math.max(pixels[i],pixels[i+1],pixels[i+2])<100)count++;
  }
  return count;
}
function captionDifference(a,b){
  let changed=0;
  for(let y=87;y<150;y++)for(let x=21;x<302;x++){
    const i=3*(360*y+x);
    if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>38)changed++;
  }
  return changed;
}

async function offlineMux(timeline,scene){
  // Exercise actual decoded bytes and handoff denial even on a host without
  // Chromium. This deliberately static fixture is NOT a scene renderer.
  const file=path.join(root,'offline-byte-fixture.preview.mp4');
  const duration=(timeline.totalFrames/fps).toFixed(6);
  const offsetMs=Math.round(scene.voiceStartFrame*1000/fps);
  const effectDelay=Math.round(scene.sfx[0].frame*1000/fps);
  ff(['-f','lavfi','-i',`color=c=white:size=90x160:rate=60:duration=${duration}`,
    '-i',voiceFile,'-i',sfxFile,'-filter_complex',
    `[1:a]adelay=${offsetMs}:all=1,apad,atrim=duration=${duration}[v];[2:a]volume=0.26,adelay=${effectDelay}:all=1,apad,atrim=duration=${duration}[s];[v][s]amix=inputs=2:normalize=0[m]`,
    '-map','0:v:0','-map','[m]','-c:v','libx264','-preset','ultrafast','-threads','2','-c:a','aac','-ar',String(sr),'-ac','1',file]);
  const pcm=decoded(file);
  verifyMarkers(pcm,offsetMs);
  expectHandoffRefusals(file);
  const mediaSha256=hashFileSha256(file),decodedAudioSha256=await hashDecodedAudioSha256(file);
  assert.ok(isSha256(mediaSha256)&&isSha256(decodedAudioSha256));
  return {mediaSha256,decodedAudioSha256,...measuredPeak(pcm,scene),handoffDenied:true,
    renderer:'PENDING: synthetic offline mux is not Episode/Chromium; use --live for scene and caption pixels'};
}

async function liveRender(timeline,scene){
  // Browser is mandatory only for this explicit live gate. Missing it is a
  // nonzero failure, never a skipped renderer approval. Check Node's network
  // interface access before bundling, as Chromium/Remotion uses a local server.
  try { os.networkInterfaces(); } catch(error) { throw new Error('Control production browser environment: '+error.message); }
  const browserPath=findBrowser({cwd:repo}) ?? (process.env.PATH??'').split(path.delimiter)
    .flatMap(d=>['chromium','google-chrome'].map(n=>path.join(d,n))).find(f=>{
      try{fs.accessSync(f,fs.constants.X_OK);return true;}catch{return false;}
    });
  assert.ok(browserPath,'Control production live requires Chromium');
  const executable=fs.realpathSync(browserPath);
  const chromeMode=/headless[-_]shell/.test(path.basename(executable))?'headless-shell':'chrome-for-testing';
  fs.cpSync(path.join(repo,'public','fonts'),path.join(publicDir,'fonts'),{recursive:true});
  const {bundle}=await import('@remotion/bundler');
  const {openBrowser,selectComposition,renderMedia}=await import('@remotion/renderer');
  const chromiumOptions={gl:'swangle'};
  const browser=await openBrowser('chrome',{browserExecutable:executable,chromeMode,chromiumOptions,logLevel:'error'});
  const opts={puppeteerInstance:browser,chromiumOptions,chromeMode,logLevel:'error',timeoutInMilliseconds:60000,inputProps:{timeline}};
  const file=path.join(root,'control-production.preview.mp4');
  try{
  const url=await bundle({entryPoint:path.join(repo,'scripts','fixtures','control-production-frame.tsx'),outDir:path.join(root,'bundle'),publicDir,onProgress:()=>{}});
    const composition=await selectComposition({serveUrl:url,id:'ControlProductionProbe',...opts});
    assert.equal(composition.durationInFrames,timeline.totalFrames);
    await renderMedia({serveUrl:url,composition,outputLocation:file,...opts,codec:'h264',scale:1/3,concurrency:2,
      muted:false,crf:18,imageFormat:'png',overwrite:false,pixelFormat:'yuv420p'});
  }finally{await browser.close({silent:true});}
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,width,height,r_frame_rate,nb_frames,duration','-of','json',file],{encoding:'utf8'}));
  const video=probe.streams.find(s=>s.codec_type==='video');
  assert.deepEqual(probe.streams.map(s=>s.codec_type).sort(),['audio','video']);
  assert.deepEqual([video.width,video.height,video.r_frame_rate],[360,640,'60/1']);
  assert.equal(Number(video.nb_frames),timeline.totalFrames);
  const motion=await inspectExportMotion(file);
  assert.equal(motion.frames,timeline.totalFrames);
  assert.equal(motion.problem,null);
  const pcm=decoded(file),offset=scene.voiceStartFrame*1000/fps;
  verifyMarkers(pcm,offset);
  const peak=measuredPeak(pcm,scene);
  const actualChanges=[];
  assert.equal(captionInk(decodedFrame(file,scene.pages[0].words[0].startFrame-1)),0,'a future caption was painted before its word');
  for(const page of scene.pages)for(const word of page.words){
    const onset=word.startFrame;
    const before=decodedFrame(file,onset-1),after=decodedFrame(file,onset);
    const changed=captionDifference(before,after);
    assert.ok(changed>12,'caption not revealed on its exact cue: '+word.text);
    actualChanges.push({word:word.text,onset,changed});
  }
  expectHandoffRefusals(file);
  const hash=hashFileSha256(file),audio=await hashDecodedAudioSha256(file);
  assert.ok(isSha256(hash)&&isSha256(audio));
  return {mediaSha256:hash,decodedAudioSha256:audio,frames:motion.frames,captionChanges:actualChanges,
    ...peak};
}
try{
  const script={mainClaim:'Проба тайминга открытия корпуса',audioMode:'voiced',scenes:[{id,
    fragments:[{display:'Крышка открывается',tts:'Крышка открывается'},{display:'зубья видны',tts:'зубья видны'}],
    beats:[{id:'action',word:'открывается'},{id:'result',word:'видны'}],
    authoredMotion:{durationInFrames:288,beats:[{id:'action',frame:132},{id:'result',frame:264}]},
  }]};
  json(path.join(content,'script.json'),script);
  json(path.join(content,'timing.json'),{firstVoiceStartFrames:6,lastTailMs:300});
  json(path.join(root,'scripts','sfx-lead.json'),{});
  json(path.join(content,'sound-map.json'),{[id]:[{beat:'result',file:sfxRel,offset:0,volume:0.65,align:'peak',duck:true,reason:'Диагностический акцент результата'}]});
  fs.mkdirSync(path.dirname(sfxFile),{recursive:true});
  fs.copyFileSync(path.join(repo,'public',sfxRel),sfxFile);
  testSignal(voiceFile);
  const sha=hashFileSha256(voiceFile);
  const transcript={id,inputAudioSha256:sha,captions:words.map(w=>({...w,text:' '+w.text}))};
  json(transcriptFile,transcript);
  json(evidenceFile,{fixtureOnly:true,spokenAudio:false,syntheticTimestamps:true,narrationApproved:false,artisticApproval:false,
    sourceAudioSha256:sha,sourceKind:'non-speech diagnostic burst',purpose:'integration-test'});
  verifyMarkers(decoded(voiceFile),0);
  succeed(run('build-timeline.mjs',['--topic',topic,'--out',timelineFile]));
  const timeline=JSON.parse(fs.readFileSync(timelineFile,'utf8')),scene=timeline.scenes[0];
  assert.equal(timeline.audioMode,'voiced'); // exercise machine's narrated code branch only
  assert.equal(timeline.hasAudio,true);
  assert.equal(scene.inputAudioSha256,sha);
  assert.equal(scene.audioSegments.length,1);
  assert.equal(scene.pages.length,2);
  const flat=scene.pages.flatMap(p=>p.words),offset=scene.voiceStartFrame;
  assert.deepEqual(flat.map(w=>w.text),words.map(w=>w.text));
  assert.deepEqual(flat.map(w=>w.startFrame),words.map(w=>offset+Math.round(w.startMs*fps/1000)));
  assert.deepEqual(flat.map(w=>w.status),Array(4).fill('verified')); // fixture-match status, not speech attestation
  assert.equal(scene.beats[0].frame,flat[1].startFrame);
  assert.equal(scene.beats[1].frame,flat[3].startFrame);
  assert.equal(scene.sfx[0].frame+peakFrame(sfxFile,fps),scene.beats[1].frame);
  assert.equal(scene.sfx[0].duck,true);
  assert.equal(scene.motion.knots.length,4);
  const {wordReveal}=await tsImport('../src/lib/captionTiming.ts',import.meta.url);
  const {actionFrame}=await tsImport('../src/lib/action-clock.ts',import.meta.url);
  const {speechGain}=await tsImport('../src/lib/speech-gain.ts',import.meta.url);
  for(const word of flat){
    assert.equal(wordReveal(word.startFrame-1,word.startFrame),0);
    assert.equal(wordReveal(word.startFrame,word.startFrame),1);
  }
  assert.equal(actionFrame(scene,scene.beats[0].frame),132);
  assert.equal(actionFrame(scene,scene.beats[1].frame),264);
  const {cutawayState}=await tsImport('../src/lib/anatomy-cutaway.ts',import.meta.url);
  const prior=cutawayState(Math.round(actionFrame(scene,scene.beats[0].frame-1)));
  const result=cutawayState(Math.round(actionFrame(scene,scene.beats[1].frame)));
  assert.equal(prior.lidOpen,0,'lid moved before the action marker');
  assert.ok(result.lidOpen>.95&&result.cutOpen>.95,'case and shroud did not open by result marker');
  assert.equal(speechGain(scene,scene.beats[1].frame),0.4);
  assert.equal(speechGain(scene,0),1);
  const voce=succeed(run('vo-check.mjs',['--topic',topic,'--timeline',timelineFile]));
  assert.match(voce.stdout,/100 %/);
  const stage=live?await liveRender(timeline,scene):await offlineMux(timeline,scene);
  const original=fs.readFileSync(voiceFile);
  testSignal(voiceFile,1230);
  reject(run('vo-check.mjs',['--topic',topic,'--timeline',timelineFile]),/narration audio changed since transcription/);
  fs.writeFileSync(voiceFile,original);
  json(transcriptFile,{...transcript,captions:transcript.captions.slice(0,3)});
  reject(run('vo-check.mjs',['--topic',topic,'--timeline',timelineFile]),/voice matches 75/);
  console.log(JSON.stringify({fixtureOnly:true,sourceAudioSha256:sha,syntheticTimestamps:true,words:flat.length,
    cueFrames:scene.beats.map(b=>b.frame),effectPeakFrame:scene.sfx[0].peakFrame,
    technicalBranch:'checked',spokenAudio:false,artisticApproval:false,releaseApproval:false,stage},null,2));
}finally{fs.rmSync(root,{recursive:true,force:true});}
