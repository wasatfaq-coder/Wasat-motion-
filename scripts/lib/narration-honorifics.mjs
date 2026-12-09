import {inferredAudioMode,sceneAudioMode,speechWords,normalizeSpeechWord} from './speech-tokens.mjs';

const words=text=>speechWords(text).map(normalizeSpeechWord);
const at=(here,phrase,index)=>phrase.every((word,i)=>here[index+i]===word);

/** Validate user-approved spoken forms on anticipated aliases, not by guessing a person's identity. */
export function narrationHonorificProblems(register,script,{scope}={}){
  if(![scope?.topicCategory,register?.topicCategory,script?.topicCategory].includes('islamic'))return [];
  let mode;
  try {mode=inferredAudioMode(script,register);} catch(error){return [error.message];}
  if(mode==='silent')return [];
  const plan=script?.honorifics;
  if(plan?.mentionsReviewed!==true||!Array.isArray(plan?.prophets)||(!plan.prophets.length&&plan.noProphetMentions!==true))
    return ['Islamic topic: independently check prophet mentions and record approved spoken formulas before release'];
  const phrases=[];
  for(const row of plan.prophets){
    if(!Array.isArray(row?.aliases)||!row.aliases.length||words(row?.spoken).length<2)
      return ['Islamic topic: each prophet needs the intended aliases and a full spoken formula'];
    for(const alias of row.aliases){
      const ws=words(alias);
      if(!ws.length)return ['Islamic topic: prophet alias cannot be empty'];
      if(phrases.some(p=>p.alias.join(' ')===ws.join(' ')))return ['Islamic topic: prophet aliases must be unique'];
      phrases.push({alias:ws,spoken:words(row.spoken)});
    }
  }
  phrases.sort((a,b)=>b.alias.length-a.alias.length);
  const issues=[];
  for(const scene of script?.scenes??[]){
    try {if(sceneAudioMode(scene,mode)==='silent')continue;} catch(error){issues.push(error.message);continue;}
    const text=Array.isArray(scene?.fragments)?scene.fragments.map(f=>f?.tts??f?.display??'').join(' '):'';
    const tokens=words(text);
    for(let i=0;i<tokens.length;i++){
      const match=phrases.find(p=>at(tokens,p.alias,i));
      if(!match)continue;
      if(!at(tokens,match.spoken,i+match.alias.length))issues.push(scene.id+': speak the approved formula after «'+match.alias.join(' ')+'»');
      i+=match.alias.length-1;
    }
  }
  return issues;
}
