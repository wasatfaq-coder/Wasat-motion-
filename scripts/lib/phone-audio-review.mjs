import {isSha256} from './audio-provenance.mjs';
import {panForScreen} from './local-sfx-assets.mjs';

const text=v=>typeof v==='string'&&v.trim().length>0;
const norm=v=>String(v??'').normalize('NFKC').trim().toLowerCase();
const list=v=>Array.isArray(v)?v:[];
const frame=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const marker=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]*$/.test(x);

export function phoneAudioPlan(register,timeline,soundMap) {
  const problems=[],scenes=[];
  const fail=message=>problems.push(message);
  if(register?.phoneAudioReview?.required!==true||register.phoneAudioReview.version!==1)
    fail('expected phoneAudioReview.required=true and version=1');
  const fps=timeline?.fps, hasAudio=timeline?.hasAudio;
  if(!Number.isFinite(fps)||fps<=0||typeof hasAudio!=='boolean'||
    !['silent','voiced'].includes(timeline?.audioMode)||!list(timeline?.scenes).length)
    return {problems:[...problems,'a timed visual timeline and explicit audio mode/presence are required'],scenes};
  if(!soundMap||typeof soundMap!=='object'||Array.isArray(soundMap))fail('sound-map.json must describe the planned mix (an empty object is valid)');
  let next=0;
  for(const scene of timeline.scenes){
    const {id,from,durationInFrames}=scene??{};
    if(!marker(id)||scenes.some(s=>s.id===id)||from!==next||!Number.isSafeInteger(durationInFrames)||durationInFrames<1) {
      fail('phone review needs unique, contiguous timed scenes');break;
    }
    next+=durationInFrames;
    const end=next-1;
    const speech=text(scene.audio);
    const cues=[];
    scenes.push({id,from,end,speech,cues});
    const mix=list(scene.sfx);
    const plan=list(soundMap?.[id]);
    if(mix.length!==plan.length)fail(id+': sound map and timeline effect counts differ; rebuild timeline');
    for(const [i,sound] of plan.entries()){
      const recorded=mix[i];
      if(!text(sound?.file)||!text(sound?.beat)||recorded?.file!==sound.file||!frame(recorded?.frame,0,durationInFrames-1)||
        !Number.isFinite(sound.volume)||recorded.volume!==sound.volume||recorded.reason!==sound.reason){
        fail(id+': planned effect '+(i+1)+' is missing or inconsistent in the timeline');continue;
      }
      const proof=recorded.provenance;
      if(proof||['assetSha256','material','materialEffect','position'].some(k=>sound[k]!==undefined)){
        try{
          if(!isSha256(sound.assetSha256)||proof?.assetSha256!==sound.assetSha256||proof.material!==sound.material||proof.materialEffect!==sound.materialEffect||
            (sound.position!==undefined&&(proof.pan!==panForScreen(sound.position)||proof.position?.x!==sound.position.x||proof.position?.reason!==sound.position.reason||!isSha256(proof.sourceSha256)))||
            (sound.position===undefined&&(proof.pan!=null||proof.position!=null))||
            (sound.material!==undefined&&!['recorded','stylized'].includes(proof.materialKind)))throw Error('SFX evidence mismatch');
        }catch{fail(id+': planned material/spatial effect provenance changed; rebuild and review the exact mix');continue;}
      }
      if(sound.layer!=='event'&&!sound.phoneCue)continue;
      const {event,phase}=sound.phoneCue??{};
      const events=list(register?.eventDirection?.scenes?.[id]?.events).filter(e=>e?.id===event);
      const visual=phase==='action'?events[0]?.frame:phase==='result'?events[0]?.resultFrame:null;
      if(!marker(event)||events.length!==1||!frame(visual,0,durationInFrames-1)){
        fail(id+': event sound '+(i+1)+' must bind phoneCue {event,phase} to an actual contact/action or result frame');
        continue;
      }
      if(recorded.volume<=0)fail(id+': event sound must have nonzero volume');
      cues.push({index:i,event,phase,frame:from+visual});
    }
    if(!hasAudio&&(speech||mix.length||plan.length))fail(id+': no-audio topic cannot declare speech or effects');
  }
  if(next!==timeline.totalFrames)fail('timeline duration does not match its scenes');
  if(scenesUnexpected(scenes,soundMap))fail('sound map contains an entry for a scene absent from the timed cut');
  if(timeline.audioMode==='silent'&&scenes.some(s=>s.speech))fail('silent topics cannot contain narration');
  if(timeline.audioMode==='voiced'&&(!hasAudio||!scenes.some(s=>s.speech)))fail('voiced topics need a narration track');
  if(hasAudio&&!scenes.some(s=>s.speech)&&!timeline.scenes.some(s=>list(s?.sfx).length))fail('audio is declared but no speech or effect is planned');
  return {problems,scenes,fps,hasAudio,mode:timeline.audioMode};
}
function scenesUnexpected(scenes,soundMap){
  return Object.keys(soundMap??{}).some(k=>!k.startsWith('_')&&!scenes.some(s=>s.id===k));
}

