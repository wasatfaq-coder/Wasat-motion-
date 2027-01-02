const list=x=>Array.isArray(x)?x:[];
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=x=>typeof x==='string'?x.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').trim():'';
const note=x=>{
 const words=canon(x).split(' ').filter(Boolean);
 return words.length>=4 && new Set(words).size>=3;
};
// A limit, a visual cue and the concept serve different purposes. A single
// repeated sentence is not evidence for all three, even with new punctuation.
const distinct=(...roles)=>new Set(roles.map(canon)).size===roles.length;
const frame=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const displayOnly=new Set(['camera','pan','zoom','cut','caption','label','camera-only','glow','highlight']);
const eventKinds=new Set(['change','selection','transfer','reveal','transform','result']);
const meaningfulLayers=new Set(['object','character','mechanism','diagram','map','graph']);

/** Editorial check, not a classifier. It requires authored removal counterfactuals
 * and observations from the independent review linked to the actual release. */
export function checkMetaphorMotion(register,timeline,review,add){
 const fail=(label,msg)=>add('error',`anatomy metaphor motion: ${label} — ${msg}`);
 for(const shot of list(timeline?.scenes)){
  const design=register?.scenes?.[shot.id];
  const scene=register?.eventDirection?.scenes?.[shot.id];
  const presentation=scene?.presentation;
  const plan=scene?.metaphorMotion;
  const needed=plan!=null||design?.mode==='mechanism'||presentation?.kind==='abstract'||presentation?.format==='mapped-metaphor'||presentation?.kind==='mechanism'||
    (presentation?.kind==='combined'&&list(presentation?.approaches).some(x=>x==='metaphor'||x==='mechanism'))||
    presentation?.metaphor!=null||register?.mechanisms?.[design?.mechanism]?.depiction==='analogy';
  if(!needed)continue;
  const rr=list(review?.scenes).filter(r=>r?.id===shot.id);
  const observed=rr[0]?.metaphorMotion;
  if(!note(plan?.concept)||!note(plan?.limit)||canon(plan.concept)===canon(plan.limit)||
     !note(plan.reuseCue)||!distinct(plan.concept,plan.limit,plan.reuseCue)||!list(plan.parts).length){
   fail(shot.id,'map an essential visible object to the concept, name a cue that survives across views, and say where the analogy stops');continue;
  }
  const ids=new Set(), traces=new Set();
  const registered=new Set(list(design?.visualLayers).filter(l=>meaningfulLayers.has(l?.kind)).map(l=>l.id));
  const reviewParts=new Map();
  for(const r of list(observed?.parts)){
   if(!key(r?.id)||reviewParts.has(r.id))fail(shot.id,'duplicate or missing reviewed part id');
   else reviewParts.set(r.id,r);
  }
  for(const p of plan.parts){
   const label=shot.id+'/'+(p?.id??'?');
   const e=list(scene?.events).find(b=>b?.id===p?.event);
   const property=canon(e?.change?.property).replace(/ +/g,'-');
   const tied=e?.change?.anchor===p?.id||list(e?.physicalMotion?.parts).some(x=>x?.layer===p?.layer&&x?.part===p?.id);
   if(!key(p?.id)||ids.has(p.id)||!registered.has(p.layer)||!eventKinds.has(e?.kind)||
      !property||displayOnly.has(property)||!tied||!note(e?.action)||!note(e.result)||
      canon(e.action)===canon(e.result)||!note(p.job)||!note(p.without)||
      !distinct(p.without,e.action,e.result)||canon(p.job)===canon(p.without)||!frame(e.frame,0,shot.durationInFrames-1)||
      !frame(e.resultFrame,e.frame+1,shot.durationInFrames-1)){
    fail(label,'use a registered part to do something visible; specify the lost causal step without it. Labels, icons, camera and highlights alone do not count');continue;
   }
   ids.add(p.id);
   const r=reviewParts.get(p.id);reviewParts.delete(p.id);
   const trace=canon(r?.actionSeen)+' / '+canon(r?.effectSeen);
   if(!r||r.event!==p.event||r.layer!==p.layer||r.essential!==true||r.onlyLabel!==false||
      !frame(r.before,shot.from,shot.from+e.frame)||!frame(r.changed,shot.from+e.frame,shot.from+e.resultFrame-1)||
      !frame(r.after,shot.from+e.resultFrame,shot.from+shot.durationInFrames-1)||r.before>=r.changed||
      !note(r.actionSeen)||!note(r.effectSeen)||canon(r.actionSeen)===canon(r.effectSeen)||traces.has(trace)||
      !note(r.lostWithoutPart)||!note(r.identitySeen)||
      !distinct(r.lostWithoutPart,r.effectSeen,r.identitySeen))
    fail(label,'independent exact-video review must locate before/action/result, recognize the same detail and explain what its removal would lose');
   else traces.add(trace);
  }
  if(reviewParts.size)fail(shot.id,'review mentions unplanned essential parts');
  if(rr.length!==1||observed?.mutedPhone!==true||observed?.subtitlesCanStay!==true||observed?.limitClear!==true||
     !note(observed.retelling)||!note(observed.sameCue)||!distinct(observed.retelling,observed.sameCue)||observed.labelsCarryMeaningAlone!==false)
   fail(shot.id,'retell the observed cause and consequence at phone size without sound; subtitles can help but cannot replace the visual story');
 }
}
