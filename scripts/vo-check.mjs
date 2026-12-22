#!/usr/bin/env node
// Voice check (MASTER_PROMPT_FINAL §9.5): does the voice file SAY what the script says?
// Root cause of the gap: whisper ran only to get word timings (transcribe.mjs, build-timeline.mjs). A line the voice
// misread (a swapped word, a dropped number, an English-sounding stress, a skipped clause) got the status
// «approximate» in the timeline and nothing more, so it reached the master. Here every scene's recognised speech is
// compared with the text that was sent to the voice (script.json `tts`, tags removed) and a scene below the
// threshold fails.
//
//   node scripts/vo-check.mjs [--content <dir>] [--threshold 0.9] [--quiet] [--draft]
//   node scripts/vo-check.mjs --selftest
//
// Input: <content>/script.json (scenes[].fragments[].tts), <content>/transcripts/<scene>.json (transcribe.mjs),
// <content>/timing.json spokenNumbers (digits → spoken form, the same map build-timeline uses).
// A scene may carry `asr: "text"` in script.json when the recogniser always hears a proper name differently; that text
// is then compared instead of `tts`.
// Exit 0 all expected voiced scenes pass (or an explicitly silent project has no voice to check);
// 1 contradictions/partial release coverage, 2 insufficient draft evidence: not a pass.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {hashFileSha256,isSha256,voiceDurationMs} from './lib/audio-provenance.mjs';
import {topicFrom} from './lib/topic.mjs';

import {
  combineSpeechCaptions, containsSpeechPhrase, hasSpeechNumber, inferredAudioMode, normalizeSpeechWord, sceneAudioMode,
  sceneSpokenText, speechNumberMap, speechSimilarity, speechWords,
} from './lib/speech-tokens.mjs';

export const wordsOf = speechWords;
export const mergeTokens = (captions) => combineSpeechCaptions(captions).map(w=>w.text);

/** Compare the script words with the recognised words. Alignment by dynamic programming (insertions, deletions and
 *  substitutions). Returns the share of the longer side that matched, and the words that did not. */
export const compare = (scriptWords, asrWords, NUM = {}, minSim = 0.6) => {
  const numbers = speechNumberMap(NUM);
  const sim = (a,b) => speechSimilarity(a,b,numbers);
  const n = scriptWords.length;
  const m = asrWords.length;
  const dp = Array.from({length: n + 1}, () => new Array(m + 1).fill(0));
  const bt = Array.from({length: n + 1}, () => new Array(m + 1).fill(''));
  for (let i = 1; i <= n; i++) bt[i][0] = 'U';
  for (let j = 1; j <= m; j++) bt[0][j] = 'L';
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const s = sim(scriptWords[i - 1], asrWords[j - 1]);
      const diag = dp[i - 1][j - 1] + (s >= minSim ? s : 0);
      const up = dp[i - 1][j];
      const left = dp[i][j - 1];
      const best = Math.max(diag, up, left);
      dp[i][j] = best;
      bt[i][j] = best === diag && s >= minSim ? 'M' : best === up ? 'U' : 'L';
    }
  const missing = []; // in the script, not heard
  const extra = []; // heard, not in the script
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const b = i > 0 && j > 0 ? bt[i][j] : i > 0 ? 'U' : 'L';
    if (b === 'M') {
      i--;
      j--;
    } else if (b === 'U') missing.unshift(scriptWords[--i]);
    else extra.unshift(asrWords[--j]);
  }
  const denom = Math.max(n, m, 1);
  return {score: dp[n][m] / denom, missing, extra};
};

