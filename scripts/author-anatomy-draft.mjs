#!/usr/bin/env node
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {compileAnatomyAutoDraft} from '../src/lib/anatomy-auto-draft.ts';
import {autoDraftExample} from '../src/samples/anatomyAutoDraftExample.ts';
import {exportStagingPlan,stagingFileSha,stagingObjectSha} from './lib/anatomy-staging-plan.mjs';
import {createAuthorRequest,createDraftFromScope,draftFromHostResponse} from './lib/anatomy-auto-author.mjs';
import {runMotionAutoReview} from './lib/anatomy-motion-auto-review.mjs';
import {reviewAnatomyDraft} from './lib/anatomy-draft-expert.mjs';

const args=process.argv.slice(2), value=k=>{
 const i=args.indexOf('--'+k);if(i<0)return null;
 const x=args[i+1];if(!x||x.startsWith('--'))throw new Error('--'+k+' requires a value');return x;
};
const flag=k=>args.includes('--'+k);
const load=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const save=(p,data)=>fs.writeFileSync(p,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const clipName='anatomy-draft.preview.mp4';

try{
 const handoff=value('review');
 const out=path.resolve(value('out')??'out/auto-draft');
 const scope=value('scope'),input=value('input'),response=value('host-response');
 const provider=value('provider')??process.env.WASAT_AGENT_PROVIDER??'host';
 if(!['host','claude'].includes(provider))throw Error('author provider must be host or claude');
 const createOutput=()=>{
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.mkdirSync(out,{recursive:false});
 };
 if(handoff){
  if(scope||input||response||flag('demo')||flag('render'))throw Error('use --review only with the exact existing draft directory');
  const p=path.join(out,'props.json'),video=path.join(out,clipName);
  const {draft}=load(p),{score,brief}=compileAnatomyAutoDraft(draft);
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',video],{encoding:'utf8'}));
  const [v]=probe.streams;
  if(probe.streams.length!==1||v?.codec_type!=='video'||v.width!==1080||v.height!==1920||v.r_frame_rate!=='60/1'||+v.nb_frames!==score.totalFrames)
    throw new Error('the review must use the exact silent 1080×1920, 60 fps draft and approved frame range');
  const videoSha256=stagingFileSha(video);
  const machine=load(path.join(out,'phone-staging.json'));
  if(machine.status!=='visible-change-detected'||machine.sha256!==videoSha256)
    throw new Error('the exact draft has no successful phone-size action diagnostic');
  const report=load(handoff),issues=reviewAnatomyDraft({maker:draft.maker,steps:brief,totalFrames:score.totalFrames,videoSha256,report});
  const status=issues.length?(report?.status==='fail'?'needs-restaging':'review-pending'):'draft-reviewed';
  console.log(JSON.stringify({status,videoSha256,issues,releaseApproval:false},null,2));
  if(issues.length)process.exitCode=1;
 }else if(scope&&provider==='host'&&!response&&!input&&!flag('demo')){
  const request=createAuthorRequest(load(scope),autoDraftExample);
  createOutput();
  const requestPath=path.join(out,'author-request.json');
  save(requestPath,request);
  console.log(JSON.stringify({status:'host-author-required',request:requestPath,scopeFingerprint:request.scopeFingerprint,releaseApproval:false},null,2));
 }else{
  if([input,scope,flag('demo')].filter(Boolean).length!==1)
   throw new Error('use exactly one of --scope <approved scope-approval.json>, --input <director-draft.json>, or --demo');
  if(response&&(!scope||provider!=='host'))throw Error('--host-response requires --scope and the host provider');
  const draft=scope?(response?draftFromHostResponse(load(scope),autoDraftExample,load(response)):
    createDraftFromScope(load(scope),autoDraftExample)):input?load(input):autoDraftExample;
  const {score,brief}=compileAnatomyAutoDraft(draft);
  createOutput();
  const props=path.join(out,'props.json'),video=path.join(out,clipName),plan=path.join(out,'staging-plan.json');
  save(props,{draft});
  const sourceSha256=stagingObjectSha(draft);
  let motionExpert;
  if(flag('render')){
   const browser=value('browser-executable');
   const cli=path.resolve('node_modules/.bin/remotion');
   try{
    execFileSync(cli,['render','src/index.ts','AnatomyAutoDraft',video,'--muted','--props='+props,'--log=error','--concurrency=4',
     ...(browser?['--browser-executable='+browser]:[])],{stdio:'inherit'});
   }catch(error){
    save(plan,exportStagingPlan({score,composition:'AnatomyAutoDraft',sourceSha256}));
    save(path.join(out,'render-status.json'),{version:1,status:'render-failed',reason:error.code??error.status??null,releaseApproval:false});
    throw Error('draft and frame plan saved, but Remotion did not render; do not treat this folder as a reviewed MP4');
   }
   const sha=stagingFileSha(video);
   save(plan,exportStagingPlan({score,composition:'AnatomyAutoDraft',sourceSha256,videoSha256:sha}));
   const diagnostic=spawnSync(process.execPath,['scripts/review-anatomy-staging.mjs','--video',video,'--plan',plan,'--out',path.join(out,'phone-staging.json')],
    {stdio:'inherit'});
   motionExpert=runMotionAutoReview(video,{out:path.join(out,'motion-expert'),provider}).status;
   if(diagnostic.status!==0)throw new Error('fix the unproven visual beat before asking the independent expert');
   save(path.join(out,'expert-request.json'),{version:1,videoSha256:sha,totalFrames:score.totalFrames,maker:draft.maker,steps:brief,
    phone:{width:360,height:640,muted:true,captions:'may stay'},approval:'draft-only'});
  }else save(plan,exportStagingPlan({score,composition:'AnatomyAutoDraft',sourceSha256}));
  console.log(JSON.stringify({status:flag('render')?'expert-review-pending':'draft-planned',out,totalFrames:score.totalFrames,
   maker:draft.maker,steps:brief,motionExpert,releaseApproval:false},null,2));
 }
}catch(error){console.error(error.message);process.exitCode=1;}
