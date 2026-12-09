const list=x=>Array.isArray(x)?x:[];
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=x=>typeof x==='string'?x.normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim():'';
const text=x=>canon(x).length>0;
const observation=x=>canon(x).split(' ').filter(Boolean).length>=4;
const inFrames=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const seconds=x=>Number.isFinite(x)&&x>=0;
const active=reg=>reg?.eventDirection?.referenceGate?.enabled===true;
const scene=(reg,id)=>reg?.eventDirection?.scenes?.[id];
const sha=/^[a-f0-9]{64}$/i;
const cameraEffect=new Set(['camera','pan','zoom','cut','caption','camera-only']);
const eventKinds=new Set(['change','selection','transfer','reveal','transform','result']);
const beatKinds=new Set(['change','hold','reprise','pause']);
const modes=new Set(['voiced','silent']);
const releaseVerdicts=new Set(['meets','exceeds']);
const allVerdicts=new Set([...releaseVerdicts,'below','unverified']);
export const referenceAxes=['question-timing','active-objects','detail-and-staging','phone-legibility','word-action','visible-result'];

function timeline(tl,fail){
  const shots=list(tl?.scenes),ids=new Set();
  let end=0;
  if(!Number.isFinite(tl?.fps)||tl.fps<=0){fail('a positive timeline fps is required');return null;}
  for(const s of shots){
    if(!key(s?.id)||ids.has(s.id)||s.from!==end||!Number.isSafeInteger(s.durationInFrames)||s.durationInFrames<1){
      fail('timeline scenes must have unique ids and contiguous positive frame ranges starting at zero');return null;
    }
    ids.add(s.id);
    end+=s.durationInFrames;
    if(!Number.isSafeInteger(end)){fail('timeline frame range is invalid');return null;}
  }
  if(tl.totalFrames!=null&&tl.totalFrames!==end){fail('timeline coverage disagrees with totalFrames');return null;}
  return {shots,end};
}
function url(x){
  if(typeof x!=='string')return false;
  try {const u=new URL(x);return u.protocol==='https:'&&u.hostname.includes('.')&&!u.username&&!u.password;}
  catch{return false;}
}

// Each change has one editorial purpose. A replay, hold or pause never substitutes for a newly narrated claim.
export function checkAnatomyReferencePlan(reg,tl,add){
  if(!active(reg)||!list(tl?.scenes).length)return;
  const fail=m=>add('error','anatomy reference plan: '+m);
  const t=timeline(tl,fail);
  if(!t)return;
  const fps=tl.fps,p=reg.eventDirection.referenceGate;
  if(!modes.has(p.mode)||!text(p.maker)){fail('declare a voiced/silent plan and the maker identity');return;}
  if(reg?.eventDirection?.required!==true||reg?.anatomyStyle?.required!==true)
    fail('enable event direction and the Anatomy export review for exact SHA evidence');
  if(reg?.eventDirection?.trackSync?.enabled===true&&reg.eventDirection.trackSync.mode!==p.mode)
    fail('voiced/silent mode must agree with the speech sync plan');
  const references=new Set(),sources=new Set(),axes=new Set();
  for(const r of list(p.references)){
    if(!key(r?.id)||!url(r.url)||references.has(r.id)||sources.has(r.url)){
      fail('reference needs a unique id and a usable HTTPS video URL');continue;
    }
    references.add(r.id);sources.add(r.url);
  }
  if(!references.size)fail('at least one user reference is required');
  for(const target of list(p.targets)){
    if(!referenceAxes.includes(target?.axis)||axes.has(target.axis)||!references.has(target.reference)||
      !seconds(target.seconds)||!observation(target.standard)){
      fail('each axis needs a unique target and a concrete, timecoded reference example');continue;
    }
    axes.add(target.axis);
  }
  for(const a of referenceAxes)if(!axes.has(a))fail('missing comparison axis '+a);
  const known=new Map();
  let clauses=0,nonchange=0,changes=0;
  for(const s of t.shots){
    const sc=scene(reg,s.id),events=list(sc?.events),usedEvents=new Set();
    let next=0;
    for(const b of list(sc?.referenceBeats)){
      const label=s.id+'/'+(b?.id??'?');
      if(!key(b?.id)||known.has(b.id)||!beatKinds.has(b.kind)){fail(label+' requires a unique beat id and a supported beat kind');continue;}
      if(b.from!==next||!inFrames(b.through,b.from,s.durationInFrames-1)){
        fail(label+' must cover the next contiguous range; no uncovered or overlapping clause windows');continue;
      }
      next=b.through+1;
      const duration=next-b.from,hasClause=text(b.clause);
      if(b.clause!=null&&!hasClause)fail(label+' needs actual clause text or no clause field');
      if(hasClause)clauses++;
      if(p.mode==='silent'&&hasClause)fail(label+' is silent; do not invent a spoken clause');
      if(b.kind==='change'){
        nonchange=0;changes++;
        const e=events.find(e=>e?.id===b.event);
        if(!key(b.event)||usedEvents.has(b.event)||!eventKinds.has(e?.kind)||
           cameraEffect.has(e?.change?.property)||!inFrames(e?.frame,b.from,b.through-1)||!inFrames(e?.resultFrame,e.frame+1,b.through))
          fail(label+' must show its own named action and result, not a cut, caption or camera move alone');
        usedEvents.add(b.event);
        if(!text(b.before)||!text(b.after)||canon(b.before)===canon(b.after))
          fail(label+' needs distinct visible before and after states');
      }else{
        nonchange+=duration;
        if(!observation(b.reason)||b.event!=null||b.before!=null||b.after!=null)
          fail(label+' needs an explicit editorial reason and cannot claim a new visual action');
        if(b.kind==='pause'){
          if(duration>Math.ceil(fps*.8)||hasClause||b.refersTo!=null)
            fail(label+' must be at most 0.8 s, with no narrated clause or pretend event');
        }else if(duration>Math.ceil(fps*1.6)||known.get(b.refersTo)?.kind!=='change'){
          fail(label+' must last at most 1.6 s and refer to an earlier concrete change');
        }
        if(nonchange>Math.ceil(fps*3.5))fail(label+' stacks exceptions for over 3.5 s without a new visual state');
      }
      known.set(b.id,b);
    }
    if(next!==s.durationInFrames)fail(s.id+' must account for every frame through the last clause, hold or pause');
  }
  if(!changes)fail('show at least one concrete visual state change');
  if(p.mode==='voiced'&&!clauses)fail('a voiced video needs its spoken clauses in the beat coverage');
}