/** Check all scenes. `script` and `transcripts` (scene id → captions) are plain data. Returns rows and problems. */
export const checkVoice = (script, transcripts, NUM = {}, threshold = 0.9, {register} = {}) => {
  const rows = [], differences = [], missingCoverage = [];
  if(!Array.isArray(script?.scenes)||!Number.isFinite(threshold)||threshold<=0||threshold>1)
    return {rows,problems:['invalid script scenes or voice coverage threshold'],differences:['invalid script scenes or voice coverage threshold'],missingCoverage};
  const mode=inferredAudioMode(script,register);
  const numberAliases=speechNumberMap(NUM);
  let voicedScenes=0;
  for (const scene of script.scenes) {
    const cap = Object.hasOwn(transcripts??{},scene.id)?transcripts[scene.id]:null;
    const sceneMode = sceneAudioMode(scene,mode);
    if(sceneMode==='silent'){
      if(mergeTokens(cap).length)differences.push(`${scene.id}: unexpected transcript words in an explicitly silent scene`);
      rows.push({id:scene.id,silent:true});
      continue;
    }
    voicedScenes++;
    const heard = mergeTokens(cap);
    if (!heard.length) {
      rows.push({id: scene.id, skipped: true});
      missingCoverage.push(`${scene.id}: missing or empty transcript for voiced scene`);
      continue;
    }
    if(scene.hedge?.trim?.()&&!containsSpeechPhrase(heard.join(' '),scene.hedge))
      differences.push(scene.id+': missing exact qualification in transcript: '+scene.hedge);
    const spoken = sceneSpokenText(scene);
    const expected=wordsOf(spoken);
    if(!expected.length){
      differences.push(`${scene.id}: voiced scene has no speakable words in script`);
      continue;
    }
    const digits = expected.filter(hasSpeechNumber);
    if (digits.length && !digits.every((d) => Object.hasOwn(numberAliases,normalizeSpeechWord(d))))
      differences.push(`${scene.id}: digits in the voice text (${digits.join(', ')}): spell numbers out in tts, or give their spoken form in timing.json spokenNumbers`);
    const r = compare(expected, heard, NUM);
    rows.push({id: scene.id, score: r.score, missing: r.missing, extra: r.extra});
    if (r.score < threshold) differences.push(`${scene.id}: the voice matches ${(r.score * 100).toFixed(0)} % of the script (≥ ${threshold * 100} %); not heard: «${r.missing.join(' ')}»; heard instead: «${r.extra.join(' ')}»`);
  }
  if(mode==='voiced'&&voicedScenes===0)missingCoverage.push('no voiced scenes declared for a voiced project');
  return {rows,problems:[...differences,...missingCoverage],differences,missingCoverage};
};

