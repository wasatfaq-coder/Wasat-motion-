// Exact-file and receipt checks shared by the Claude hook and other handoff surfaces.
import {verifyEventReceipt} from './event-receipt.mjs';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {open, readFile, realpath, stat} from 'node:fs/promises';
import {basename, dirname, extname, isAbsolute, relative, resolve, sep} from 'node:path';

import {finalReviewEvidence,verifyFinalReviewEvidence} from './final-review-evidence.mjs';
import {orderedFinalChecks,productionFlowPolicy} from './production-readiness.mjs';
import {verifyReleaseCover} from './cover-release.mjs';
import {assertTopicNotDeferred} from './topic-draft-policy.mjs';
import {appearancePolicy,canonicalAppearanceTopic,previewTopic,verifyAppearance,verifyPreviewAppearance} from './appearance-preflight.mjs';

const hashPattern=/^[0-9a-f]{64}$/;
const stillExt=new Set(['.png','.jpg','.jpeg','.gif','.webp']);
const videoExt=new Set(['.mp4','.webm','.mov','.mkv','.m4v']);
const finalChecks=[
  'release inputs','required editorial checks','whole script mapped to visual beats','topic audit',
  'early animatic','visible motion','video stream','frame rate','frame count','audio stream','streams',
  'faststart','motion','visual release','cover','unchanged export','promotion',
];
const supportedAdditionalChecks=new Set(['event coverage','hardest scene pilot','frame determinism','defect evidence','phone speaker mix','Anatomy appearance']);
const problems=(condition,msg)=>{if(!condition)throw new Error(msg);};
export const isHandoffMedia=file=>typeof file==='string'&&[stillExt,videoExt].some(k=>k.has(extname(file).toLowerCase()));
export async function fileSha256(file){
  const h=createHash('sha256');
  for await(const b of createReadStream(file))h.update(b);
  return h.digest('hex');
}
export const readJson=async file=>JSON.parse(await readFile(file,'utf8'));
// Determine the scope from both the requested path and the actual file. A
// symbolic link or a changed extension must not change the release policy.
function scopedArtifact(root,requested,actual,claimed){
  problems(extname(requested).toLowerCase()===extname(actual).toLowerCase(),'artifact extension disagrees with its resolved file');
  const scope=previewTopic(root,requested,claimed);
  return previewTopic(root,actual,scope);
}

async function checkStill(file){
  const kind=extname(file).toLowerCase();
  if(!stillExt.has(kind))return;
  const header=Buffer.alloc(16), handle=await open(file,'r');
  try{await handle.read(header,0,header.length,0);}finally{await handle.close();}
  const valid=kind==='.png'?header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&header.toString('ascii',12,16)==='IHDR'
    : kind==='.gif'?['GIF87a','GIF89a'].includes(header.toString('ascii',0,6))
    : kind==='.webp'?header.toString('ascii',0,4)==='RIFF'&&header.toString('ascii',8,12)==='WEBP'
    : header[0]===0xff&&header[1]===0xd8&&header[2]===0xff;
  problems(valid,'image extension must match the artwork bytes; a video cannot be delivered as a still or sketch');
}

