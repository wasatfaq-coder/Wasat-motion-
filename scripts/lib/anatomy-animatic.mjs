import {createHash} from 'node:crypto';

const version=1;
const list=x=>Array.isArray(x)?x:[];
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=x=>typeof x==='string'?x.normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim():'';
const note=x=>canon(x).split(' ').filter(Boolean).length>=4;
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/i.test(x);
const frames=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const sameHash=(a,b)=>hash(a)&&hash(b)&&a.toLowerCase()===b.toLowerCase();
const has=(o,keys)=>keys.some(k=>o?.[k]!=null);
const spoken=['heardClause','heardFrom','heardThrough','heardAnchorFrame','cuePhase'];
const modes=new Set(['voiced','silent']);
const beatKinds=new Set(['change','hold','reprise','pause']);
const actionKinds=new Set(['change','selection','transfer','reveal','transform','result']);
const notAction=new Set(['camera','pan','zoom','cut','caption','camera-only']);
const requiresFirstLook=direction=>direction?.animatic?.firstLookRequired===true;

function stable(x){
  if(x==null)return 'null';
  if(Array.isArray(x))return '['+x.map(stable).join(',')+']';
  if(typeof x==='object')return '{'+Object.keys(x).sort().filter(k=>x[k]!==undefined)
    .map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';
  return JSON.stringify(x);
}

/** Fingerprint the early timing and story plan, not fields that only describe later surface polish. */
export function anatomyAnimaticPlanFingerprint(reg,tl){
  const direction=reg?.eventDirection??{};
  const clip={
    schema:version,
    fps:tl?.fps,
    totalFrames:tl?.totalFrames,
    ...(reg?.productionFlowVersion===1?{audioMode:tl?.audioMode,hasAudio:tl?.hasAudio}:{}),
    mode:direction.referenceGate?.mode,
    maker:direction.referenceGate?.maker,
    chain:direction.questionChain,
    series:direction.storySeries,
    track:direction.trackSync,
    rules:direction.animatic,
    scenes:list(tl?.scenes).map(s=>{
      const sc=direction.scenes?.[s?.id];
      return {
        id:s?.id,from:s?.from,durationInFrames:s?.durationInFrames,
        ...(reg?.productionFlowVersion===1?{
          narration:{asset:s?.audio??null,sha256:s?.inputAudioSha256??null,start:s?.voiceStartFrame??null,
            duration:s?.audioDurationInFrames??null,segments:s?.audioSegments??[]},effects:s?.sfx??[],
        }:{}),
        bridge:sc?.bridge,events:sc?.events,referenceBeats:sc?.referenceBeats,speechCues:sc?.speechCues,
        ...(requiresFirstLook(direction)?{firstLook:{subject:sc?.focalSubject,event:sc?.directorCard?.event}}:{}),
      };
    }),
  };
  return createHash('sha256').update(stable(clip)).digest('hex');
}

const stamp=(f,fps)=>{
  const t=f/fps,min=Math.floor(t/60);
  return min+':'+(t-min*60).toFixed(3).padStart(6,'0');
};
const range=(lo,hi,fps)=>stamp(lo,fps)+'–'+stamp(hi,fps)+' · f'+lo+'–'+hi;
const contiguous=(xs,n)=>{
  let next=0;
  for(const x of list(xs)){
    if(x?.from!==next||!frames(x.through,next,n-1))return false;
    next=x.through+1;
  }
  return n>0&&next===n;
};
const explain={
  'text-only':'the caption tells the answer but the state does not; stage the physical or numerical change under the words',
  'camera-only':'the camera moves but no subject changes; show an action and the changed state rather than a new crop',
  'missing':'a claim has no visual answer; add the action and result, or rewrite/drop the claim',
  'unverified':'the evidence is not verification; replay the exact draft and record what happens',
};