const selftest = () => {
  const script = {scenes: [{id: 's1', fragments: [{tts: '[curious] Час не ускорился. А десять лет пролетают всё быстрее.'}]}]};
  const cap = (t) => t.split(' ').map((w, i) => ({text: (i ? ' ' : '') + w}));
  const cases = [
    ['exact', 'Час не ускорился А десять лет пролетают всё быстрее', true],
    ['case endings differ', 'Час не ускорился А десять лет пролетают все быстрее', true],
    ['a clause is skipped', 'Час не ускорился А десять лет', false],
    ['a word is swapped', 'Час не ускорился А двадцать лет пролетают всё быстрее', false],
    ['an extra sentence', 'Час не ускорился А десять лет пролетают всё быстрее и ещё быстрее и ещё быстрее', false],
  ];
  let failed = 0;
  for (const [label, heard, shouldPass] of cases) {
    const {problems} = checkVoice(script, {s1: cap(heard)});
    const ok = (problems.length === 0) === shouldPass;
    if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${label}: expected ${shouldPass ? 'pass' : 'fail'}; got ${problems.length ? 'fail' : 'pass'}`);
  }
  const digits = checkVoice({scenes: [{id: 's1', fragments: [{tts: 'Это было в 2026 году'}]}]}, {s1: cap('Это было в две тысячи двадцать шестом году')});
  const dOk = digits.problems.some((p) => p.includes('digits'));
  if (!dOk) failed++;
  console.log(`${dOk ? 'ok   ' : 'FAIL '} digits in tts: expected fail; got ${digits.problems.length ? 'fail' : 'pass'}`);
  console.log(failed ? `\nvo-check selftest: ${failed} case(s) FAILED` : '\nvo-check selftest: every defect is caught, clean input passes');
  return failed;
};

const main = () => {
  const argv = process.argv.slice(2);
  const opt = (name, def) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : def;
  };
  if (argv.includes('--selftest')) return selftest() ? 1 : 0;
  const location=topicFrom();
  if (!location) {
    console.error('vo-check: pass --topic <slug> (there is no root topic since regulation v3.0)');
    return 2;
  }
  const {content,prefix}=location;
  const threshold = Number(opt('threshold', '0.9'));
  const scriptFile = path.join(content, 'script.json');
  if (!fs.existsSync(scriptFile)) {
    console.error(`vo-check: NOT CHECKED: no ${scriptFile}. This is not a pass.`);
    return 2;
  }
  const script = JSON.parse(fs.readFileSync(scriptFile, 'utf8'));
  const timingFile = path.join(content, 'timing.json');
  const NUM = fs.existsSync(timingFile) ? (JSON.parse(fs.readFileSync(timingFile, 'utf8')).spokenNumbers ?? {}) : {};
  const regFile=path.join(content,'visual-register.json');
  const register=fs.existsSync(regFile)?JSON.parse(fs.readFileSync(regFile,'utf8')):undefined;
  const mode=inferredAudioMode(script,register);
  const timelineFile=opt('timeline',null);
  if(argv.includes('--timeline')&&(!timelineFile||timelineFile.startsWith('--')))throw new Error('--timeline requires the JSON file of the rendered timeline');
  const timeline=timelineFile?JSON.parse(fs.readFileSync(timelineFile,'utf8')):null;
  if(timeline&&(!Array.isArray(timeline.scenes)||timeline.audioMode!==mode))throw new Error('rendered timeline and script narration modes disagree');
  const transcripts = Object.create(null);
  const provenanceProblems=[];
  for (const s of script.scenes) {
    if(!/^[a-z0-9][a-z0-9_-]*$/i.test(s?.id??''))throw new Error('invalid scene id: '+s?.id);
    const f = path.join(content, 'transcripts', `${s.id}.json`);
    const record=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):null;
    if(sceneAudioMode(s,mode)==='silent'){
      if(record)transcripts[s.id]=record.captions;
      continue;
    }
    if(!record)continue; // let lexical check report missing transcript coverage.
    const asset=prefix?`${prefix}/audio/vo/${s.id}.mp3`:`audio/vo/${s.id}.mp3`;
    const source=path.join('public',asset);
    if(!fs.existsSync(source)){
      provenanceProblems.push(`${s.id}: missing narration audio ${source}; a transcript alone cannot pass`);continue;
    }
    if(record.id!==s.id||!isSha256(record.inputAudioSha256)){
      provenanceProblems.push(`${s.id}: transcript is not bound to narration bytes; run transcribe again`);continue;
    }
    const sha=hashFileSha256(source);
    if(sha!==record.inputAudioSha256){
      provenanceProblems.push(`${s.id}: narration audio changed since transcription; run transcribe again`);continue;
    }
    try { voiceDurationMs(source); }
    catch { provenanceProblems.push(`${s.id}: narration file has no playable audio ${source}`);continue; }
    if(sha!==hashFileSha256(source)){
      provenanceProblems.push(`${s.id}: narration file changed during voice verification`);continue;
    }
    if(timeline){
      const shot=timeline.scenes.filter(shot=>shot?.id===s.id);
      if(shot.length!==1||shot[0].audio!==asset||shot[0].inputAudioSha256!==sha){
        provenanceProblems.push(`${s.id}: timeline is not bound to this narration; rebuild it from current audio`);continue;
      }
    }
    transcripts[s.id]=record.captions;
  }
  const {rows, differences, missingCoverage} = checkVoice(script, transcripts, NUM, threshold, {register});
  const draft=argv.includes('--draft');
  if (!argv.includes('--quiet'))
    for (const r of rows) console.log(r.silent ? `--   ${r.id}: explicitly silent` : r.skipped ? `--   ${r.id}: no usable transcript` : `${r.score >= threshold ? 'ok  ' : 'BAD '} ${r.id}: ${(r.score * 100).toFixed(0)} %${r.missing.length || r.extra.length ? `  not heard «${r.missing.join(' ')}»  extra «${r.extra.join(' ')}»` : ''}`);
  for (const p of differences) console.log(`ERROR ${p}`);
  for (const p of missingCoverage) console.log(`${draft?'PENDING':'ERROR'} ${p}`);
  for (const p of provenanceProblems) console.log(`${draft?'PENDING':'ERROR'} ${p}`);
  if(differences.length)return 1;
  if(provenanceProblems.length)return draft?2:1;
  if(missingCoverage.length){
    console.log('vo-check: voice coverage incomplete; run scripts/transcribe.mjs for every expected voiced scene. This is not a pass.');
    return draft||!rows.some(r=>Number.isFinite(r.score))?2:1;
  }
  return 0;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = main(); }
  catch (e) { console.error('vo-check: '+e.message); process.exitCode = 1; }
}
