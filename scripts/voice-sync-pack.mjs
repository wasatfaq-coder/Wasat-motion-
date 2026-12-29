#!/usr/bin/env node
/**
 * Stage 5 Voiceover & Word-Caption Pipeline Helper.
 *
 * Modes:
 *   --check [--topic <slug>]
 *     Validates voiceover-script.json (Russian TTS readiness: zero raw digits, exact hedge preservation,
 *     WPM pacing within approved scope duration, matching scene IDs) AND verifies current silent caption pages.
 *
 *   --apply-voiced --topic <slug>
 *     Switches a topic from silent to voiced ONLY when real playable narrator MP3s exist for every scene
 *     at public/<slug>/audio/vo/<scene>.mp3. Refuses to fabricate audio or transcripts.
 *     Steps performed when real audio is present:
 *       1) Runs scripts/transcribe.mjs --topic <slug>
 *       2) Updates script.json + visual-register.json (audioMode="voiced", referenceBeats[].clause)
 *       3) Builds voiced word-level timeline via scripts/build-timeline.mjs --topic <slug>
 *       4) Verifies audio + transcript alignment via scripts/vo-check.mjs --topic <slug> --timeline ...
 */
import fs from 'node:fs';
import {anchorProblems,retimeDirection,retentionFromEvents} from './lib/event-timing.mjs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {
  containsSpeechPhrase,
  hasSpeechNumber,
  normalizeSpeechWord,
  sceneSpokenText,
  speechNumberMap,
  speechWords,
} from './lib/speech-tokens.mjs';
import {voiceDurationMs} from './lib/audio-provenance.mjs';
import {argOf} from './lib/topic.mjs';

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

export function estimateCaptionLines(text, maxWidth = 840, charWidth = 43, gap = 18) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  let lines = 1;
  let x = 0;
  for (const w of words) {
    const ww = w.length * charWidth;
    if (x > 0 && x + gap + ww > maxWidth) {
      lines++;
      x = ww;
    } else {
      x = x > 0 ? x + gap + ww : ww;
    }
  }
  return lines;
}

