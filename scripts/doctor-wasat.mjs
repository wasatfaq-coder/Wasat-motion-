#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveShortPlatform} from './lib/short-platforms.mjs';
import {findBrowser} from './lib/browser.mjs';

const require=createRequire(import.meta.url);
const fixture=fileURLToPath(new URL('./fixtures/doctor-wasat/entry.tsx',import.meta.url));
const options=process.argv.slice(2);
const checkTool=cmd=>spawnSync(cmd,['-version'],{stdio:'ignore',timeout:5000}).status===0;
const message=error=>String(error?.message??error).trim().split('\n')[0].slice(0,250);
const cfr='60/1',count=6,dimensions={width:180,height:320};
const blocked=(phase,reason)=>({status:'blocked',phase,reason});
function platformStatus(){
 try{
  const {ageDays,maxAgeDays,recheckOn}=resolveShortPlatform('both').freshness;
  const daysLeft=maxAgeDays-ageDays;
  return {status:daysLeft<=7?'recheck-soon':'fresh',daysLeft,recheckOn};
 }catch(e){return {status:'blocked',reason:message(e)};}
}
function tooling(){
 let dependencies=false;
 try{require.resolve('remotion');require.resolve('tsx');dependencies=true;}catch{}
 const ffmpeg=checkTool('ffmpeg'),ffprobe=checkTool('ffprobe');
 let localServerProbe=true;
 try{os.networkInterfaces();}catch{localServerProbe=false;}
 const provider=process.env.WASAT_AGENT_PROVIDER??'host';
 const claude=provider==='claude'?spawnSync('claude',['--version'],{stdio:'ignore',timeout:5000}).status===0:null;
 return {platformProfiles:platformStatus(),node:process.version,dependencies,ffmpeg,ffprobe,localServerProbe,provider,claude,
  stagingToolsReady:dependencies,
  renderPreflight:dependencies&&localServerProbe?'browser-and-render-still-unverified':'blocked-in-this-environment',
  mediaReviewPreflight:ffmpeg&&ffprobe?'requires-actual-mp4-and-separate-reviewer':'media-tools-missing',
  releaseApproval:false};
}
function command(program,args,timeout=10000){
 const r=spawnSync(program,args,{encoding:'utf8',timeout,stdio:['ignore','pipe','pipe'],maxBuffer:1024*1024});
 if(r.error||r.status!==0)throw new Error(r.error?.message||r.stderr?.trim()||program+' exited '+r.status);
 return r.stdout;
}
export function checkSmokeMedia(file) {
 const metadata=JSON.parse(command('ffprobe',['-v','error','-count_frames','-show_entries',
  'stream=codec_name,codec_type,width,height,r_frame_rate,avg_frame_rate,nb_read_frames','-of','json',file]));
 const streams=metadata.streams??[], v=streams[0];
 if(streams.length!==1||v?.codec_type!=='video'||v.codec_name!=='h264'||v.width!==dimensions.width||
    v.height!==dimensions.height||v.r_frame_rate!==cfr||v.avg_frame_rate!==cfr||+v.nb_read_frames!==count)
  throw new Error('test MP4 did not decode as six H.264 frames at 60 fps with no other streams');
 const frameHashes=command('ffmpeg',['-v','error','-xerror','-threads','1','-i',file,
  '-map','0:v:0','-an','-sn','-f','framemd5','-'])
  .split('\n').filter(line=>/^\d/.test(line)).map(line=>line.split(',').at(-1).trim());
 if(frameHashes.length!==count||new Set(frameHashes).size!==count)
  throw new Error('the moving test shape did not decode to six distinct pictures');
 return {codec:v.codec_name,...dimensions,fps:60,decodedFrames:count,distinctPictures:frameHashes.length};
}

