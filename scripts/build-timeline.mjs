// Builds the timeline JSON from <content>/script.json, public/<prefix>/audio/vo/*.mp3 and <content>/transcripts/*.json.
// Alignment: dynamic programming over normalized words (tolerates insertions, deletions, substitutions).
// Each voiced word gets verified (matched Whisper) or approximate (draft interpolation).
// An explicit silent scene uses durationInFrames and beats [{id,frame}], no generated voice or fake ASR.
import fs from 'node:fs';
import {anchorIndices,motionTrack,peakFrame,soundCue} from './lib/event-timing.mjs';
import path from 'node:path';
import {requireTopic} from './lib/topic.mjs';
import {hashFileSha256,voiceDurationMs} from './lib/audio-provenance.mjs';
import {authoredSfxProof} from './lib/local-sfx-assets.mjs';
import {combineSpeechCaptions, inferredAudioMode, normalizeSpeechWord as norm, sceneAudioMode,
  speechNumberMap, speechSimilarity, speechWords as wordsOf} from './lib/speech-tokens.mjs';

// Topic-agnostic: paths come from flags, topic-specific timing from <content>/timing.json.
//   node scripts/build-timeline.mjs --topic <slug>   (projects/<slug>/content, public/<slug>/audio/vo, src/projects/<slug>/data/timeline.json)
//   --content / --public-prefix / --out override one path
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const TOPIC = requireTopic('build-timeline');
const CONTENT = TOPIC.content;
const PREFIX = TOPIC.prefix; // sub-folder of public/ that holds audio/vo for this topic
const OUT = arg('out', TOPIC.timeline);
const pub = (rel) => (PREFIX ? `${PREFIX}/${rel}` : rel); // path as Remotion staticFile() sees it

const FPS = 60;
const toFrames = (ms) => Math.ceil((ms / 1000) * FPS); // round up so clips are never cut
const timingFile = path.join(CONTENT, 'timing.json');
const timing = fs.existsSync(timingFile) ? JSON.parse(fs.readFileSync(timingFile, 'utf8')) : {};
const FIRST_VOICE_START = timing.firstVoiceStartFrames ?? 6; // frame 0 is the cover pose; voice starts a little later
const LAST_TAIL_MS = timing.lastTailMs ?? 300; // ≤ 0.8 s after the last word
// Silence inserted inside a voice file after a given word (the audio is split into two segments, nothing is regenerated).
const PAUSES = timing.pauses ?? {};
// Extra hold after the voice (frames), e.g. to let the main transformation settle.
const EXTRA_TAIL = timing.extraTailFrames ?? {};
// Spoken forms of digits used in the script, for alignment with the recognised speech.
const NUM = speechNumberMap(timing.spokenNumbers);

const script = JSON.parse(fs.readFileSync(path.join(CONTENT, 'script.json'), 'utf8'));
const registerFile=path.join(CONTENT,'visual-register.json');
const register=fs.existsSync(registerFile)?JSON.parse(fs.readFileSync(registerFile,'utf8')):undefined;
const audioMode=inferredAudioMode(script,register);
if(!Array.isArray(script.scenes))throw new Error('script must declare scenes');
const smFile = path.join(CONTENT, 'sound-map.json');
const soundMap = fs.existsSync(smFile) ? JSON.parse(fs.readFileSync(smFile, 'utf8')) : {};
// Leading silence of each shared sfx file in frames (a property of the file, shared by all topics).
const LEAD = JSON.parse(fs.readFileSync('scripts/sfx-lead.json', 'utf8'));

const sim = (a,b) => speechSimilarity(a,b,NUM);

const align = (scriptWords, asrWords) => {
  const n = scriptWords.length;
  const m = asrWords.length;
  const S = scriptWords.map(norm);
  const A = asrWords.map((w) => norm(w.text));
  const dp = Array.from({length: n + 1}, () => new Array(m + 1).fill(0));
  const bt = Array.from({length: n + 1}, () => new Array(m + 1).fill(''));
  for (let i = 1; i <= n; i++) {
    dp[i][0] = -i;
    bt[i][0] = 'U';
  }
  for (let j = 1; j <= m; j++) {
    dp[0][j] = -j;
    bt[0][j] = 'L';
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const s = sim(S[i - 1], A[j - 1]);
      const diag = dp[i - 1][j - 1] + (s >= 0.6 ? 2 * s : -1);
      const up = dp[i - 1][j] - 1;
      const left = dp[i][j - 1] - 1;
      const best = Math.max(diag, up, left);
      dp[i][j] = best;
      bt[i][j] = best === diag ? (s >= 0.6 ? 'M' : 'X') : best === up ? 'U' : 'L';
    }
  }
  const out = new Array(n).fill(null);
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const b = bt[i][j];
    if (b === 'M') {
      out[i - 1] = {...asrWords[j - 1], status: 'verified'};
      i--;
      j--;
    } else if (b === 'X') {
      out[i - 1] = {startMs: asrWords[j - 1].startMs, endMs: asrWords[j - 1].endMs, status: 'approximate'};
      i--;
      j--;
    } else if (b === 'U') {
      i--;
    } else {
      j--;
    }
  }
  return out;
};

