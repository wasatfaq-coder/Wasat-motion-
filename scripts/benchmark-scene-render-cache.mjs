#!/usr/bin/env node
// Diagnostic video-only benchmark. Never creates a master, approval, or release receipt.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {inspectCachedVideo,localSceneRendererIdentity,masterVideoFlags,renderSceneCache,sceneRenderKeys} from './lib/scene-render-cache.mjs';
import {pascalOf} from './lib/topic.mjs';
import {verifyAppearance} from './lib/appearance-preflight.mjs';
import {assertTopicNotDeferred} from './lib/topic-draft-policy.mjs';

const cliRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function hashFile(file){
  const fd=fs.openSync(file,'r'),h=createHash('sha256'),b=Buffer.alloc(1024*1024);
  try{for(let n;(n=fs.readSync(fd,b,0,b.length,null))>0;)h.update(b.subarray(0,n));return h.digest('hex');}
  finally{fs.closeSync(fd);}
}
const invoke=(bin,args,cwd)=>execFileSync(bin,args,{cwd,encoding:'utf8',maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
function frameFingerprint(file,frames){
  // Frame hashes are from decoded pixels, not container bytes (the MP4
  // metadata may legitimately differ). Every frame must be present in order.
  const text=invoke('ffmpeg',['-v','error','-xerror','-i',file,'-map','0:v:0','-an','-f','framehash','-hash','sha256','-'],undefined);
  const digests=text.split('\n').filter(l=>/^\d/.test(l)).map(l=>l.split(',').at(-1).trim());
  assert.equal(digests.length,frames,'decoded frame count mismatch');
  assert.ok(digests.every(h=>/^[a-f0-9]{64}$/.test(h)),'invalid decoded frame hash');
  return {frameCount:digests.length,decodedSha256:sha(digests.join('\n')),fileSha256:hashFile(file)};
}
export function compareBenchmarkPair(cold,warm,sceneCount){
  assert.ok(Number.isSafeInteger(sceneCount)&&sceneCount>0,'invalid scene count');
  for(const [name,run] of [['cold',cold],['warm',warm]]){
    assert.ok(Number.isFinite(run.elapsedMs)&&run.elapsedMs>0,name+' invalid duration');
    assert.ok(Number.isSafeInteger(run.frameCount)&&run.frameCount>0,name+' invalid frame count');
    for(const key of ['decodedSha256','fileSha256'])assert.match(run[key],/^[a-f0-9]{64}$/);
  }
  assert.deepEqual(cold.stats,{reused:0,rendered:sceneCount},'cold cache was not empty');
  assert.deepEqual(warm.stats,{reused:sceneCount,rendered:0},'warm cache did not reuse every scene');
  assert.equal(cold.frameCount,warm.frameCount,'cold/warm length differs');
  assert.equal(cold.decodedSha256,warm.decodedSha256,'cold/warm decoded pixels differ');
  return {identicalDecodedFrames:true,identicalContainerBytes:cold.fileSha256===warm.fileSha256,
    coldToWarmRatio:cold.elapsedMs/warm.elapsedMs};
}
const fixtureTimeline={fps:60,totalFrames:120,scenes:[{id:'first',from:0,durationInFrames:60},{id:'second',from:60,durationInFrames:60}]};
function installFixture(root){
  const put=(rel,body)=>{const file=path.join(root,rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,body);};
  const leaf='src/projects/cache-benchmark/';
  put('package.json','{"private":true}');put('package-lock.json','{}');put('tsconfig.json','{"compilerOptions":{"jsx":"react-jsx"}}');
  put(leaf+'data/timeline.json',JSON.stringify(fixtureTimeline));
  put(leaf+'Main.tsx',`import React from 'react';
import timelineJson from './data/timeline.json';
import {Timeline} from '../../lib/timeline';
import {Episode, EpisodeProps, SceneMap, selectScenes} from '../../components/Episode';
import {First} from './scenes/Scene-first';
import {Second} from './scenes/Scene-second';
export const CacheBenchmarkTimeline=timelineJson as Timeline;
const SCENES: SceneMap={first:First,second:Second};
export const CacheBenchmarkSelected=(only:string[])=>selectScenes(CacheBenchmarkTimeline,SCENES,only);
export const CacheBenchmarkMain:React.FC<EpisodeProps>=(props)=><Episode {...props} timeline={CacheBenchmarkTimeline} scenes={SCENES}/>;`);
  put(leaf+'scenes/Scene-first.tsx','export const First=()=>null;\n');
  put(leaf+'scenes/Scene-second.tsx','export const Second=()=>null;\n');
}
function snapshotSource(root,originalRoot){
  for(const rel of ['src','public','package.json','package-lock.json','tsconfig.json','remotion.config.ts']){
    const source=path.join(originalRoot,rel);
    if(fs.existsSync(source))fs.cpSync(source,path.join(root,rel),{recursive:true,errorOnExist:true,dereference:false});
  }
  fs.symlinkSync(fs.realpathSync(path.join(originalRoot,'node_modules')),path.join(root,'node_modules'),'dir');
}
export function runBenchmark({topic,fixture=false,browser,samples=1,concurrency=2,originalRoot=cliRoot}){
  assert.ok(fixture!==Boolean(topic),'choose exactly one: --fixture or --topic');
  assert.ok(Number.isSafeInteger(samples)&&samples>=1&&samples<=10,'samples must be 1..10');
  assert.ok(Number.isSafeInteger(concurrency)&&concurrency>=1,'invalid concurrency');
  if(!fixture){
    assert.match(topic,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(browser,'--browser with explicit local Chromium is required for an authored topic');
    assertTopicNotDeferred(originalRoot,topic);
    assert.ok(verifyAppearance(originalRoot,topic),'authored topic must pass its existing appearance preflight');
    const register=JSON.parse(fs.readFileSync(path.join(originalRoot,'projects',topic,'content','visual-register.json'),'utf8'));
    assert.equal(register.explanationSelection?.required,true,'topic is not eligible for master scene-cache');
  }
  assert.ok(!fixture||!browser,'fixture mode is explicitly FFmpeg, not Remotion');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-cache-benchmark-'));
  const slug=fixture?'cache-benchmark':topic;
  const width=fixture?360:1080,height=fixture?640:1920;
  try{
    if(fixture)installFixture(root);else snapshotSource(root,originalRoot);
    const timeline=JSON.parse(fs.readFileSync(path.join(root,'src','projects',slug,'data','timeline.json'),'utf8'));
    const runtime=fixture?{browserHash:'no-browser-ffmpeg-fixture',nodeVersion:process.version,
      ffmpegVersion:invoke('ffmpeg',['-version']),ffprobeVersion:invoke('ffprobe',['-version']),
      platform:process.platform,arch:process.arch}:localSceneRendererIdentity(browser);
    const options={root,slug,timeline,runtime,width,height};
    const keys=sceneRenderKeys(options);
    if(!fixture){
      // Reject a moving source tree during snapshot creation. Measurements
      // belong to the immutable copied input, not a subsequently edited topic.
      assertTopicNotDeferred(originalRoot,topic);
      assert.ok(verifyAppearance(originalRoot,topic),'appearance evidence changed during snapshot');
      assert.deepEqual(sceneRenderKeys({...options,root:originalRoot}),keys,'source snapshot does not match approved input');
    }
    const renderScene=(s,dest)=>{
      if(fixture)invoke('ffmpeg',['-v','error','-f','lavfi','-i',`color=c=${s.id==='first'?'red':'blue'}:size=${width}x${height}:rate=60`,
        '-frames:v',String(s.durationInFrames),'-c:v','libx264','-pix_fmt','yuv420p','-colorspace','bt709','-crf','16','-an',dest],root);
      else invoke(path.join(root,'node_modules','.bin','remotion'),['render','src/index.ts',pascalOf(slug)+'Main',dest,...masterVideoFlags,
        `--concurrency=${concurrency}`,'--log=error',`--browser-executable=${fs.realpathSync(browser)}`,`--frames=${s.from}-${s.from+s.durationInFrames-1}`],root);
    };
    const pairs=[];
    for(let i=0;i<samples;i++){
      fs.rmSync(path.join(root,'.cache','scene-video-v1'),{recursive:true,force:true}); // isolated copy only
      const one=label=>{
        const out=path.join(root,`measurement-${i}-${label}.mp4`);
        const started=performance.now();
        const stats=renderSceneCache({...options,out,renderScene});
        const elapsedMs=performance.now()-started;
        // Outside measured interval; verify complete media before reporting.
        inspectCachedVideo(out,{frames:timeline.totalFrames,width,height});
        return {elapsedMs,stats,...frameFingerprint(out,timeline.totalFrames)};
      };
      const cold=one('cold'),warm=one('warm');
      pairs.push({cold,warm,...compareBenchmarkPair(cold,warm,timeline.scenes.length)});
    }
    assert.ok(pairs.every(p=>p.cold.decodedSha256===pairs[0].cold.decodedSha256),'fresh cold runs disagree');
    assert.deepEqual(sceneRenderKeys(options),keys,'source changed during measurement');
    const ordered=pairs.map(p=>p.coldToWarmRatio).sort((a,b)=>a-b);
    const mid=Math.floor(ordered.length/2);
    return {version:1,mode:fixture?'ffmpeg-fixture-only':'authored-remotion-video-only',slug,width,height,
      frameCount:timeline.totalFrames,sceneCount:timeline.scenes.length,sceneKeys:keys,runtime,concurrency:fixture?null:concurrency,
      machine:{platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model,cpuCount:os.cpus().length},
      pairs,medianColdToWarmRatio:ordered.length%2?ordered[mid]:(ordered[mid-1]+ordered[mid])/2,
      scope:'scene-cache path wall clock only; before external decode proof; OS/browser/bundler may be warmer in second run; not total production time',
      artisticApproval:false,releaseApproval:false};
  }finally{fs.rmSync(root,{recursive:true,force:true});}
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
  try{
    const args=process.argv.slice(2),opts={};
    for(let i=0;i<args.length;i++){
      const arg=args[i];
      if(arg==='--fixture'){assert.ok(!opts.fixture,'duplicate --fixture');opts.fixture=true;continue;}
      const key={'--topic':'topic','--browser':'browser','--samples':'samples','--concurrency':'concurrency','--out':'out'}[arg];
      assert.ok(key&&opts[key]===undefined&&args[i+1]&&!args[i+1].startsWith('--'),'invalid/duplicate argument: '+arg);
      opts[key]=['samples','concurrency'].includes(key)?Number(args[++i]):args[++i];
    }
    assert.ok(opts.out,'--out NEW-report.json is required');
    assert.ok(!fs.existsSync(opts.out),'report already exists; choose a fresh path');
    const report=runBenchmark(opts);
    fs.writeFileSync(opts.out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify({mode:report.mode,frames:report.frameCount,pairs:report.pairs.length,medianColdToWarmRatio:report.medianColdToWarmRatio},null,2));
  }catch(error){console.error(error.message);process.exitCode=1;}
}