export function phoneAudioReviewProblems(plan,register,report,identity) {
  const issues=[...plan.problems], fail=message=>issues.push(message);
  if(issues.length)return issues;
  if(!isSha256(identity?.sha256)||identity?.hasAudio!==plan.hasAudio||
    (plan.hasAudio?!isSha256(identity?.finalAudioSha256):identity?.finalAudioSha256!==null))
    fail('actual MP4 audio presence or decoded fingerprint disagrees with the plan');
  if(!plan.hasAudio){
    if(report!=null)fail('an intentionally trackless export must not claim phone listening; remove the obsolete report');
    return issues;
  }
  if(report?.version!==1||report.status!=='pass'||report.sha256!==identity?.sha256||
    report.finalAudioSha256!==identity?.finalAudioSha256||report.mode!==plan.mode)
    fail('passing phone-audio report must match the actual final MP4 and decoded AAC hashes and audio mode');
  const maker=register?.eventDirection?.referenceGate?.maker;
  const reviewer=report?.reviewer;
  if(!text(maker)||!text(reviewer?.name)||norm(maker)===norm(reviewer?.name)||reviewer?.kind!=='human'||reviewer.independent!==true)
    fail('a named independent human listener, different from the maker, is required');
  if(report?.playback?.output!=='phone-speaker'||report?.playback?.playedFullMix!==true||!text(report?.playback?.device))
    fail('listen to the complete delivered mix on a named phone speaker, not stems, headphones, ASR or a simulation');
  const reviews=list(report?.scenes);
  if(reviews.length!==plan.scenes.length)fail('cover exactly the scenes of the delivered mix');
  for(const s of plan.scenes){
    const packets=reviews.filter(x=>x?.id===s.id);
    if(packets.length!==1){fail(s.id+': missing or duplicate listening record');continue;}
    const r=packets[0];
    if(s.speech?(r.speechClear!==true||!text(r.heardWords)):(r.speechClear!==null||r.heardWords!=null))
      fail(s.id+': record a clearly heard phrase for voiced scenes; no speech evidence for unvoiced scenes');
    if(!Array.isArray(r.cues)||r.cues.length!==s.cues.length)fail(s.id+': record every critical contact or result sound');
    for(const c of s.cues){
      const proof=list(r.cues).filter(x=>x?.index===c.index);
      const p=proof[0];
      if(proof.length!==1||p?.event!==c.event||p.phase!==c.phase||!text(p.heardSound)||
        !frame(p.contactFrame,s.from,s.end)||p.contactFrame!==c.frame||
        !frame(p.heardFrame,s.from,s.end)||Math.abs(p.heardFrame-p.contactFrame)>Math.round(plan.fps*.08)||
        p.audible!==true||p.masksSpeech!==(s.speech?false:null))
        fail(s.id+': effect '+(c.index+1)+' needs an audible observed sound within 80 ms of its visual cue, without masking narration');
    }
  }
  return issues;
}