const timeline = {fps: FPS, audioMode, hasAudio: false, scenes: [], totalFrames: 0};
let cursor = 0, voicedScenes = 0;
const report = [];
const localFrame=(f,dur)=>Number.isSafeInteger(f)&&f>=0&&f<dur;
const peaks = new Map();
const sfxFor=(scene,beats,duration,voiced=false)=>(soundMap[scene.id]??[]).map(e=>{
  const b=beats.find(x=>x.id===e.beat);
  if(!b||b.frame===null)throw new Error(`sound-map: ${scene.id} refers to an unknown or untimed beat «${e.beat}»`);
  const proof=authoredSfxProof(process.cwd(),e);
  if(e.align==='peak' && !peaks.has(e.file)){
    if(!/^audio\/sfx\/[a-z0-9-]+\.wav$/.test(e.file)) throw Error('Expected local SFX');
    peaks.set(e.file,peakFrame(path.join('public',e.file),FPS));
  }
  const cue=soundCue(e,b.frame,e.align==='peak'?peaks.get(e.file):LEAD[e.file]??0,duration,voiced);
  return proof?{...cue,provenance:proof}:cue;
});

function silentScene(scene){
  const dur=scene.durationInFrames;
  if(!Number.isSafeInteger(dur)||dur<=0)throw new Error(`${scene.id}: explicitly silent scene needs a positive durationInFrames`);
  const used=new Set();
  const beats=(scene.beats??[]).map(b=>{
    if(typeof b?.id!=='string'||!b.id.trim()||used.has(b.id)||!localFrame(b.frame,dur)||b.word!=null)
      throw new Error(`${scene.id}: silent beats need a unique id and local frame, not a narrated word`);
    used.add(b.id);
    return {id:b.id,word:'',frame:b.frame,status:'visual'};
  });
  const displays=(scene.fragments??[]).flatMap(f=>{
    const words=wordsOf(f?.display);
    return words.length?[{display:f.display,words,startFrame:f.startFrame}]:[];
  });
  const pages=displays.map((display,i)=>{
    const startFrame=display.startFrame??(i===0?0:null),next=displays[i+1]?.startFrame??dur;
    if(!localFrame(startFrame,dur)||!Number.isSafeInteger(next)||next<=startFrame||next>dur)
      throw new Error(`${scene.id}: silent caption pages need ordered local startFrame values`);
    return {text:display.display,startFrame,endFrame:next,words:display.words.map(text=>({text,startFrame,endFrame:next,status:'visual'}))};
  });
  const sfx=sfxFor(scene,beats,dur);
  timeline.hasAudio ||= sfx.length>0;
  timeline.scenes.push({
    id:scene.id,from:cursor,durationInFrames:dur,audio:'',audioDurationInFrames:0,voiceStartFrame:0,
    audioSegments:[],beats,pages,sfx,
  });
  cursor+=dur;
  report.push(`${scene.id}: intentionally no narration, ${dur} frames${sfx.length?' with sound effects':''}`);
}

