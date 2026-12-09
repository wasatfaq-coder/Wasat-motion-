// Transcribes the voice files of a topic with whisper.cpp; writes <content>/transcripts/<scene>.json
// Usage: node scripts/transcribe.mjs [scene-01 ...] --topic <slug>   (no scene ids = all voiced scenes)
// Root cause of a dropped last phrase («Как так?» of scene 07, found by scripts/vo-check.mjs): whisper loses the words
// at the very end of a file that stops right after the last sound. Each file gets PAD_MS of silence appended before
// recognition. Nothing is added at the start (a leading pad moved the first word's timestamps), so all times still
// belong to the original file.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {transcribe, toCaptions} from '@remotion/install-whisper-cpp';
import {requireTopic} from './lib/topic.mjs';
import {inferredAudioMode,sceneAudioMode} from './lib/speech-tokens.mjs';

const PAD_MS = 600;
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : def;
};
const TOPIC = requireTopic('transcribe');
const content = TOPIC.content;
const prefix = TOPIC.prefix;
const voDir = path.join('public', prefix, 'audio/vo');
const whisperPath = path.join(process.cwd(), 'whisper.cpp');
const outDir = path.join(content, 'transcripts');
fs.mkdirSync(outDir, {recursive: true});
const waveDir = path.join('out','wav',TOPIC.slug);
fs.mkdirSync(waveDir, {recursive: true});
const flagValues = new Set(['--topic', '--content', '--public-prefix', '--language']);
const read = file => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
const script = read(path.join(content,'script.json'));
const register = read(path.join(content,'visual-register.json'));
const audioMode = inferredAudioMode(script,register);
const scripted = new Map((script.scenes ?? []).map(scene => [scene.id,scene]));
let ids = argv.filter((a, i) => !a.startsWith('--') && !flagValues.has(argv[i - 1]));
if (!ids.length) ids = scripted.size
  ? [...scripted.values()].filter(scene => sceneAudioMode(scene,audioMode)==='voiced').map(scene=>scene.id)
  : (audioMode==='silent' ? [] : fs.readdirSync(voDir).filter(f=>f.endsWith('.mp3')).map(f=>f.slice(0,-4)));
if (!ids.length) console.log('No voiced scenes to transcribe.');
for (const id of ids) {
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id)) throw new Error('invalid scene id: '+id);
  const scene = scripted.get(id);
  if (sceneAudioMode(scene,audioMode)==='silent') throw new Error('no narrator in silent scene '+id);
  const language = opt('language', null) ?? scene?.asrLanguage ?? script.language ?? 'ru';
  if (!/^[a-z]{2,3}$/.test(language) && language !== 'auto') throw new Error('invalid Whisper language: '+language);
  const wav = path.resolve(waveDir,`${id}.wav`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(voDir, `${id}.mp3`), '-af', `apad=pad_dur=${PAD_MS / 1000}`, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav]);
  const res = await transcribe({
    inputPath: wav, whisperPath, whisperCppVersion: '1.5.5', model: 'large-v3',
    tokenLevelTimestamps: true, language, printOutput: false,
    // whisper.cpp 1.5.5 does not accept a value after --split-on-word, so it is not passed.
  });
  const {captions} = toCaptions({whisperCppOutput: res});
  fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify({id, captions}, null, 2) + '\n');
  console.log(id, captions.map((c) => c.text).join('').trim());
}