export async function videoHandoff(file,{reportPath,root=process.cwd(),topic}={}){
  const absolute=await realpath(file);
  const report=await readJson(reportPath??resolve(dirname(absolute),'master-report.json'));
  const expected=report?.files?.final;
  problems(basename(file)==='final.mp4'&&basename(absolute)==='final.mp4','reviewed master must be sent as final.mp4');
  problems(report?.version===2&&report?.disposition==='passed','strict master has not passed; do not deliver as final');
  problems(report.audioMode==='silent'||report.audioMode==='voiced','explicit audio mode missing from master receipt');
  problems(typeof report.hasAudio==='boolean'&&(report.audioMode!=='voiced'||report.hasAudio===true),'invalid audio requirement in strict master receipt');
  const required=[...finalChecks];
  if(report.audioMode==='voiced'){
    problems(hashPattern.test(report.finalAudio?.sha256),'reviewed narration SHA-256 missing from master receipt');
    required.push('voice coverage','reviewed narration audio');
  }
  if(report.productionScope)required.push('approved learning scope');
  if(report.additionalRequiredChecks!==undefined){
    const checks=report.additionalRequiredChecks;
    problems(Array.isArray(checks)&&checks.every(k=>supportedAdditionalChecks.has(k))&&new Set(checks).size===checks.length,
      'invalid additional release checks in master receipt');
    required.push(...checks);
  }
  problems(!topic||!report.topic||topic===report.topic,'topic disagrees with master report');
  const scoped=scopedArtifact(root,resolve(root,file),absolute,topic??report.topic);
  assertTopicNotDeferred(root, scoped);
  const project=scoped?canonicalAppearanceTopic(root,scoped):null;
  const register=project?.register;
  if(register?.extendedQA?.required===true){
    required.push('event coverage');
    problems(hashPattern.test(expected?.sha256),'missing final hash for event coverage');
    const bytes=await readFile(resolve(dirname(absolute),`qa-${expected.sha256}.json`));
    problems(report.eventReportSha256===createHash('sha256').update(bytes).digest('hex'),'missing or changed event report');
    const qa=JSON.parse(bytes.toString('utf8'));
    verifyEventReceipt(qa,await readJson(project.timelinePath),await readJson(resolve(project.content,'script.json')),
      await readJson(resolve(project.content,'directing-plan.json')),register);
    problems(qa.schema==='wasat.qa-extended.v2' && qa.status==='pass' && qa.topic===scoped &&
      qa.sha256===expected.sha256 && qa.sampleCoverageComplete===true && qa.defects?.length===0 &&
      qa.scriptSha256===await fileSha256(resolve(project.content,'script.json')) && qa.timelineSha256===await fileSha256(project.timelinePath) &&
      qa.registerSha256===await fileSha256(resolve(project.content,'visual-register.json')) &&
      qa.reviewPackSha256===await fileSha256(resolve(project.content,'review-pack.json')) &&
      qa.planSha256===await fileSha256(resolve(project.content,'directing-plan.json')),
      'missing or stale event coverage for this exact MP4, timeline or directing plan');
  }
  const strictAppearance=appearancePolicy(register);
  let cover;
  if(productionFlowPolicy(register)){
    problems(report.productionScope&&report.topic===scoped,'master receipt lacks the approved production scope');
    const timeline=await readJson(project.timelinePath);
    const scope=await readJson(resolve(project.content,'scope-approval.json'));
    problems(report.productionScope.fingerprint===scope.fingerprint&&report.audioMode===timeline.audioMode&&report.hasAudio===timeline.hasAudio,
      'master receipt audio mode or approved scope disagrees with the current timeline');
    required.push('approved learning scope','separately authored production scenes','hardest scene pilot','current final review evidence',...Object.values(orderedFinalChecks));
    problems(hashPattern.test(report.files?.cover?.sha256),'strict master lacks the SHA-256 of the approved cover');
    cover=verifyReleaseCover({root,topic:scoped,file:resolve(dirname(absolute),'cover.png'),expected:report.files.cover});
  }
  if(report.appearancePreflight||required.includes('Anatomy appearance'))
    problems(strictAppearance,'master topic no longer declares its appearance policy');
  if(strictAppearance){
    const current=verifyAppearance(root,scoped);
    problems(report.appearancePreflight?.sourceSha256===current.sourceSha256&&report.appearancePreflight?.reviewSha256===current.reviewSha256&&
      report.appearancePreflight?.predecessorsSha256===current.predecessorsSha256,
      'master was not approved against the current appearance receipt');
    if(!required.includes('Anatomy appearance'))required.push('Anatomy appearance');
  }
  if(report.hasAudio===true)required.push('loudness','true peak');
  problems(required.every(k=>report.checks?.[k]?.ok===true)&&Object.values(report.checks).every(c=>c?.ok===true),'master receipt is incomplete or includes a failed check');
  if(productionFlowPolicy(register))verifyFinalReviewEvidence(report.finalReviewEvidence,finalReviewEvidence({
    root,topic:scoped,register,finalDirectory:dirname(absolute),hasAudio:report.hasAudio}));
  problems(hashPattern.test(expected?.sha256)&&expected.sha256===report.files?.candidate?.sha256,'reviewed final and checked candidate must have the same SHA-256');
  problems(expected.bytes===(await stat(absolute)).size&&expected.sha256===await fileSha256(absolute),'file changed after the strict master review');
  return {version:1,role:'final',sha256:expected.sha256,bytes:expected.bytes,...(cover?{coverSha256:cover.sha256}:{})};
}

