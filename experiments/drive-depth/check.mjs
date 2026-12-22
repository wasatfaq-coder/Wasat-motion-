import assert from 'node:assert/strict';
import {spawn, execFileSync} from 'node:child_process';
import {once} from 'node:events';

// This is a pixel test of the actual encoded trials. Independent expectations
// for the 1080 x 1920 framing, pin travel and the fixed orthographic camera.
const w = 360, h = 640, bytes = w * h * 3;
function expected(f, depth, pinZ) {
  const phase = 2 * Math.PI * f / 180;
  const x = 118 * Math.sin(phase), y = -164 + 118 * Math.cos(phase);
  const a = depth ? -0.55 : 0, b = depth ? 0.19 : 0;
  const u = x * Math.cos(a) + pinZ * Math.sin(a);
  const z = -x * Math.sin(a) + pinZ * Math.cos(a);
  const v = y * Math.cos(b) - z * Math.sin(b);
  return [(484 + 0.94 * u) / 3, (990 - 0.94 * v) / 3];
}

async function measure(file, depth) {
  const {streams: [video]} = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,avg_frame_rate,nb_frames', '-of', 'json', file,
  ], {encoding: 'utf8'}));
  assert.equal(video.width, 1080);
  assert.equal(video.height, 1920);
  assert.equal(video.avg_frame_rate, '60/1');
  assert.equal(Number(video.nb_frames), 180);
  const decoder = spawn('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'scale=360:640',
    '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {stdio: ['ignore', 'pipe', 'inherit']});
  const done = once(decoder, 'close');
  const data = Buffer.alloc(bytes);
  const centers = [];
  let at = 0, worst = 0, worstFace = 0;
  for await (const chunk of decoder.stdout) {
    for (let k = 0; k < chunk.length;) {
      const n = Math.min(chunk.length - k, bytes - at);
      chunk.copy(data, at, k, k + n);
      at += n;
      k += n;
      if (at !== bytes) continue;
      at = 0;
      let sx = 0, sy = 0, count = 0;
      let fx = 0, fy = 0, face = 0;
      for (let i = 170 * w; i < 490 * w; i++) {
        const r = data[i * 3];
        if (r > 140 && r - data[i * 3 + 1] > 67 && r - data[i * 3 + 2] > 70) {
          sx += (i % w) + 0.5;
          sy += Math.floor(i / w) + 0.5;
          count++;
          // The lit cap has red 232, the side wall 177 before compression.
          if (r > 200) {
            fx += (i % w) + 0.5;
            fy += Math.floor(i / w) + 0.5;
            face++;
          }
        }
      }
      const f = centers.length;
      assert.ok(count > 40, file + ' missing pin at ' + f);
      assert.ok(face > 25, file + ' missing face at ' + f);
      // The cylinder runs from Z=44 to 54; the face is a plane 0.12 beyond it.
      const [x, y] = expected(f, depth, 49);
      const [tx, ty] = expected(f, depth, 54.12);
      worstFace = Math.max(worstFace, Math.hypot(fx / face - tx, fy / face - ty));
      const error = Math.hypot(sx / count - x, sy / count - y);
      worst = Math.max(worst, error);
      centers.push([sx / count, sy / count]);
    }
  }
  assert.equal((await done)[0], 0);
  assert.equal(at, 0);
  assert.equal(centers.length, 180);
  console.log(file, 'maximum pin error (px)', worst.toFixed(3), 'face', worstFace.toFixed(3));
  assert.ok(worst < 1 && worstFace < 1, 'pin drift on ' + file);
  return centers;
}
const files = process.argv.slice(2);
assert.equal(files.length, 3, 'pass SVG, front 3D and oblique 3D MP4s in that order');
const svg = await measure(files[0], false);
const front = await measure(files[1], false);
await measure(files[2], true);
const delta = Math.max(...svg.map(([x, y], i) => Math.hypot(front[i][0] - x, front[i][1] - y)));
console.log('front view difference (px)', delta.toFixed(3));
assert.ok(delta < 1);
