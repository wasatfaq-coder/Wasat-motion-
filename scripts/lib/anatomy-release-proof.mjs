import {copyFile,link,mkdtemp,rm} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {inferredAudioMode,normalizeSpeechWord,sceneAudioMode,sceneSpokenText,speechWords} from './speech-tokens.mjs';

// The individual Anatomy validators inspect the plan and the evidence. Keep them
// mandatory for publication; an incomplete configuration can still make a preview.
const policies=[
  ['releasePolicyVersion',1],['scopePolicyVersion',1],
  ['codeOnlyVisuals.required',true],['screenCopy.noMetaLabels',true],
  ['referenceFidelity.required',true],['mechanismCraft.required',true],
  ['objectBuild.required',true],['anatomyStyle.required',true],
  ['constructionDetail.required',true],
  ['facelessQA.required',true],['poseContactQA.required',true],['progression.required',true],
  ['eventDirection.required',true],['eventDirection.verticalStaging',true],
  ['eventDirection.directorCard.required',true],['eventDirection.directorCard.finishRequired',true],
  ['eventDirection.demonstrations.enabled',true],['eventDirection.trackSync.enabled',true],
  ['eventDirection.presentation.enabled',true],['eventDirection.referenceGate.enabled',true],
  ['eventDirection.storySeries.enabled',true],['eventDirection.animatic.required',true],
  ['eventDirection.questionChain.required',true],
];
const at=(object,path)=>path.split('.').reduce((value,key)=>value?.[key],object);
const hasScene=(records,id)=>Object.hasOwn(records??{},id)&&
  !!records[id]&&typeof records[id]==='object'&&!Array.isArray(records[id])&&Object.keys(records[id]).length>0;

export function anatomyReleaseProofProblems(register,timeline){
  const problems=policies.flatMap(([field,required])=>at(register,field)===required
    ? [] : [`publication requires ${field} = ${required}`]);
  const direction=register?.eventDirection, mode=timeline?.audioMode;
  if(!['silent','voiced'].includes(mode))
    problems.push('publication requires an explicit voiced or silent timeline.audioMode');
  else {
    if(typeof timeline.hasAudio!=='boolean'||(mode==='voiced'&&timeline.hasAudio!==true))
      problems.push('publication requires explicit timeline.hasAudio; voiced timelines need an audio track');
    if(direction?.trackSync?.mode!==mode||direction?.referenceGate?.mode!==mode)
      problems.push('timeline.audioMode, trackSync.mode and referenceGate.mode must agree');
  }
  if(timeline?.fps!==60||!Number.isSafeInteger(timeline?.totalFrames)||timeline.totalFrames<2||
    !Array.isArray(timeline.scenes)||!timeline.scenes.length){
    problems.push('publication requires a nonempty 60-fps timeline with totalFrames');
    return problems;
  }
  for(const scene of timeline.scenes){
    const id=scene?.id;
    if(typeof id!=='string'||!id.trim()) {problems.push('publication requires named timeline scenes');continue;}
    if(!hasScene(register?.scenes,id)||!hasScene(direction?.scenes,id))
      problems.push(`${id}: fill the scene visual and event-direction records before publication`);
  }
  return problems;
}

// Independently reviewed beat windows must include the complete spoken script,
// not just one phrase per scene. Keep decorative labels and silent scene text out.
export function anatomyReleaseSpeechProblems(register,timeline,script,spokenNumbers={}){
  if(!['voiced','silent'].includes(timeline?.audioMode)||!Array.isArray(timeline.scenes)||!Array.isArray(script?.scenes))
    return ['publication needs a timed topic and a complete narration script (explicitly silent where applicable)'];
  const problems=[];
  const words=s=>speechWords(s).map(normalizeSpeechWord);
  const aliases=new Map(Object.entries(spokenNumbers).map(([k,v])=>[normalizeSpeechWord(k),words(v)]));
  const tokens=s=>words(s).flatMap(w=>aliases.get(w)?.length?aliases.get(w):w);
  let mode;
  try { mode=inferredAudioMode(script,register); }
  catch(error){ return [error.message]; }
  if(mode!==timeline.audioMode) return ['script and timeline narration modes disagree'];
  const scenes=new Map();
  for(const s of script.scenes) {
    if(!s?.id||scenes.has(s.id)) problems.push('narration script needs unique named scenes');
    else scenes.set(s.id,s);
  }
  for(const shot of timeline.scenes) {
    if(!shot?.id)continue;
    const s=scenes.get(shot.id);
    if(!s){problems.push(shot.id+': missing narration script scene');continue;}
    scenes.delete(shot.id);
    let sceneMode;
    try { sceneMode=sceneAudioMode(s,mode); } catch(error) {problems.push(error.message);continue;}
    const expected=sceneMode==='silent'?[]:tokens(sceneSpokenText(s));
    const beats=register?.eventDirection?.scenes?.[shot.id]?.referenceBeats;
    const planned=Array.isArray(beats)?beats.flatMap(b=>tokens(b?.clause)):[];
    if((sceneMode==='voiced'&&!expected.length)||expected.length!==planned.length||expected.some((word,i)=>word!==planned[i]))
      problems.push(shot.id+': reference beat clauses must cover the whole spoken script in order (no missing, moved or invented words)');
  }
  for(const id of scenes.keys())problems.push(id+': narration script scene has no timed scene to review');
  return problems;
}
// Expose the final name only after the actual copied bytes match the reviewed
// SHA. Keep any previous final intact; re-approval belongs in a fresh directory.
export async function promoteReviewedExport(source,final,sha,hashFile){
  if(resolve(source)===resolve(final)){
    if(await hashFile(final)!==sha)throw new Error('export changed during promotion');
    return;
  }
  const tmp=await mkdtemp(join(dirname(final),'.reviewed-'));
  try{
    const staged=join(tmp,'export.mp4');
    await copyFile(source,staged);
    if(await hashFile(staged)!==sha)throw new Error('export changed during promotion');
    try { await link(staged,final); }
    catch(error){
      if(error.code!=='EEXIST')throw error;
      if(await hashFile(final)!==sha)throw new Error('a different final.mp4 already exists; choose a fresh --out directory');
    }
  }finally{await rm(tmp,{recursive:true,force:true});}
}
