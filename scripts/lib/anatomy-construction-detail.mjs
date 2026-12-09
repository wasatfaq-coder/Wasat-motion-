const rows=x=>Array.isArray(x)?x:[];
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const partName=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_.-]*$/.test(x);
const norm=x=>String(x??'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const note=x=>norm(x).split(' ').filter(Boolean).length>=4;
const volumes=new Set(['object','character','mechanism']);
const mounts=new Set(['base','seated','fixed','grip','hinge','slide','mesh','drive','surface']);
const formChecks={
 thread:['continuousHelix','axisAligned','riseReadable'],
 handle:['axisAligned','endConnectionVisible','gripDistinctFromLever'],
 gear:['toothContactVisible','axisAligned'],
 hinge:['axisAligned','jointVisible'],
 guide:['guidedTravel','jointVisible'],
 optic:['supportVisible','trueAttachment'],
 other:[],
};
const idOf=x=>x?.layer+'/'+x?.part;
const changed=(a,b)=>note(a)&&note(b)&&norm(a)!==norm(b);
const reviewFrame=(r,lo,hi)=>Number.isSafeInteger(r?.frame)&&r.frame>=lo&&r.frame<=hi&&note(r.observed);
const expectedForm=d=>{
 const names=[d.part,...rows(d.modelParts)].filter(x=>typeof x==='string');
 if(names.some(n=>/^(?:lead-screw|spindle-thread|helical-thread|thread-profile|thread)(?:\.\d+)?$/.test(n)))return 'thread';
 if(names.some(n=>/^(?:crank|handle|handgrip|crank-arm|crank-handle)(?:\.\d+)?$/.test(n)))return 'handle';
 if(d.mount.relation==='mesh')return 'gear';
 if(d.mount.relation==='hinge')return 'hinge';
 return null;
};

function plans(register,timeline,fail,lookup){
 const result=new Map(),scenes=rows(timeline?.scenes);
 for(const [index,shot] of scenes.entries()){
  const design=register?.scenes?.[shot.id],p=design?.constructionDetail;
  const here=(msg)=>fail(shot.id,msg);
  const layerKinds=new Map(rows(design?.visualLayers).filter(v=>volumes.has(v?.kind)).map(v=>[v.id,v.kind]));
  const layerIds=new Set(layerKinds.keys());
  const eventScene=register?.eventDirection?.scenes?.[shot.id];
  const events=new Map(rows(eventScene?.events).map(e=>[e.id,e]));
  const analogy=design?.mode==='mechanism'||eventScene?.metaphorMotion!=null||eventScene?.presentation?.metaphor!=null||
   eventScene?.presentation?.format==='mapped-metaphor'||register?.mechanisms?.[design?.mechanism]?.depiction==='analogy';
  if(p?.version!==1||!Array.isArray(p.parts)){
   here('inventory each visible constructed detail; an empty or missing plan is not a pass');continue;
  }
  const hand=p.handoff;
  if(!['new','same','remount'].includes(hand?.kind)||!note(hand?.why)
     ||(index===0 ? hand?.kind!=='new'||hand?.from!=null : hand?.from!==scenes[index-1].id)){
   here('describe the visual handoff from the previous shot, including deliberate remounts');
  }
  if(analogy&&!changed(p.concept,p.limit))
   here('explain what the invented metaphor represents and where the analogy stops');
  const parts=new Map(),covered=new Set(),bindings=new Set();
  for(const d of p.parts){
   const id=idOf(d), label=shot.id+'/'+id;
   const mount=d?.mount, checkable=Object.hasOwn(formChecks,d?.form??'');
   if(!layerIds.has(d?.layer)||!key(d?.part)||parts.has(id)||!checkable||
     !note(d?.purpose)||!note(d?.geometry)||!mounts.has(mount?.relation)||!note(mount?.constraint)){
    fail(label,'name a unique physical layer/part, its form, purpose, support and actual constraint');continue;
   }
   if(!Array.isArray(d.modelParts)||d.modelParts.some(n=>!partName(n)||bindings.has(d.layer+'/'+n))
     ||new Set(d.modelParts).size!==d.modelParts.length||(!d.modelParts.length&&d.dynamic!==true))
    fail(label,'bind each model part once; genuinely moving geometry needs an explicit dynamic binding');
   const expected=expectedForm(d);
   if(expected&&d.form!==expected)fail(label,`the named shape needs its specialized ${expected} checks; generic detail is not enough`);
   for(const name of rows(d.modelParts))bindings.add(d.layer+'/'+name);
   if(d.dynamic===true&&(!events.has(d.event)||!changed(d.before,d.after)||!note(d.motion)))
    fail(label,'working detail needs a real timed event and different visible before/after states');
   if(d.dynamic!==true&&d.event!=null)fail(label,'a part with a motion event cannot be passed as static');
   if(analogy&&(!note(d.mapping)||!changed(d.purpose,d.without)))
    fail(label,'state what this detail means in the metaphor and what its removal would lose');
   parts.set(id,d);covered.add(d.layer);
  }
  if(!layerIds.size){
   if(p.parts.length||!note(p.flatReason))here('justify the genuinely flat scene; do not hide built solids as graphics');
  }else if([...layerIds].some(id=>!covered.has(id))){
   here('every registered visible volume needs a detail inventory; none can be left unchecked');
  }
  for(const [id,d] of parts){
   const target=d.mount.target;
   if(d.mount.relation==='base'){
    if(target!=null||d.dynamic===true)fail(shot.id+'/'+id,'only genuinely supported fixed parts can be roots');
   }else if(!parts.has(target)||target===id){
    fail(shot.id+'/'+id,'mount or contact must point to a different registered part');
   }
   const seen=new Set([id]);let next=d;
   while(next?.mount.relation!=='base'&&parts.has(next?.mount.target)){
    if(seen.has(next.mount.target)){fail(shot.id+'/'+id,'cyclic supports do not explain where the part is held');break;}
    seen.add(next.mount.target);next=parts.get(next.mount.target);
   }
  }
  for(const e of events.values()){
   for(const part of rows(e.physicalMotion?.parts)){
    const d=parts.get(idOf(part));
    if(!d||(!rows(d.modelParts).length&&d.event!==e.id))
     fail(shot.id+'/'+e.id,'binding missing for physical-motion part '+idOf(part));
   }
   if(rows(e.physicalMotion?.parts).length&&!rows(p.parts).some(d=>d.dynamic===true&&d.event===e.id))
    fail(shot.id+'/'+e.id,'identify the moving detail responsible for this event');
  }
  if(Array.isArray(hand?.carry)&&new Set(hand.carry.map(x=>x?.from+'>'+x?.to)).size!==hand.carry.length)
   here('the same carried detail was listed twice');
  if(hand?.kind==='same'||hand?.kind==='remount'){
   const previous=result.get(hand.from)?.parts;
   if(!rows(hand.carry).length||rows(hand.carry).some(c=>!previous?.has(c?.from)||!parts.has(c?.to)||!note(c?.cue)))
    here('bind carried detail identities on both sides and name what stays recognizable');
  }
  if(hand?.kind==='new'&&hand.from!=null&&[...parts.keys()].some(id=>result.get(hand.from)?.parts.has(id)))
   here('a repeated physical identity needs a carried or deliberately remounted handoff, not a new-object exemption');
  if(typeof lookup==='function'){
   for(const layer of layerIds){
    const actual=lookup(shot.id,layer);
    if(!actual){
     if(layerKinds.get(layer)!=='character')fail(shot.id+'/'+layer,'no actual assembly inventory was loaded');
     continue; // Characters use their separate posed-geometry gate.
    }
    const omitted=rows(p.hidden).filter(d=>d?.layer===layer);
    const hidden=new Set();
    for(const d of omitted){
     if(!actual.has(d?.name)||!note(d?.why)||hidden.has(d?.name)||bindings.has(layer+'/'+d?.name))
      fail(shot.id+'/'+layer,'hidden geometry must be named once with a real visibility reason');
     hidden.add(d.name);
    }
    for(const name of actual)if(!bindings.has(layer+'/'+name)&&!hidden.has(name))
     fail(shot.id+'/'+layer,'modeled detail not covered: '+name);
    for(const d of parts.values())if(d.layer===layer)for(const name of rows(d.modelParts))
     if(!actual.has(name))fail(shot.id+'/'+layer,'declared detail does not exist in render assembly: '+name);
   }
  }
  result.set(shot.id,{shot,p,parts,analogy});
 }
 return result;
}

/** Source preflight. Existing pitch/geometry solvers are still run by the
 * normal audit; a plan is not a measurement and cannot approve a release. */
export function checkConstructionDetailPlan(register,timeline,add,{lookup}={}){
 plans(register,timeline,(id,msg)=>add('error','construction detail: '+id+' — '+msg),lookup);
}

/** Exact final MP4, every scene and every frame. Human/model observations are
 * checked for coverage and consistency, not treated as an automatic visual classifier. */
export function checkConstructionDetailReview(register,timeline,packet,sha,add){
 const fail=(id,msg)=>add('error','construction detail: '+id+' — '+msg);
 const plan=plans(register,timeline,fail);
 if(!/^[a-f0-9]{64}$/i.test(sha??'')||packet?.sha256!==sha||packet?.version!==1||
   packet?.status!=='pass'||packet?.reviewer?.independent!==true||!String(packet?.reviewer?.name??'').trim()||
   !['model','human'].includes(packet?.reviewer?.kind)||packet?.phoneWidth!==360||packet?.phoneHeight!==640||
   !Array.isArray(packet?.scenes)||!Array.isArray(packet?.openFindings)||packet.openFindings.length){
  fail('export','exact MP4 hash, independently reviewed 360×640 and zero open findings required');return;
 }
 const seen=new Set();
 for(const r of packet.scenes){
  const design=plan.get(r?.id), label=r?.id??'?';
  if(!design||seen.has(label)){fail(label,'unknown or duplicated review scene');continue;}
  seen.add(label);
  const {shot,p,parts,analogy}=design,lo=shot.from,hi=lo+shot.durationInFrames-1;
  if(r.reviewFrom!==lo||r.reviewThrough!==hi||r.framesReviewed!==shot.durationInFrames||
     !note(r.observation)||!Array.isArray(r.parts)||!Array.isArray(r.hidden))
   fail(label,'check every frame in the exact timed scene and give a specific observation');
  if(!parts.size&&(r.noBuiltVolume!==true||!note(r.flatEvidence)))fail(label,'independently confirm the scene actually contains no built volume');
  const covered=new Set();
  for(const pr of rows(r.parts)){
   const id=idOf(pr),d=parts.get(id),at=label+'/'+id;
   if(!d||covered.has(id)){fail(at,'unplanned or duplicate reviewed detail');continue;}
   covered.add(id);
   const flags=formChecks[d.form];
   if(pr.mountTarget!==(d.mount.target??null)||pr.mountRelation!==d.mount.relation||
     pr.formReadable!==true||pr.supportReadable!==true||pr.noFalseGap!==true||pr.noUnintendedPenetration!==true||
     !flags.every(k=>pr[k]===true)||!reviewFrame(pr.close,lo,hi)||!note(pr.connectionSeen))
    fail(at,'show the actual shape and interface in a close frame, with an explicit contact, alignment or clearance observation');
   if(d.dynamic===true&&(!reviewFrame(pr.before,lo,hi)||!reviewFrame(pr.action,lo,hi)||!reviewFrame(pr.after,lo,hi)||
     !(pr.before.frame<pr.action.frame&&pr.action.frame<pr.after.frame)||
     !changed(pr.action.observed,pr.after.observed)||pr.motionPhysicallyConsistent!==true))
    fail(at,'give separate before/action/result frames from the watched motion, not one still');
   if(analogy&&(!note(pr.meaningSeen)||!note(pr.whatRemovalLoses)))fail(at,'show how this detail contributes to the metaphor');
  }
  for(const id of parts.keys())if(!covered.has(id))fail(label+'/'+id,'detail not independently reviewed');
  const hidden=rows(p.hidden);
  if(rows(r.hidden).length!==hidden.length||hidden.some(d=>
    rows(r.hidden).filter(n=>n?.layer===d?.layer&&n?.name===d?.name&&n?.notVisible===true&&note(n?.observed)).length!==1))
    fail(label,'independently confirm any geometry excluded as hidden');
  if((p.handoff?.kind==='same'||p.handoff?.kind==='remount')&&
    (!note(r.handoffSeen)||r.handoffMatches!==true))
    fail(label,'verify the carried part or visible remount across the actual cut');
  if(analogy&&(r.mutedCauseReadable!==true||r.analogyLimitClear!==true||!note(r.retelling)))
    fail(label,'retell the cause and result without sound and confirm the invented mechanism does not mislead');
 }
 for(const id of plan.keys())if(!seen.has(id))fail(id,'scene omitted from exact-video construction review');
}
