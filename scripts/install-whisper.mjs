// Download through curl (proxy support). Never expose a partial model to transcription.
import path from 'node:path';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const to = path.join(process.cwd(), 'whisper.cpp');
  await installWhisperCpp({to, version: '1.5.5'});
  const model = path.join(to, 'ggml-large-v3.bin');
  await ensureModel(model);
  // A local silence clip tests decoding, model load and inference without a voice service.
  const tmp = fs.mkdtempSync(path.join(to, '.smoke-'));
  try {
    const wav = path.join(tmp, 'silence.wav');
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono', '-t', '1', wav]);
    execFileSync(path.join(to, process.platform === 'win32' ? 'main.exe' : 'main'),
      ['-m', model, '-f', wav, '-l', 'ru', '-oj'], {stdio: 'inherit'});
    const result = JSON.parse(fs.readFileSync(wav + '.json', 'utf8'));
    if (!Array.isArray(result.transcription)) throw Error('Whisper smoke did not return a transcription');
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true});
  }
  console.log('whisper ready in', to);
}