async function smoke(state,browserArg){
 if(!state.dependencies||!state.ffmpeg||!state.ffprobe)return blocked('tooling','install the pinned dependencies, FFmpeg and ffprobe');
 let phase='browser';
 let working,browser;
 try{
  const executable=browserArg??findBrowser();
  if(!executable) return blocked(phase,'no installed browser known; pass --browser PATH or WASAT_CHROME');
  const resolved=fs.realpathSync(executable);
  fs.accessSync(resolved,fs.constants.X_OK);
  const browserVersion=command(resolved,['--version'],5000).trim();
  if(!browserVersion||!/chrom(?:e|ium)/i.test(browserVersion))return blocked(phase,'browser executable does not report Chrome or Chromium');
  if(!state.localServerProbe)return blocked('runtime-loopback','Remotion cannot enumerate local interfaces in this environment; run on a supported renderer');
  const chromeMode=/headless[-_]shell/.test(path.basename(resolved))?'headless-shell':'chrome-for-testing';
  phase='bundle';
  working=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-render-doctor-'));
  const [{bundle},renderer]=await Promise.all([import('@remotion/bundler'),import('@remotion/renderer')]);
  const publicDir=path.join(working,'empty-public');
  fs.mkdirSync(publicDir);
  const serveUrl=await bundle({entryPoint:fixture,outDir:path.join(working,'bundle'),onProgress:()=>{},publicDir});
  const output=path.join(working,'smoke.mp4');
  phase='browser';
  browser=await renderer.openBrowser('chrome',{browserExecutable:resolved,chromeMode,logLevel:'error'});
  phase='composition';
  const composition=await renderer.selectComposition({serveUrl,id:'WasatRuntimeSmoke',inputProps:{},
   puppeteerInstance:browser,timeoutInMilliseconds:20_000,logLevel:'error'});
  phase='render';
  await renderer.renderMedia({serveUrl,composition,puppeteerInstance:browser,chromeMode,inputProps:{},
   outputLocation:output,codec:'h264',imageFormat:'png',pixelFormat:'yuv420p',muted:true,
   overwrite:false,concurrency:1,timeoutInMilliseconds:20_000,logLevel:'error'});
  phase='decode';
  const media=checkSmokeMedia(output);
  return {status:'passed',browser:browserVersion,remotion:require('@remotion/renderer/package.json').version,media};
 }catch(error){return blocked(phase,message(error));}
 finally{
  if(browser) await browser.close({silent:true}).catch(()=>{});
  if(working) fs.rmSync(working,{recursive:true,force:true});
 }
}
function parseArgs(args){
 let smoke=false,modeling=false,browser;
 for(let i=0;i<args.length;i++){
  const name=args[i];
  if(name==='--smoke'&&!smoke){smoke=true;continue;}
  if(name==='--modeling'&&!modeling){modeling=true;continue;}
  if(name==='--browser'&&!browser&&args[i+1]&&!args[i+1].startsWith('--')){browser=args[++i];continue;}
  throw new Error('usage: npm run doctor:wasat -- [--smoke [--browser PATH]] [--modeling]');
 }
 if(browser&&!smoke)throw new Error('--browser is only used with --smoke');
 return {smoke,browser,modeling};
}
async function main(){
 const state=tooling();
 if(process.env.GITHUB_ACTIONS==='true'&&state.platformProfiles.status!=='fresh')
  console.warn('::warning::Review official short platform limits. '+(state.platformProfiles.reason??state.platformProfiles.recheckOn));
 let args;
 try{args=parseArgs(options);}catch(error){
  console.log(JSON.stringify({...state,renderSmoke:blocked('arguments',message(error))},null,2));
  process.exitCode=2;return;
 }
 if(args.modeling){
  try{const {doctor}=await import('../experiments/modeling-stack/stack.mjs');state.modeling=await doctor();}
  catch(error){state.modeling=blocked('modeling',message(error));}
  if(state.modeling.status!=='available')process.exitCode=1;
 }
 if(args.smoke){
  state.renderSmoke=await smoke(state,args.browser);
  state.renderPreflight=state.renderSmoke.status==='passed'?'local-browser-render-and-decode-verified':'blocked-in-this-environment';
  if(state.renderSmoke.status!=='passed')process.exitCode=1;
 }
 console.log(JSON.stringify(state,null,2));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
