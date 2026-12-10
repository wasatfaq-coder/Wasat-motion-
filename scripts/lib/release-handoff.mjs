// Exact-file and receipt checks shared by the Claude hook and other handoff surfaces.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile, realpath, stat} from 'node:fs/promises';
import {basename, dirname, extname, isAbsolute, relative, resolve, sep} from 'node:path';

const hashPattern=/^[0-9a-f]{64}$/;
const stillExt=new Set(['.png','.jpg','.jpeg','.gif','.webp']);
const videoExt=new Set(['.mp4','.webm','.mov','.mkv','.m4v']);
const finalChecks=[
  'release inputs','required editorial checks','whole script mapped to visual beats','topic audit',
  'early animatic','visible motion','video stream','frame rate','frame count','audio stream','streams',
  'faststart','motion','visual release','cover','unchanged export','promotion',
];
const supportedAdditionalChecks=new Set(['hardest scene pilot','frame determinism','defect evidence','phone speaker mix']);
const problems=(condition,msg)=>{if(!condition)throw new Error(msg);};
export const isHandoffMedia=file=>typeof file==='string'&&[stillExt,videoExt].some(k=>k.has(extname(file).toLowerCase()));
export async function fileSha256(file){
  const h=createHash('sha256');
  for await(const b of createReadStream(file))h.update(b);
  return h.digest('hex');
}
export const readJson=async file=>JSON.parse(await readFile(file,'utf8'));
export async function videoHandoff(file,{reportPath}={}){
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
  if(report.hasAudio===true)required.push('loudness','true peak');
  problems(required.every(k=>report.checks?.[k]?.ok===true)&&Object.values(report.checks).every(c=>c?.ok===true),'master receipt is incomplete or includes a failed check');
  problems(hashPattern.test(expected?.sha256)&&expected.sha256===report.files?.candidate?.sha256,'reviewed final and checked candidate must have the same SHA-256');
  problems(expected.bytes===(await stat(absolute)).size&&expected.sha256===await fileSha256(absolute),'file changed after the strict master review');
  return {version:1,role:'final',sha256:expected.sha256,bytes:expected.bytes};
}

export async function approvedPreview(file,review){
  problems(review?.version===1&&review?.role==='preview'&&review?.status==='pass'&&review?.reviewer?.independent===true&&
    ['human','model'].includes(review?.reviewer?.kind)&&typeof review.reviewer.name==='string'&&review.reviewer.name.trim(),
    'preview needs a structured passing independent review, not a free-text verdict');
  const kind=extname(file).toLowerCase();
  problems(stillExt.has(kind)||file.endsWith('.preview.mp4'),'video previews must be named *.preview.mp4 and cannot be stamped as final');
  const sha256=await fileSha256(file);
  problems(Array.isArray(review.artifacts)&&review.artifacts.some(a=>a?.sha256===sha256),'review does not include these exact preview bytes');
  return {version:2,role:'preview',reviewer:review.reviewer,sha256};
}

export async function handoffFile(root,file,{reportPath,previewReview}={}){
  const full=resolve(root,file);
  const actual=await realpath(full);
  const sketchBase=resolve(root,'out','sketch');
  const within=relative(sketchBase,actual);
  const isSketch=within&&!isAbsolute(within)&&!within.startsWith('..'+sep)&&!within.includes(sep)&&/^eskiz-/i.test(within);
  if(isSketch)return {version:1,role:'sketch',sha256:await fileSha256(actual)};
  if(basename(full)==='final.mp4'||(videoExt.has(extname(full).toLowerCase())&&!full.endsWith('.preview.mp4')))
    return videoHandoff(full,{reportPath});
  if(previewReview)return approvedPreview(full,previewReview);
  const db=await readJson(resolve(root,'.claude','gate-pass.json'));
  const sha256=await fileSha256(actual),entry=db?.[sha256];
  problems(entry?.version===2&&entry?.role==='preview'&&entry.sha256===sha256&&entry.reviewer?.independent===true,
    'unstamped or obsolete preview approval; review and stamp the exact preview');
  return {version:1,role:'preview',sha256};
}