export function describeAnatomyAnimaticPlan(reg,tl){
  const fail=[];
  const issue=m=>fail.push(m);
  const direction=reg?.eventDirection;
  const mode=direction?.referenceGate?.mode;
  const fps=tl?.fps,scenes=[],sceneIds=new Set(),beatIds=new Set();
  let end=0;
  if(direction?.referenceGate?.enabled!==true||!modes.has(mode)||!canon(direction?.referenceGate?.maker))
    issue('enable the reference beat plan and declare the narration mode and maker');
  if(!Number.isFinite(fps)||fps<=0)issue('timeline fps must be positive');
  for(const s of list(tl?.scenes)){
    if(!key(s?.id)||sceneIds.has(s.id)||s.from!==end||!Number.isSafeInteger(s.durationInFrames)||s.durationInFrames<1){
      issue('scene ranges must be contiguous, positive and uniquely named');continue;
    }
    const sceneStart=end;
    end+=s.durationInFrames;
    if(!Number.isSafeInteger(end)){issue('timeline frame count is not measurable');break;}
    sceneIds.add(s.id);
    const sc=direction?.scenes?.[s.id],beats=[];
    let next=0;
    for(const b of list(sc?.referenceBeats)){
      const label=s.id+'/'+(b?.id??'?');
      if(!key(b?.id)||beatIds.has(b.id)||!beatKinds.has(b.kind)||b.from!==next||!frames(b.through,next,s.durationInFrames-1)){
        issue(label+' needs a unique beat occupying the next contiguous frame range');continue;
      }
      beatIds.add(b.id);next=b.through+1;
      const e=list(sc?.events).find(e=>e?.id===b.event);
      if(b.kind==='change'&&(!key(b.event)||!actionKinds.has(e?.kind)||notAction.has(e?.change?.property)||
        !frames(e?.frame,b.from,b.through-1)||!frames(e?.resultFrame,e.frame+1,b.through)||
        !canon(b.before)||!canon(b.after)||canon(b.before)===canon(b.after))){
        issue(label+' needs a linked action and ordered result, with a different before/after state');
      }
      if(b.clause!=null&&(!canon(b.clause)||mode==='silent'||b.kind==='pause'))
        issue(label+' must not hide a clause inside a pause or invent words in silent mode');
      beats.push({id:b.id,kind:b.kind,from:sceneStart+b.from,through:sceneStart+b.through,clause:b.clause??null,
        ...(b.kind==='change'?{event:b.event,action:e?.action??null,result:e?.result??null,before:b.before,after:b.after}:{}),
      });
    }
    if(next!==s.durationInFrames)issue(s.id+' missing planned beat coverage through the last frame');
    const focus=requiresFirstLook(direction);
    let firstLook;
    if(focus){
      const event=sc?.directorCard?.event,subject=sc?.focalSubject;
      const matching=beats.filter(b=>b.kind==='change'&&b.event===event);
      const action=list(sc?.events).find(e=>e?.id===event)?.frame;
      if(!canon(subject)||!key(event)||matching.length!==1||!frames(action,1,s.durationInFrames-1))
        issue(s.id+' needs one focalSubject and one directorCard event linked to exactly one change beat with a setup frame before it');
      else firstLook={subject,beat:matching[0].id,sceneFrom:sceneStart,plannedActionFrame:sceneStart+action};
    }
    scenes.push({id:s.id,beats,...(firstLook?{firstLook}:{})});
  }
  const clips=scenes.flatMap(x=>x.beats);
  if(!end||!scenes.length)issue('a playable timeline is needed for an animatic');
  if(tl?.totalFrames!=null&&tl.totalFrames!==end)issue('timeline totalFrames disagrees with the scene ranges');
  if(mode==='voiced'&&!clips.some(x=>x.clause!=null))issue('voiced animatic has no planned spoken clauses');
  if(!clips.some(x=>x.kind==='change'))issue('animatic plan has no meaningful changes');
  return {version,mode,fps,totalFrames:end,scenes,errors:fail};
}

