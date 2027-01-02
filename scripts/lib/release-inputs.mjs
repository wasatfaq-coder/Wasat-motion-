import {narrationHonorificProblems} from './narration-honorifics.mjs';

import {containsSpeechPhrase,inferredAudioMode,sceneAudioMode,sceneSpokenText} from './speech-tokens.mjs';

const words=s=>typeof s==='string'&&s.trim().length>0;
const list=x=>Array.isArray(x)?x:[];
const verified=new Set(['подтверждено','verified','confirmed']);
const trust=new Set(['review','replicated','single','opinion']);
function validUrl(s){
  try{const u=new URL(s);return u.protocol==='https:'&&u.hostname.includes('.')&&!u.username&&!u.password;}
  catch{return false;}
}
function uniqueRows(rows){
  const m=new Map();
  for(const row of list(rows))if(words(row?.id))m.set(row.id,m.has(row.id)?null:row);
  return m;
}

export function releaseInputProblems(register,timeline,script,dossier,{scope}={}){
  if(!register)return ['visual register is missing'];
  const scenes=list(timeline?.scenes);
  if(timeline?.fps!==60||!Number.isSafeInteger(timeline?.totalFrames)||timeline.totalFrames<2||!scenes.length)
    return ['release needs a nonempty 60-fps topic timeline'];
  if(register.releasePolicyVersion!==1)return [];
  const problems=releaseSourceProblems(register,scenes.map(scene=>scene.id),script,dossier,{scope});
  if(timeline.totalFrames>180*timeline.fps)problems.push('one Short cannot exceed 180 seconds; recut or split it');
  if(register.anatomyStyle?.required!==true||register.eventDirection?.animatic?.required!==true)
    problems.push('new topics require final Anatomy visual evidence and an independently reviewed animatic');
  return problems;
}

// Also used before timing to check the written editorial assets against the authored scene IDs.
export function releaseSourceProblems(register,sceneIds,script,dossier,{scope,mechanismCards=true}={}){
  const problems=narrationHonorificProblems(register,script,{scope});
  const claims=uniqueRows(dossier?.verification),sources=uniqueRows(dossier?.sources),byScene=uniqueRows(script?.scenes);
  const validClaim=id=>{
    const c=claims.get(id),source=sources.get(c?.source);
    const status=words(c?.status)?c.status.normalize('NFKC').trim().toLowerCase():'';
    return words(c?.claim)&&verified.has(status)&&trust.has(c.trust)&&
      words(source?.title)&&validUrl(source?.url)&&(words(c.locator)||words(source.locator));
  };
  const available=cites=>new Set(cites.filter(validClaim).flatMap(id=>{
    const key=claims.get(id).source;
    return [id,key,sources.get(key).url];
  }));
  if(!validClaim(script?.mainClaim)||claims.get(script.mainClaim)?.trust==='opinion')
    problems.push('main claim needs an explicitly verified non-opinion dossier entry and exact source locator');
  for(const id of sceneIds){
    const line=byScene.get(id),cites=list(line?.source),record=register.scenes?.[id];
    if(!line||(!cites.length&&!words(line.noClaimReason))||cites.some(id=>!validClaim(id)))
      problems.push(id+': cite explicitly verified dossier claims and exact sources, or explain why no claim is introduced');
    if(cites.some(key=>['single','opinion'].includes(claims.get(key)?.trust))){
      try {
        const silent=sceneAudioMode(line,inferredAudioMode(script,register))==='silent';
        const fragments=list(line.fragments);
        const text=fragments.map(f=>silent?f?.display:(f?.tts??f?.display)).join(' ');
        if(!words(line.hedge)||!containsSpeechPhrase(text,line.hedge)||
           (!silent&&!containsSpeechPhrase(sceneSpokenText(line),line.hedge)))
          problems.push(id+': weak evidence needs the exact qualification (hedge) in '+(silent?'display text':'narration and any ASR override'));
      }catch(error){problems.push(id+': '+error.message);}
    }
    if(mechanismCards&&record?.mechanism&&register.mechanisms?.[record.mechanism]?.status!=='approved')
      problems.push(id+': approve the used mechanism card before release');
    const refs=available(cites);
    if(mechanismCards&&record?.mechanism&&register.explanationSelection?.version===3){
      const card=register.mechanisms?.[record.mechanism];
      if(!list(card?.parts).length||card.parts.some(p=>!refs.has(p?.source)))
        problems.push(id+': cite the verified source for each semantic part of the mechanism');
      if(record.data&&!refs.has(record.data.source))
        problems.push(id+': cite the exact source for the separate frontal data');
      if(record.interface==='real'&&!refs.has(record.interfaceEvidence?.source))
        problems.push(id+': cite the exact source for the separate literal interface');
    }
    for(const result of list(record?.scopeResults)){
      const unit=list(scope?.approvedUnits).find(u=>u.id===result?.unit);
      if(unit&&unit.sourceRefs.some(id=>!refs.has(id)))
        problems.push(id+'/'+unit.id+': cite the exact checked sources approved for this learning result');
    }
    for(const recap of list(record?.scopeRecaps))for(const unitId of list(recap?.covers)){
      const unit=list(scope?.recapUnits).find(u=>u.id===unitId);
      if(unit?.sourceRefs.some(ref=>!refs.has(ref)))
        problems.push(id+'/'+unitId+': cite the checked prerequisite source in the opening recap scene where it is shown');
    }
  }
  return problems;
}