export async function approvedPreview(file,review,{root=process.cwd()}={}){
  problems(review?.version===1&&review?.role==='preview'&&review?.status==='pass'&&review?.reviewer?.independent===true&&
    ['human','model'].includes(review?.reviewer?.kind)&&typeof review.reviewer.name==='string'&&review.reviewer.name.trim(),
    'preview needs a structured passing independent review, not a free-text verdict');
  const kind=extname(file).toLowerCase();
  problems(stillExt.has(kind)||file.endsWith('.preview.mp4'),'video previews must be named *.preview.mp4 and cannot be stamped as final');
  const actual=await realpath(file), topic=scopedArtifact(root,resolve(root,file),actual,review.topic);
  await checkStill(actual);
  const sha256=await fileSha256(actual);
  problems(Array.isArray(review.artifacts)&&review.artifacts.some(a=>a?.sha256===sha256),'review does not include these exact preview bytes');
  const appearance=verifyPreviewAppearance(root,actual,{...review,topic},sha256);
  return {version:2,role:'preview',reviewer:review.reviewer,sha256,...appearance};
}

export async function handoffFile(root,file,{reportPath,previewReview,topic}={}){
  const full=resolve(root,file);
  const actual=await realpath(full);
  const scope=scopedArtifact(root,full,actual,topic);
  await checkStill(actual);
  const sketchBase=resolve(root,'out','sketch');
  const within=relative(sketchBase,actual);
  const isSketch=within&&!isAbsolute(within)&&!within.startsWith('..'+sep)&&!within.includes(sep)&&/^eskiz-/i.test(within);
  if(isSketch&&!scope&&stillExt.has(extname(actual).toLowerCase()))return {version:1,role:'sketch',sha256:await fileSha256(actual)};
  if(basename(full)==='final.mp4'||(videoExt.has(extname(full).toLowerCase())&&!full.endsWith('.preview.mp4')))
    return videoHandoff(full,{reportPath,root,topic});
  if(scope&&basename(full)==='cover.png'&&productionFlowPolicy(canonicalAppearanceTopic(root,scope).register)){
    problems(actual===full,'approved cover must not be handed off through a symbolic link');
    const master=await videoHandoff(resolve(dirname(full),'final.mp4'),{reportPath,root,topic:scope});
    problems(master.coverSha256===await fileSha256(actual),'cover changed after the strict master review');
    return {version:1,role:'cover',sha256:master.coverSha256};
  }
  if(previewReview){
    problems(!topic||!previewReview.topic||topic===previewReview.topic,'topic disagrees with preview review');
    return approvedPreview(full,{...previewReview,topic:topic??previewReview.topic},{root});
  }
  const db=await readJson(resolve(root,'.claude','gate-pass.json'));
  const sha256=await fileSha256(actual),entry=db?.[sha256];
  problems(entry?.version===2&&entry?.role==='preview'&&entry.sha256===sha256&&entry.reviewer?.independent===true,
    'unstamped or obsolete preview approval; review and stamp the exact preview');
  problems(!topic||!entry.topic||topic===entry.topic,'topic disagrees with stamped preview');
  verifyPreviewAppearance(root,actual,{...entry,topic:scopedArtifact(root,full,actual,topic??entry.topic)},sha256);
  return {version:1,role:'preview',sha256};
}