const proof=(p,lo,hi)=>inFrames(p?.frame,lo,hi)&&text(p?.evidence);
function contiguous(ranges,end){
  let next=0;
  for(const r of list(ranges)){
    if(r?.from!==next||!inFrames(r?.through,next,end-1))return false;
    next=r.through+1;
  }
  return end>0&&next===end;
}
function assertIssues(g,fail,strict){
  if(!Array.isArray(g?.unmappedClauses)||g.unmappedClauses.length)
    fail('independent full listening must identify every clause; unresolved unmapped clauses block release');
  if(!Array.isArray(g?.findings)){fail('an explicit findings list is required');return;}
  for(const f of g.findings){
    if(!['blocker','major','minor'].includes(f?.severity)||!['open','resolved'].includes(f?.status)||!observation(f?.finding))
      fail('each finding needs a severity, status and concrete description');
    else if(f.status==='open'&&(strict||f.severity!=='minor'))fail('open '+f.severity+': '+f.finding);
  }
}

/** Structural proof only: the existing export gate separately compares report.sha256 to the exact MP4 bytes. */
export function checkAnatomyReferenceReview(reg,tl,report,add,{strict=false}={}){
  if(!active(reg))return;
  const fail=m=>add('error','anatomy reference review: '+m);
  const t=timeline(tl,fail);
  if(!t||!t.shots.length){fail('no complete timed export was available');return;}
  const p=reg.eventDirection.referenceGate,g=report?.referenceGate,voiced=p.mode==='voiced';
  const sounded=voiced||tl.hasAudio===true;
  if(!modes.has(p.mode)){fail('a reviewed export needs an explicit voiced or silent mode');return;}
  const reviewer=report?.reviewer;
  if(!sha.test(report?.sha256??'')||!text(reviewer?.name)||!text(p.maker)||canon(reviewer.name)===canon(p.maker)||
     reviewer.independent!==true||!['human','model'].includes(reviewer.kind))
    fail('the exact export SHA256 and a named independent reviewer different from the maker are mandatory');
  if(g?.coldMuteFirst!==true||g.fullPlayback!==true||g.width!==360||g.height!==640||
     g.decodedFrames!==t.end||!contiguous(g.playback,t.end)||!observation(g.retelling))
    fail('watch the entire exact export uninterrupted at 360×640, muted before reading the script; no stills-only review');
  if(g?.soundReviewed!==sounded||g?.voicePresent!==voiced||
     (sounded?!contiguous(g?.soundPlayback,t.end):list(g?.soundPlayback).length>0))
    fail('confirm whether narration exists and cover the entire sounded playback whenever the export has audio');
  if(g?.original?.palette!==true||g.original.assets!==true||!observation(g.original.evidence))
    fail('preserve the user palette and original assets; comparable staging is not copying');
  assertIssues(g,fail,strict);
  const targets=new Map(list(p.targets).map(x=>[x?.axis,x]));
  const compared=new Set();
  for(const a of list(g?.axes)){
    const target=targets.get(a?.axis);
    if(!target||!referenceAxes.includes(a.axis)||compared.has(a.axis)||a.reference!==target.reference||
       !seconds(a.seconds)||Math.abs(a.seconds-target.seconds)>.15||!inFrames(a.frame,0,t.end-1)||
       !observation(a.comparison)||!allVerdicts.has(a.verdict)){
      fail('every axis needs its fixed reference example, exact export frame, concrete comparison and verdict');continue;
    }
    compared.add(a.axis);
    if(!releaseVerdicts.has(a.verdict))fail(a.axis+' is '+a.verdict+'; a short sample cannot stand in for the missing evidence');
  }
  for(const axis of referenceAxes)if(!compared.has(axis))fail('unreviewed comparison axis '+axis);
  const sceneMap=new Map(t.shots.map(s=>[s.id,s])),seenScenes=new Set();
  let heard=0;
  for(const r of list(report?.scenes)){
    const s=sceneMap.get(r?.id);
    if(!s||seenScenes.has(r.id)){fail((r?.id??'?')+' is an unknown or duplicate scene review');continue;}
    seenScenes.add(r.id);
    const sc=scene(reg,r.id),seenBeats=new Set();
    const planned=new Map(list(sc?.referenceBeats).map(b=>[b?.id,b]));
    for(const b of list(r.referenceBeats)){
      const label=r.id+'/'+(b?.id??'?'),q=planned.get(b?.id);
      if(!q||seenBeats.has(b.id)){fail(label+' is an unknown or duplicate beat review');continue;}
      seenBeats.add(b.id);
      if(!observation(b.observed))fail(label+' needs an independent concrete observation of the visuals');
      const lo=s.from+q.from,hi=s.from+q.through;
      if(q.clause!=null){
        if(!voiced||canon(b.heardClause)!==canon(q.clause)||!inFrames(b.heardFrom,lo,hi)||!inFrames(b.heardThrough,b.heardFrom,hi))
          fail(label+' did not timecode the entire heard clause inside its planned beat');
        else heard++;
      }else if([b.heardClause,b.heardFrom,b.heardThrough,b.heardAnchorFrame].some(x=>x!=null))
        fail(label+' heard an unplanned clause; add it, then review again');
      if(q.kind==='change'){
        const e=list(sc?.events).find(e=>e?.id===q.event);
        const first=s.from+e?.frame,result=s.from+e?.resultFrame;
        const evidence=new Set([b.before,b.change,b.after].map(p=>canon(p?.evidence)));
        if(evidence.size!==3||b.stateChanged!==true||b.cameraOnly!==false||!proof(b.before,Math.max(0,lo-Math.floor(tl.fps*.35)),first-1)||
           !proof(b.change,first,result-1)||!proof(b.after,result,hi))
          fail(label+' needs ordered before/change/after frame proof for a real state change, not camera movement only');
        if(q.clause!=null&&!inFrames(b.heardAnchorFrame,Math.max(b.heardFrom,first-Math.floor(tl.fps*.35)),Math.min(b.heardThrough,result+Math.floor(tl.fps*.25))))
          fail(label+' needs the heard semantic anchor timed to its own visible action/result');
      }else if(b.exceptionVerified!==true||b.noNewClaim!==true||!inFrames(b.evidenceFrame,lo,hi)){
        fail(label+' needs the timecoded independent reason why this hold, reprise or pause does not hide a new clause');
      }
    }
    for(const k of planned.keys())if(!seenBeats.has(k))fail(r.id+'/'+k+' is an unreviewed beat, even if another beat in the scene passed');
  }
  for(const s of t.shots)if(!seenScenes.has(s.id))fail(s.id+' was not fully reviewed');
  if(g?.heardClauseCount!==heard||(voiced&&heard===0))fail('reviewer’s independently counted spoken clauses must equal the individually verified clauses');
}
