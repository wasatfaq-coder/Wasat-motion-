// Audit a separate person's documentary comprehension review of one exact draft.
// This cannot infer whether a reviewer really watched the MP4 or predict end viewers.
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=x=>typeof x==='string'?x.normalize('NFKC').toLowerCase().replaceAll('ё','е')
 .replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim():'';
const note=x=>canon(x).split(' ').filter(Boolean).length>=4;
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/i.test(x);
const frame=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const sameHash=(a,b)=>hash(a)&&hash(b)&&a.toLowerCase()===b.toLowerCase();
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);

function coversAll(ranges,count){
 if(!Array.isArray(ranges)||!ranges.length||!frame(count,1,Number.MAX_SAFE_INTEGER))return false;
 let next=0;
 for(const r of ranges){
  if(!record(r)||r.from!==next||!frame(r.through,next,count-1))return false;
  next=r.through+1;
 }
 return next===count;
}

export function reviewAnatomyDraft({maker,steps,videoSha256,totalFrames,report}={}){
 const issues=[];
 if(!canon(maker))issues.push('name the draft maker before assigning independent review');
 if(!hash(videoSha256))issues.push('an exact draft MP4 SHA-256 is required');
 if(!frame(totalFrames,3,Number.MAX_SAFE_INTEGER))issues.push('an exact decoded draft frame count is required');
 const planned=new Map();
 if(!Array.isArray(steps)||!steps.length)issues.push('the draft needs expected visual steps before review');
 else for(const [i,s] of steps.entries()){
  if(!record(s)||!key(s.id)||!canon(s.part)||!frame(s.from,0,totalFrames-3)||
   !frame(s.through,s.from+2,totalFrames-1)||planned.has(s.id)){
   issues.push('expected step '+(i+1)+' needs a unique ID, a focal part and at least three absolute frames in its window');
   continue;
  }
  planned.set(s.id,s);
 }
 if(!record(report)){
  issues.push('independent comprehension review pending; do not approve the draft');
  return issues;
 }
 if(report.version!==1)issues.push('independent comprehension report has an unsupported version');
 if(report.status!=='pass')issues.push(report.status==='fail'?'independent comprehension reviewer did not approve the draft':
  'independent comprehension review pending; do not approve the draft');
 if(!sameHash(report.videoSha256,videoSha256))
  issues.push('independent comprehension report is not bound to the exact MP4 SHA-256');
 const r=report.reviewer;
 if(!record(r)||!['human','model'].includes(r.kind)||r.independent!==true||!canon(r.name)||canon(r.name)===canon(maker))
  issues.push('name an independent expert reviewer (human or model) different from the maker');
 const p=report.playback;
 if(!record(p)||p.width!==360||p.height!==640||p.muted!==true||
  !['as-rendered','hidden'].includes(p.captions)||!coversAll(p.coverage,totalFrames)||!note(p.retelling))
  issues.push('review requires whole muted 360×640 playback, its contiguous absolute frame coverage and an independent retelling');
 const reported=new Set();
 if(!Array.isArray(report.steps)) issues.push('provide distinct independent observations for every expected visual step');
 for(const [i,s] of (Array.isArray(report.steps)?report.steps:[]).entries()){
  if(!record(s)||!planned.has(s.id)||reported.has(s.id)){
   issues.push('expert observation '+(i+1)+' must identify a unique expected step');
   continue;
  }
  reported.add(s.id);
  const a=planned.get(s.id),b=s.before,c=s.action,d=s.result;
  if(canon(s.part)!==canon(a.part))
   issues.push(a.id+': identify the expected focal part in the viewed draft');
  if(s.clarity!=='clear'||s.captionOnly!==false)
   issues.push(a.id+': unclear or caption-only; the subject action and result must be visible without narration');
  if(!frame(b?.frame,a.from,a.through-2)||!frame(c?.frame,b?.frame+1,a.through-1)||
   !frame(d?.frame,c?.frame+1,a.through)||
   ![b,c,d].every(x=>note(x?.observed))||new Set([b,c,d].map(x=>canon(x?.observed))).size!==3)
   issues.push(a.id+': give distinct before/action/result observations on ordered absolute frames inside the step');
  if(!note(s.causalChange)||!note(s.consequence)||canon(s.causalChange)===canon(s.consequence))
   issues.push(a.id+': explain what the action changes and the distinct visible consequence');
 }
 for(const id of planned.keys())if(!reported.has(id))issues.push(id+': independent step observation missing');
 return issues;
}
