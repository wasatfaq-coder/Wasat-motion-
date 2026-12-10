#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {createReadStream,existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {inspectAnatomyAnimaticDraft,orderedAnimaticMediaProblems,animaticReceiptMatchesMedia} from './lib/anatomy-animatic-media.mjs';
export {inspectAnatomyAnimaticDraft};
import {argOf,topicFrom} from './lib/topic.mjs';
import {anatomyAnimaticPlanFingerprint,checkAnatomyAnimatic,describeAnatomyAnimaticPlan} from './lib/anatomy-animatic.mjs';

const readJson=file=>JSON.parse(readFileSync(file,'utf8'));
const absolute=x=>existsSync(x)?realpathSync(x):resolve(x);
async function checksum(file){
  const sha=createHash('sha256');
  for await(const buf of createReadStream(file))sha.update(buf);
  return sha.digest('hex');
}
function write(file,data,{protect=[],fresh=false}={}){
  if(protect.some(p=>absolute(p)===absolute(file)))throw new Error('output must not overwrite an input file: '+file);
  mkdirSync(dirname(resolve(file)),{recursive:true});
  writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:fresh?'wx':'w'});
}

function templateFrom(reg,tl,plan,draft){
  // The checklist exposes the plan for the *second* pass. Hand the reviewer the raw MP4 first.
  return {
    version:1,status:'pending',planSha256:anatomyAnimaticPlanFingerprint(reg,tl),draft,
    reviewer:{name:null,kind:null,independent:false},
    cold:{mutedFirst:false,width:360,height:640,retelling:null,playback:[]},
    sound:{actualNarration:null,playback:[],unmappedClauses:[]},
    scenes:plan.scenes.map(s=>({id:s.id,
      ...(s.firstLook?{firstLook:{recordedBeforePlan:null,firstFrame:null,firstDetail:null,subject:null,
        focusHeld:null,throughFrame:null,throughDetail:null,distracted:null}}:{}),
      beats:s.beats.map(b=>({
      id:b.id,visual:'unverified',observed:null,
      ...(b.kind==='change'?{actionFrame:null,resultFrame:null,resultThrough:null}:{evidenceFrame:null,noNewClaim:null}),
      ...(b.clause!=null?{heardClause:null,heardFrom:null,heardThrough:null,
        ...(b.kind==='change'?{cuePhase:null,heardAnchorFrame:null}:{})}:{}),
    }))})),
    guide:{readAfterColdPlayback:true,mode:plan.mode,scenes:plan.scenes},
  };
}

async function main(argv){
  const t=topicFrom(argv),content=t?.content;
  const timeline=argOf(argv,'timeline',t?.timeline);
  const register=argOf(argv,'register',content?resolve(content,'visual-register.json'):null);
  const draftFile=argOf(argv,'draft',t?.slug?resolve('out',t.slug,'animatic.mp4'):null);
  const template=argOf(argv,'template',null),observations=argOf(argv,'observations',null);
  if(!timeline||!register||!draftFile||Boolean(template)===Boolean(observations))
    throw new Error('usage: node scripts/review-anatomy-animatic.mjs --topic SLUG --draft FILE (--template NOTES | --observations NOTES) [--out REPORT]; or give --register and --timeline');
  const reg=readJson(register),tl=readJson(timeline);
  if(reg?.eventDirection?.animatic?.required!==true)throw new Error('turn on eventDirection.animatic.required before reviewing');
  const plan=describeAnatomyAnimaticPlan(reg,tl);
  if(plan.errors.length)throw new Error('fix the timed beat plan first:\n'+plan.errors.map(s=>'- '+s).join('\n'));
  const protectedPaths=[draftFile,timeline,register],draft=await inspectAnatomyAnimaticDraft(draftFile);
  if(draft.videoFrames!==plan.totalFrames||Math.abs(draft.fps-plan.fps)>.001||(!draft.hasAudio&&plan.mode==='voiced'))
    throw new Error('MP4 frame count/fps or voiced audio presence disagrees with the timed plan');
  const mediaProblems=orderedAnimaticMediaProblems(reg,tl,draft);
  if(mediaProblems.length)throw new Error(mediaProblems.join('\n'));
  if(template){
    write(template,templateFrom(reg,tl,plan,draft),{protect:protectedPaths,fresh:true});
    console.log(JSON.stringify({status:'pending',draft,template,explanation:'No playback evidence was supplied; the animatic is not approved.'}));
    return;
  }
  protectedPaths.push(observations);
  const out=argOf(argv,'out',content?resolve(content,'reviews','anatomy-animatic.json'):null);
  const finalFile=argOf(argv,'final',null);
  if(finalFile)protectedPaths.push(finalFile);
  const finalSha256=finalFile?await checksum(finalFile):undefined;
  const report=readJson(observations),problems=[];
  checkAnatomyAnimatic(reg,tl,report,(_,m)=>problems.push(m),{draftSha256:draft.sha256,finalSha256});
  if(!animaticReceiptMatchesMedia(reg,report?.draft,draft))
    problems.push('anatomy animatic: observed media description differs from ffprobe; do not relabel old notes');
  const result={...report,status:problems.length?'blocked':'pass',problems};
  delete result.guide;
  if(out)write(out,result,{protect:protectedPaths});
  console.log(JSON.stringify({status:result.status,draftSha256:draft.sha256,planSha256:anatomyAnimaticPlanFingerprint(reg,tl),report:out,problems},null,2));
  if(problems.length)process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
  try{await main(process.argv);}catch(e){console.error('anatomy animatic: '+e.message);process.exitCode=1;}
}