/** This validates documentary evidence, not the contents of pixels or the sound of words. */
export function checkAnatomyAnimatic(reg,tl,report,add,options={}){
  if(reg?.eventDirection?.animatic?.required!==true)return;
  const fail=m=>add('error','anatomy animatic: '+m);
  const plan=describeAnatomyAnimaticPlan(reg,tl);
  if(plan.errors.length){plan.errors.forEach(fail);return;}
  const fps=plan.fps,n=plan.totalFrames,voiced=plan.mode==='voiced',draft=report?.draft;
  if(report?.version!==version||!sameHash(report?.planSha256,anatomyAnimaticPlanFingerprint(reg,tl)))
    fail('missing or stale draft-plan fingerprint; prepare and review an animatic for the current beats');
  if(report?.status!=='pass')fail('the early animatic has no passing review');
  if(!hash(draft?.sha256)||draft?.videoFrames!==n||!Number.isFinite(draft?.fps)||Math.abs(draft.fps-fps)>.001||
     typeof draft?.hasAudio!=='boolean'||(voiced&&draft.hasAudio!==true))
    fail('draft needs its exact SHA-256, full decoded frame count, planned fps and actual audio track for voiced mode');
  if(options.draftSha256!=null&&!sameHash(options.draftSha256,draft?.sha256))
    fail('reviewed animatic SHA-256 does not match the independently inspected draft');
  if(options.finalSha256!=null&&sameHash(options.finalSha256,draft?.sha256))
    fail('the final master cannot double as the early animatic');
  const reviewer=report?.reviewer,maker=reg?.eventDirection?.referenceGate?.maker;
  if(reviewer?.independent!==true||!['model','human'].includes(reviewer?.kind)||!canon(reviewer?.name)||canon(reviewer.name)===canon(maker))
    fail('name an independent reviewer who did not make the draft');
  const cold=report?.cold,sound=report?.sound;
  if(cold?.mutedFirst!==true||cold.width!==360||cold.height!==640||!note(cold.retelling)||!contiguous(cold.playback,n))
    fail('play the entire draft muted at 360×640 before reading the scenario and retell what the images show');
  if(sound?.actualNarration!==voiced||!Array.isArray(sound?.unmappedClauses)||sound.unmappedClauses.length)
    fail('verify actual narration vs silence and resolve every unplanned clause before final production');
  // If a file explicitly meant to be silent carries audio effects, listen end-to-end to rule out narration.
  if((voiced||draft?.hasAudio===true)?!contiguous(sound?.playback,n):list(sound?.playback).length>0)
    fail('listen through every frame of the real draft audio track, or record no audio playback for true mute');
  const scs=new Map(plan.scenes.map(s=>[s.id,s])),seenScenes=new Set();
  const hold=Math.ceil(fps*.35),late=Math.floor(fps*.35),early=Math.floor(fps*.25);
  for(const r of list(report?.scenes)){
    const s=scs.get(r?.id);
    if(!s||seenScenes.has(s.id)){fail((r?.id??'?')+' is an unknown or duplicate animatic scene');continue;}
    seenScenes.add(s.id);
    const beats=new Map(s.beats.map(b=>[b.id,b])),found=new Set();
    if(s.firstLook){
      const p=s.firstLook, proof=r.firstLook;
      const expected=beats.get(p.beat);
      const observed=list(r.beats).find(b=>b?.id===p.beat);
      if(proof?.recordedBeforePlan!==true||proof?.focusHeld!==true||proof?.distracted!==false||
         canon(proof?.subject)!==canon(p.subject)||!note(proof?.firstDetail)||!note(proof?.throughDetail)||
         !frames(observed?.actionFrame,Math.max(p.sceneFrom+1,expected.from),expected.through-1)||
         !frames(proof?.firstFrame,p.sceneFrom,Math.min(p.plannedActionFrame,observed.actionFrame)-1)||
         !frames(proof?.throughFrame,observed?.resultFrame,observed?.resultThrough))
        fail(s.id+' first-look focus — record which detail you first noticed before the action in the blind muted pass, then verify the same planned focal subject leads through the visible result without a competing detail stealing attention; restage or tone down secondary motion and review the new exact draft');
    }
    for(const b of list(r.beats)){
      const p=beats.get(b?.id);
      if(!p||found.has(p.id)){fail(s.id+'/'+(b?.id??'?')+' is an unknown or duplicate draft observation');continue;}
      found.add(p.id);
      const where=s.id+'/'+p.id+' @ '+range(p.from,p.through,fps);
      if(!note(b.observed))fail(where+' — give a concrete visual observation, not the transcript or verdict alone');
      if(b.visual!=='state-change'&&b.visual!=='hold')fail(where+' — '+(explain[b.visual]??explain.unverified));
      if(p.kind==='change'){
        if(b.visual!=='state-change'||!frames(b.actionFrame,p.from,p.through-1)||!frames(b.resultFrame,b.actionFrame+1,p.through)||
           !frames(b.resultThrough,b.resultFrame+hold,n-1))
          fail(where+' — mark an in-beat action, a different result, and the frame at which it has stayed visible for at least 0.35 s');
      }else if(b.visual!=='hold'||b.noNewClaim!==true||!frames(b.evidenceFrame,p.from,p.through)){
        fail(where+' — show a purposeful hold/pause/reprise without a new claim and give a frame for it');
      }
      if(p.clause!=null){
        const heard=canon(b.heardClause);
        const timed=frames(b.heardFrom,p.from,p.through)&&frames(b.heardThrough,b.heardFrom,p.through);
        if(!timed||!heard||heard!==canon(p.clause))fail(where+' — record the clause actually heard and its absolute frame window');
        if(heard&&voiced&&p.kind==='change'){
          const f=b.cuePhase==='action'?b.actionFrame:b.cuePhase==='result'?b.resultFrame:NaN;
          if(!frames(f,p.from,p.through)||!frames(b.heardAnchorFrame,b.heardFrom,b.heardThrough)){
            fail(where+' — point to the heard accent and say whether it anchors the action or the result');
          }else if(f-b.heardAnchorFrame>late){
            fail(where+' — visual '+b.cuePhase+' is late by '+((f-b.heardAnchorFrame)/fps).toFixed(3)+' s; move the change earlier or re-record the anchor');
          }else if(b.heardAnchorFrame-f>early){
            fail(where+' — visual '+b.cuePhase+' precedes the heard accent by '+((b.heardAnchorFrame-f)/fps).toFixed(3)+' s; hold the cue or retime the recording');
          }
        }else if(p.kind!=='change'&&has(b,['heardAnchorFrame','cuePhase'])){
          fail(where+' — do not assign a new action accent to a hold or replay');
        }
      }else if(has(b,spoken))fail(where+' — spoken evidence is not planned for this beat; map the real clause or mark true silence');
    }
    for(const p of s.beats)if(!found.has(p.id))fail(s.id+'/'+p.id+' @ '+range(p.from,p.through,fps)+' — unreviewed beat; view it on the draft before starting final art');
  }
  for(const s of plan.scenes)if(!seenScenes.has(s.id)){
    const lo=s.beats[0]?.from??0,hi=s.beats.at(-1)?.through??lo;
    fail(s.id+' @ '+range(lo,hi,fps)+' — no animatic evidence for this scene');
  }
}
