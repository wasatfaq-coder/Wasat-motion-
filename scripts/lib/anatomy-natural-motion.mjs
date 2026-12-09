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
      const upper=p.framing==='waist-up';
      if(!['walk','gesture','load'].includes(p.pattern)|| (p.framing!=null&&!['full','waist-up'].includes(p.framing))||
         (upper&&(!note(p.framingReason)||p.pattern==='walk')))
        fail(label,'declare walk, gesture or load and justify any waist-up framing without hiding required footwork');
      const surface=r?.surfaceContinuity;
      // A sound skeleton can still render a disconnected sleeve or a swapped
      // foreground arm. Inspect the silhouette on the exact reviewed MP4.
      if(surface?.phone?.width!==360||surface?.phone?.height!==640||
        surface.shoulderSeparation!==false||surface.depthLayerPop!==false||
        surface.brokenGarment!==false||surface.falseJointBend!==false||
        !Array.isArray(surface.samples)||surface.samples.length!==phases.length||
        phases.some((phase,i)=>{
          const sample=surface?.samples?.[i];
          return sample?.phase!==phase||sample.frame!==start+p[phase]||
            !note(sample.shoulderSleeve)||!note(sample.elbowWrist)||!note(upper?sample.torsoSupport:sample.hipKneeFoot)||
            new Set([sample.shoulderSleeve,sample.elbowWrist,upper?sample.torsoSupport:sample.hipKneeFoot].map(signature)).size!==3;
        })|| (actor.mode==='contact'&&(!note(surface?.gripObserved)||surface.lostPropContact!==false)))
        fail(label,'inspect shoulder-to-sleeve, forearm, hand and visible support silhouette at each pose on the 360×640 render; verify overlap/depth and any held prop instead of approving skeleton only');
      if(upper&&(!note(surface?.offscreenSupport)||surface?.supportCheckedOnRig!==true||surface?.intentionalLowerCrop!==true))
        fail(label,'waist-up view must preserve the full visible torso and grip; verify hidden support on the actual rig without asserting visible feet');
      if(p.pattern==='walk'){
        const gait=surface?.armSwing;
        const proof=entry=>Array.isArray(entry?.frames)&&entry.frames.length>=3&&
          entry.frames.every((f,i)=>frame(f,r?.from,r?.through)&&(i===0||f===entry.frames[i-1]+1))&&
          ['visible','physically occluded'].includes(entry.visibility)&&note(entry.observed);
        if(!['L','R'].every(side=>{
          const forward=gait?.[side]?.forward,back=gait?.[side]?.back;
          return proof(forward)&&proof(back)&&forward.frames.at(-1)!==back.frames.at(-1)&&
            signature(forward.observed)!==signature(back.observed)&&(forward.visibility==='visible'||back.visibility==='visible');
        }))
          fail(label,'inspect both shoulders on adjacent exact frames during forward and backward arm swing; distinguish ordinary depth occlusion from jacket/arm popping');
      }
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
