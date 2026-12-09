const list=x=>Array.isArray(x)?x:[];
const words=x=>typeof x==='string'?x.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu)??[]:[];
const signature=x=>words(x).join(' ');
const note=x=>words(x).length>=4;
const frame=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const phases=['prepare','effort','settle'];

// Pose/contact constraints cannot decide whether weight and joint timing look
// natural. Stage a whole action and require an independent playback observation.
export function checkNaturalMotion(register,timeline,review,add){
  const fail=(label,message)=>add('error',`anatomy natural motion: ${label} — ${message}`);
  const records=new Map(list(review?.scenes).map(scene=>[scene?.id,scene]));
  for(const shot of list(timeline?.scenes)){
    const recorded=records.get(shot.id);
    for(const actor of list(register?.scenes?.[shot.id]?.facelessActors)){
      const label=shot.id+'/'+actor?.id;
      const matches=list(recorded?.facelessActors).filter(r=>r?.id===actor?.id);
      const r=matches[0]?.naturalMotion;
      if(actor?.mode==='still'){
        if(matches.length!==1||r?.intentionalStill!==true||!note(r.observed))
          fail(label,'prove the actor really is an intentional still role, not an unreviewed walking, gesture or grip cycle');
        continue;
      }
      const a=actor?.action,p=actor?.naturalMotion,end=shot.durationInFrames-1;
      const event=list(register?.eventDirection?.scenes?.[shot.id]?.events).find(e=>e?.id===a?.event);
      const earliest=actor?.mode==='contact'?a?.contact:event?.frame;
      if(!['contact','gesture'].includes(actor?.mode)||!p||!frame(p.prepare,0,a?.before)||
        !frame(p.effort,Math.max(p.prepare+1,earliest),a?.result)||
        !frame(p.settle,Math.max(p.effort+1,a?.result),end)||
        !note(p.supportCue)||!note(p.followCue)||signature(p.supportCue)===signature(p.followCue)){
        fail(label,'plan preparation, effort/contact and recovery with distinct weight support and joint follow-through cues');
        continue;
      }
      const start=shot.from;
      if(matches.length!==1||r?.realTime!==true||
        !frame(r?.from,start,start+p.prepare)||!frame(r?.through,start+p.settle,start+end)||
        !note(r?.supportObserved)||!note(r?.followObserved)||signature(r.supportObserved)===signature(r.followObserved)||
        r.jerks!==false||r.footSlide!==false||r.rigidSwing!==false||
        phases.some(key=>r[key]?.frame!==start+p[key]||!note(r[key]?.observed))||
        new Set(phases.map(key=>signature(r[key]?.observed))).size!==phases.length)
        fail(label,'play the whole action at normal speed and timecode actual support, joint lead/follow and settling; fix sliding, abrupt reversals and rigid synchronized swings');
    }
  }
}