export function validateVoiceoverManifest(root, slug) {
  const content = path.resolve(root, 'projects', slug, 'content');
  const silentScript = readJson(path.join(content, 'script.json'));
  const voiceScriptPath = path.join(content, 'voiceover-script.json');
  const timingPath = path.join(content, 'timing.json');
  const timelinePath = path.resolve(root, 'src', 'projects', slug, 'data', 'timeline.json');
  const problems = [];

  if (!fs.existsSync(voiceScriptPath)) {
    return {slug, ok: false, problems: [`missing ${voiceScriptPath}`], scenes: []};
  }
  const voiceScript = readJson(voiceScriptPath);
  const timing = fs.existsSync(timingPath) ? readJson(timingPath) : {};
  const timeline = fs.existsSync(timelinePath) ? readJson(timelinePath) : null;
  const numMap = speechNumberMap(timing.spokenNumbers);

  if (voiceScript.audioMode !== 'voiced') {
    problems.push(`${slug}: voiceover-script.json must declare audioMode = "voiced"`);
  }
  if (voiceScript.mainClaim !== silentScript.mainClaim) {
    problems.push(`${slug}: voiceover-script.json mainClaim disagrees with script.json`);
  }

  const silentIds = (silentScript.scenes ?? []).map((s) => s.id);
  const voiceIds = (voiceScript.scenes ?? []).map((s) => s.id);
  if (silentIds.length !== voiceIds.length || silentIds.some((id, i) => id !== voiceIds[i])) {
    problems.push(`${slug}: voiceover-script.json scene order disagrees with script.json`);
  }

  if (!voiceIds.length || new Set(voiceIds).size !== voiceIds.length || voiceIds.some(id => !id))
    problems.push(slug + ': missing or duplicate scene IDs');
  if (!timeline?.scenes?.length || timeline.fps !== 60 || timeline.scenes.length !== silentIds.length ||
      timeline.scenes.some((s, i) => s.id !== silentIds[i] || !Number.isSafeInteger(s.durationInFrames) || s.durationInFrames <= 0))
    problems.push(slug + ': missing or inconsistent timeline');
  const sceneSummaries = [];
  for (const scene of voiceScript.scenes ?? []) {
    const spoken = sceneSpokenText(scene);
    const words = speechWords(spoken);
    if (!words.length) {
      problems.push(`${slug}/${scene.id}: empty TTS narration`);
      continue;
    }
    const rawDigits = words.filter(hasSpeechNumber);
    if (rawDigits.length && !rawDigits.every((d) => Object.hasOwn(numMap, normalizeSpeechWord(d)))) {
      problems.push(`${slug}/${scene.id}: raw digits in TTS (${rawDigits.join(', ')}) — spell out in Russian words`);
    }
    if (scene.hedge && !containsSpeechPhrase(spoken, scene.hedge)) {
      problems.push(`${slug}/${scene.id}: hedge "${scene.hedge}" missing verbatim in TTS`);
    }
    for (const problem of anchorProblems(scene)) problems.push(`${slug}/${scene.id}: ${problem}`);
    const silentShot = timeline?.scenes?.find((s) => s.id === scene.id);
    const sec = silentShot ? silentShot.durationInFrames / (timeline.fps || 60) : 8;
    const wpm = Number(((words.length / sec) * 60).toFixed(1));
    if (wpm > 185) {
      problems.push(`${slug}/${scene.id}: TTS pacing ${wpm} WPM exceeds comfortable 185 WPM ceiling`);
    }
    const mp3 = path.resolve(root, 'public', slug, 'audio', 'vo', `${scene.id}.mp3`);
    let hasPlayableAudio = false;
    if (fs.existsSync(mp3)) {
      try {
        voiceDurationMs(mp3);
        hasPlayableAudio = true;
      } catch {
        hasPlayableAudio = false;
      }
    }
    sceneSummaries.push({
      id: scene.id,
      ttsWords: words.length,
      wpm,
      hasPlayableAudio,
      silentCaptionPages: silentShot?.pages?.length ?? 0,
    });
  }

  // Also check silent caption pages in current timeline.json (must fit strictly in 2 lines inside y=262..450)
  if (timeline?.audioMode === 'silent' && Array.isArray(timeline.scenes)) {
    for (const shot of timeline.scenes ?? []) {
      if (!Array.isArray(shot.pages) || shot.pages.length < 2) {
        problems.push(`${slug}/${shot.id}: silent timeline needs timed visual caption pages (>= 2 per scene)`);
        continue;
      }
      for (const page of shot.pages) {
        const estLines = estimateCaptionLines(page.text);
        if (!page.text || estLines > 2) {
          problems.push(`${slug}/${shot.id}: caption page "${page.text}" wraps to ${estLines} lines (max 2 lines for y=262..450)`);
        }
        if (page.startFrame < 0 || page.endFrame > shot.durationInFrames || page.endFrame <= page.startFrame) {
          problems.push(`${slug}/${shot.id}: invalid caption page bounds [${page.startFrame}, ${page.endFrame}]`);
        }
      }
    }
  }

  return {
    slug,
    ok: problems.length === 0,
    currentAudioMode: timeline?.audioMode ?? null,
    audioReadyForVoicedSwitch: problems.length===0 && sceneSummaries.length > 0 && sceneSummaries.every((s) => s.hasPlayableAudio),
    scenes: sceneSummaries,
    problems,
  };
}

