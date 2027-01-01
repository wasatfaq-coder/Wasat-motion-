// Download through curl (proxy support). Never expose a partial model to transcription.
import path from 'node:path';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync, spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {installWhisperCpp} from '@remotion/install-whisper-cpp';

const largeV3 = {
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3.bin',
  size: 3095033483,
  sha256: '64d182b440b98d5203c4f9bd541544d84c605196c4f7b845dfa11fb23594d1e2',
};

async function verified(file, spec) {
  if (fs.statSync(file, {throwIfNoEntry: false})?.size !== spec.size) return false;
  const digest = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) digest.update(chunk);
  return digest.digest('hex') === spec.sha256;
}

function download(url, file) {
  execFileSync('curl', ['-fsSL', '--retry', '4', '--output', file, url], {stdio: 'inherit'});
}

export async function ensureModel(model, spec = largeV3, fetchFile = download) {
  if (await verified(model, spec)) return;
  const tmp = fs.mkdtempSync(path.join(path.dirname(model), '.download-'));
  const part = path.join(tmp, 'model.bin');
  try {
    await fetchFile(spec.url, part);
    if (!await verified(part, spec)) throw Error('Whisper model size or SHA-256 mismatch');
    fs.renameSync(part, model);
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true});
  }
}

// The pinned CLI returns success and empty JSON for inputs of one second or less.
export function checkInference(output, timings, hasSample) {
  const segments = output?.transcription;
  if (!Array.isArray(segments)) throw Error('Whisper smoke did not return a transcription');
  if (hasSample) {
    const words = segments.map(segment => segment.text).join(' ');
    if (!/\bcountry\b/i.test(words)) throw Error('Whisper did not recognize the bundled speech sample');
  } else {
    // Binary-only distributions have no sample. Silence has no expected words.
    for (const phase of ['encode', 'decode']) {
      const match = timings.match(new RegExp(phase + ' time\\s*=\\s*([0-9.]+)\\s*ms'));
      if (!(Number(match?.[1]) > 0)) throw Error('Whisper smoke skipped ' + phase);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const to = path.join(process.cwd(), 'whisper.cpp');
  await installWhisperCpp({to, version: '1.5.5'});
  const model = path.join(to, 'ggml-large-v3.bin');
  await ensureModel(model);
  const sample = path.join(to, 'samples', 'jfk.wav');
  const hasSample = fs.existsSync(sample);
  const tmp = fs.mkdtempSync(path.join(to, '.smoke-'));
  try {
    const wav = path.join(tmp, 'test.wav');
    if (hasSample) fs.copyFileSync(sample, wav);
    else execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono', '-t', '3', wav]);
    const smoke = spawnSync(path.join(to, process.platform === 'win32' ? 'main.exe' : 'main'),
      ['-m', model, '-f', wav, '-l', hasSample ? 'en' : 'ru', '-oj'], {encoding: 'utf8'});
    if (smoke.error) throw smoke.error;
    if (smoke.status !== 0) throw Error('Whisper inference failed: ' + smoke.stderr);
    checkInference(JSON.parse(fs.readFileSync(wav + '.json', 'utf8')), smoke.stderr, hasSample);
    console.log(hasSample ? 'Bundled speech recognized' : 'Whisper encoder and decoder exercised');
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true});
  }
  console.log('whisper ready in', to);
}