script.scenes.forEach((scene, si) => {
  if(sceneAudioMode(scene,audioMode)==='silent'){silentScene(scene);return;}
  voicedScenes++;
  timeline.hasAudio=true;
  const audio = path.join('public', pub(`audio/vo/${scene.id}.mp3`));
  const inputAudioSha256=hashFileSha256(audio);
  const audioMs = voiceDurationMs(audio);
  if(hashFileSha256(audio)!==inputAudioSha256)throw new Error(`${scene.id}: voice file changed during timeline creation`);
  const trPath = path.join(CONTENT, 'transcripts', `${scene.id}.json`);
  const transcript=fs.existsSync(trPath)?JSON.parse(fs.readFileSync(trPath,'utf8')):null;
  const bound=transcript?.id===scene.id&&transcript?.inputAudioSha256===inputAudioSha256&&Array.isArray(transcript?.captions);
  if(transcript&&!bound)console.warn(`${scene.id}: stale or unbound transcript discarded; run transcribe again (draft timing only)`);
  const captions=bound?transcript.captions:[];
  const asr=combineSpeechCaptions(captions).filter(w=>Number.isFinite(w.startMs)&&Number.isFinite(w.endMs)&&
    w.startMs>=0&&w.endMs>=w.startMs&&w.startMs<=audioMs).map(w=>({...w,endMs:Math.min(audioMs,w.endMs)}));
  // flatten script words with fragment index
  const words = [];
  const fragments=scene.fragments??[];
  fragments.forEach((f,fi)=>{
    const visible=wordsOf(f?.display);
    (visible.length?visible:wordsOf(f?.tts)).forEach(w=>words.push({text:w,fragment:fi}));
  });
  if(!words.length)throw new Error(`${scene.id}: voiced scene needs lexical words; use an explicitly silent scene instead`);
  const al = align(words.map((w) => w.text), asr);
  // interpolate unmatched words between matched neighbours; tail words after the last match are spread to audio end
  const lastSpeechMs = Math.max(0,audioMs-150);
  for (let k = 0; k < words.length; k++) {
    if (al[k]) {
      words[k] = {...words[k], startMs: al[k].startMs, endMs: al[k].endMs, status: al[k].status};
      continue;
    }
    let p = k - 1;
    while (p >= 0 && !al[p]) p--;
    let q = k + 1;
    while (q < words.length && !al[q]) q++;
    const a = p >= 0 ? al[p].endMs : 0;
    const b = q < words.length ? al[q].startMs : lastSpeechMs;
    const span = q - p;
    const s0 = a + ((b - a) * (k - p - 1)) / (span - 1 || 1);
    const s1 = a + ((b - a) * (k - p)) / (span - 1 || 1);
    words[k] = {...words[k], startMs: Math.round(s0), endMs: Math.round(Math.max(s1, s0 + 120)), status: 'approximate'};
  }
  const voiceStart = si === 0 ? FIRST_VOICE_START : 0;
  const tail = si === script.scenes.length - 1 ? LAST_TAIL_MS : 0;
  const pause = PAUSES[scene.id];
  let cutMs = null;
  if (pause) {
    const wi = words.findIndex((x) => x.text === pause.afterWord);
    if (wi < 0 || wi + 1 >= words.length) throw new Error(`pause word ${pause.afterWord} not found in ${scene.id}`);
    // cut in the gap between the words: at the start of the next word minus 30 ms (never inside a word)
    cutMs = Math.max(words[wi].endMs, words[wi + 1].startMs - 30);
  }
  const pauseFrames = pause ? pause.frames : 0;
  const dur = voiceStart + toFrames(audioMs + tail) + pauseFrames + (EXTRA_TAIL[scene.id] ?? 0);
  const wf = (ms) => voiceStart + Math.round((ms / 1000) * FPS) + (cutMs !== null && ms >= cutMs ? pauseFrames : 0);
  const audioSegments = cutMs === null
    ? [{trimBefore: 0, trimAfter: null, startFrame: voiceStart}]
    : [
        {trimBefore: 0, trimAfter: Math.round((cutMs / 1000) * FPS), startFrame: voiceStart},
        {trimBefore: Math.round((cutMs / 1000) * FPS), trimAfter: null, startFrame: voiceStart + Math.round((cutMs / 1000) * FPS) + pauseFrames},
      ];
  const indices=anchorIndices(scene.beats??[],words.map(w=>w.text));
  const beats = (scene.beats??[]).map((b,i) => {
    const idx=indices[i], w=words[idx];
    return {id: b.id, word: b.word, wordIndex: idx, frame: w ? wf(w.startMs) : null, status: w ? w.status : 'missing'};
  });
  const pages = fragments.flatMap((f, fi) => {
    if(!wordsOf(f?.display).length)return [];
    const ws = words.filter((w) => w.fragment === fi);
    return [{
      text: f.display,
      startFrame: wf(ws[0].startMs),
      endFrame: wf(ws[ws.length - 1].endMs),
      words: ws.map((w) => ({text: w.text, startFrame: wf(w.startMs), endFrame: wf(w.endMs), status: w.status})),
    }];
  });
  const verified = words.filter((w) => w.status === 'verified').length;
  report.push(`${scene.id}: ${verified}/${words.length} verified, beats ${beats.map((b) => `${b.id}:${b.status}`).join(' ')}`);
  timeline.scenes.push({
    id: scene.id,
    from: cursor,
    durationInFrames: dur,
    audio: pub(`audio/vo/${scene.id}.mp3`),
    inputAudioSha256,
    audioDurationInFrames: toFrames(audioMs),
    voiceStartFrame: voiceStart,
    audioSegments,
    beats,
    pages,
    sfx: sfxFor(scene,beats,dur,true),
    ...(scene.authoredMotion ? {motion:motionTrack(scene.authoredMotion,beats,dur)} : {}),
  });
  cursor += dur;
});
if(audioMode==='voiced'&&script.scenes.length&&!voicedScenes)
  throw new Error('no voiced scenes in voiced topic; declare audioMode silent explicitly');
timeline.totalFrames = cursor;
fs.mkdirSync(path.dirname(OUT), {recursive: true});
fs.writeFileSync(OUT, JSON.stringify(timeline, null, 1) + '\n');
console.log(report.join('\n'));
console.log('total', cursor, 'frames =', (cursor / FPS).toFixed(2), 's');
