// Shared lexical comparisons for captions and ASR. The displayed words keep their original spelling.
const arabicCore = /\p{Script_Extensions=Arabic}/u;
const latinCyrillic = /^[\p{Script_Extensions=Latin}\p{Script_Extensions=Cyrillic}\p{M}]+$/u;
const wordCore = /[\p{L}\p{N}]/u;
const optVowels = /[\u064b-\u0652\u0670]/gu;
const modes = new Set(['voiced','silent']);
export const stripSpeechTags = (text) => typeof text === 'string' ? text.replace(/\[[^\]]+\]/g, ' ') : '';

export function normalizeSpeechWord(word) {
  if(typeof word!=='string') return '';
  const plain=word.normalize('NFKC').toLowerCase().replaceAll('ё','е')
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/gu,d=>String(d.codePointAt(0)&15))
    .replace(/\u0640/gu,'').replace(optVowels,'');
  // Do not turn punctuation, an isolated combining mark or a formatting control into a word.
  return wordCore.test(plain)?plain.replace(/[^\p{L}\p{M}\p{N}]/gu,''):'';
}

export const speechWords = (text) => stripSpeechTags(text).split(/\s+/u).filter((w)=>normalizeSpeechWord(w));
// A qualification must survive both synthesis and recognition, even in a long scene
// where a one-word omission would be hidden by the overall similarity score.
export function containsSpeechPhrase(text,phrase){
  const words=s=>speechWords(s).map(normalizeSpeechWord);
  const target=words(phrase), spoken=words(text);
  return target.length>0&&spoken.some((_,i)=>target.every((word,j)=>word===spoken[i+j]));
}

export const hasSpeechNumber = (word) => /\p{Nd}/u.test(normalizeSpeechWord(word));
export const speechNumberMap = (raw) => Object.fromEntries(Object.entries(raw??{}).map(([k,v])=>[normalizeSpeechWord(k),normalizeSpeechWord(v)]).filter(([a,b])=>a&&b));
export const sceneSpokenText = (scene) => scene?.asr ?? (Array.isArray(scene?.fragments)?scene.fragments:[]).map(f=>f?.tts??f?.display??'').join(' ');

export function speechSimilarity(a,b,numbers={}){
  a=normalizeSpeechWord(a);b=normalizeSpeechWord(b);
  a=numbers[a]??a;b=numbers[b]??b;
  if(!a||!b)return 0;
  if(a===b)return 1;
  // Loose inflection matching is a legacy Russian/Latin feature. Never let a digit or a different Arabic
  // base word count as the same word just because some letters overlap. Full pronunciation still needs listening.
  if(hasSpeechNumber(a)||hasSpeechNumber(b)||arabicCore.test(a)||arabicCore.test(b)||
     !latinCyrillic.test(a)||!latinCyrillic.test(b))return 0;
  const x=Array.from(a),y=Array.from(b);
  let k=0;
  while(k<Math.min(x.length,y.length)&&x[k]===y[k])k++;
  return k/Math.max(x.length,y.length);
}

/** Whisper captions are token pieces, with leading whitespace starting a word; preserve timings in the merged words. */
export function combineSpeechCaptions(captions){
  const words=[];
  if(!Array.isArray(captions))return words;
  let separated=false;
  for(const c of captions){
    if(typeof c?.text!=='string'||!c.text)continue;
    if(!c.text.trim()){separated=true;continue;}
    const t=c.text;
    if(separated||/^\s/u.test(t)||!words.length)words.push({text:t.trim(),startMs:c.startMs,endMs:c.endMs});
    else{
      const last=words.at(-1);
      last.text+=t;
      last.endMs=c.endMs??last.endMs;
    }
    separated=false;
  }
  return words.filter(w=>normalizeSpeechWord(w.text));
}

export function inferredAudioMode(script,register={}){
  const choices=[script?.audioMode,register?.eventDirection?.referenceGate?.mode,register?.eventDirection?.trackSync?.mode].filter(x=>x!=null);
  if(choices.some(m=>!modes.has(m)))throw new Error('audioMode must be voiced or silent');
  if(new Set(choices).size>1)throw new Error('script audioMode and visual-register narration mode disagree');
  return choices[0]??'voiced';
}

export function sceneAudioMode(scene,topicMode){
  const mode=scene?.audioMode??topicMode;
  if(!modes.has(mode)||topicMode==='silent'&&mode==='voiced')
    throw new Error((scene?.id??'scene')+' audioMode conflicts with the topic');
  if(mode==='silent'&&(speechWords(scene?.asr).length||
      (Array.isArray(scene?.fragments)?scene.fragments:[]).some(f=>speechWords(f?.tts).length)))
    throw new Error((scene?.id??'scene')+' is explicitly silent but still declares narration');
  return mode;
}
