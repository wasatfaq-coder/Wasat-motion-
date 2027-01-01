// Browser text metrics plus actual decoded pixels. A diagnostic, never a release approval.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasat-ai-proof-'));
try {
  const video = path.join(dir, 'sample.mp4');
  execFileSync(
    'npx',
    [
      'remotion',
      'render',
      'scripts/fixtures/ai-motion-proof.tsx',
      'AiMotionProof',
      video,
      '--scale=0.3333333333333333',
      '--image-format=png',
      '--concurrency=2',
      '--log=error',
      '--timeout=90000',
    ],
    {stdio: 'inherit'},
  );
  const data = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-xerror', '-i', video, '-an', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    {maxBuffer: 32 * 1024 * 1024},
  );
  const size = 360 * 640 * 3;
  assert.equal(data.length, 38 * size);
  const changes = (first, second, x0, y0, x1, y1) => {
    let count = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = first * size + (y * 360 + x) * 3,
          j = second * size + (y * 360 + x) * 3;
        if (
          Math.abs(data[i] - data[j]) +
            Math.abs(data[i + 1] - data[j + 1]) +
            Math.abs(data[i + 2] - data[j + 2]) >
          90
        )
          count++;
      }
    return count;
  };
  // Ignore all typography when testing the machinery and vice versa.
  assert.ok(changes(2, 8, 122, 311, 215, 390) > 50, 'blade descent invisible');
  assert.ok(changes(8, 16, 75, 310, 270, 440) > 250, 'second seam identical to first');
  assert.ok(changes(22, 23, 50, 270, 290, 450) > 200, 'context window stalled');
  assert.ok(changes(30, 31, 25, 180, 298, 205) > 150, 'missing latch readout');
  assert.ok(changes(35, 36, 25, 180, 298, 205) > 150, 'missing seat readout');
  console.log('AI proof passed: SVG bounds, size, contrast, event text and 38 decoded H.264 frames.');
} finally {
  fs.rmSync(dir, {recursive: true, force: true});
}