function runStep(cmd, args, cwd) {
  const res = spawnSync(cmd, args, {cwd, encoding: 'utf8', stdio: 'inherit'});
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${args.join(' ')}`);
  }
}

export function applyVoicedMode(root, slug) {
  const check = validateVoiceoverManifest(root, slug);
  if (!check.ok) {
    throw new Error(`Fix voiceover manifest first:\n${check.problems.join('\n')}`);
  }
  const missing = check.scenes.filter((s) => !s.hasPlayableAudio).map((s) => `public/${slug}/audio/vo/${s.id}.mp3`);
  if (missing.length) {
    throw new Error(
      `Cannot switch ${slug} to voiced mode without real playable narrator audio files:\n  - ${missing.join('\n  - ')}\nRecord or synthesize real MP3 files first; never forge audio or transcripts.`
    );
  }
  const content = path.resolve(root, 'projects', slug, 'content');
  const voiceScript = readJson(path.join(content, 'voiceover-script.json'));
  const regPath = path.join(content, 'visual-register.json');
  const reg = readJson(regPath);

  const scriptPath=path.join(content,'script.json');
  const timelinePath=path.join(root,'src','projects',slug,'data','timeline.json');
  const original=readJson(scriptPath);
  const planPath=path.join(content,'directing-plan.json');
  const plan=readJson(planPath);
  const retentionPath=path.join(content,'retention.json');
  const backup=[scriptPath,regPath,timelinePath,planPath,retentionPath].map(file=>[file,fs.readFileSync(file)]);
  for(const [i,scene] of voiceScript.scenes.entries()){
    const prior=original.scenes[i];
    scene.authoredMotion=prior.authoredMotion??{durationInFrames:prior.durationInFrames,beats:prior.beats};
  }
  try {
    fs.writeFileSync(path.join(content, 'script.json'), JSON.stringify(voiceScript, null, 2) + '\n');
    reg.eventDirection.trackSync.mode = 'voiced';
    reg.eventDirection.referenceGate.mode = 'voiced';
    for (const scene of voiceScript.scenes) {
      const dirScene = reg.eventDirection.scenes[scene.id];
      const spoken = sceneSpokenText(scene);
      if (dirScene?.referenceBeats?.length===1) {
        dirScene.referenceBeats[0].clause = spoken;
      }
    }
    fs.writeFileSync(regPath, JSON.stringify(reg, null, 2) + '\n');

    runStep(process.execPath, ['scripts/transcribe.mjs', '--topic', slug], root);
    runStep(process.execPath, ['scripts/build-timeline.mjs', '--topic', slug], root);
    runStep(
      process.execPath,
      ['scripts/vo-check.mjs', '--topic', slug, '--timeline', path.join('src', 'projects', slug, 'data', 'timeline.json')],
      root
    );
    const timeline=readJson(timelinePath);
    retimeDirection(timeline,plan,reg);
    fs.writeFileSync(retentionPath,JSON.stringify(retentionFromEvents(timeline,reg),null,2)+'\n');
    fs.writeFileSync(planPath,JSON.stringify(plan,null,2)+'\n');
    fs.writeFileSync(regPath,JSON.stringify(reg,null,2)+'\n');
  } catch(error) {
    for(const [file,data] of backup)fs.writeFileSync(file,data);
    throw error;
  }
  return {slug, switchedToVoiced: true};
}

function main() {
  const argv = process.argv.slice(2);
  const single = argOf(process.argv, 'topic', null);
  const topics = single ? [single] : fs.readdirSync('projects', {withFileTypes: true})
    .filter(d => d.isDirectory() && fs.existsSync(path.join('projects', d.name, 'content', 'voiceover-script.json')))
    .map(d => d.name).sort();
  if (!topics.length) throw Error('No voiceover manifests to check. Use npm run check:kit for the diagnostic topic.');
  if (argv.includes('--apply-voiced')) {
    if (!single) throw new Error('Pass --topic <slug> with --apply-voiced');
    const out = applyVoicedMode(process.cwd(), single);
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  const results = topics.map((slug) => validateVoiceoverManifest(process.cwd(), slug));
  console.log(JSON.stringify(results, null, 2));
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (e) {
    console.error('voice-sync-pack:', e.message);
    process.exitCode = 1;
  }
}
