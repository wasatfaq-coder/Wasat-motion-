// Optional measurement on the encoded, uncaptioned study. No render, voice or repository audit.
import {spawn, spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tsImport} from 'tsx/esm/api';

const {SAFE} = await tsImport('../src/theme/layout.ts', import.meta.url);
const {FORMAT} = await tsImport('../src/theme/format.ts', import.meta.url);
export const samples = [0, 65, 149, 150, 224, 299, 300, 378, 449, 450, 525, 599, 600, 675, 749];
const w = 360,
  h = 640,
  bytes = w * h * 3;
const left = Math.floor((SAFE.left * w) / FORMAT.width),
  right = w - Math.floor((SAFE.right * w) / FORMAT.width);
const top = Math.floor((SAFE.top * h) / FORMAT.height),
  bottom = h - Math.floor((SAFE.bottom * h) / FORMAT.height);

// The thresholds below describe these five shots only. Background is the flat paper at the top left.
export function readPlate(rgb) {
  if (rgb.length !== bytes) throw Error('Expected one RGB24 phone frame');
  let x0 = w,
    x1 = -1,
    y0 = h,
    y1 = -1,
    ink = 0,
    accent = 0,
    accentY = 0,
    result = 0,
    chip = 0,
    print = 0;
  for (let i = 0; i < bytes; i += 3) {
    const r = rgb[i],
      g = rgb[i + 1],
      b = rgb[i + 2];
    if (Math.max(Math.abs(r - rgb[0]), Math.abs(g - rgb[1]), Math.abs(b - rgb[2])) <= 45) continue;
    const x = (i / 3) % w,
      y = Math.floor(i / 3 / w);
    x0 = Math.min(x, x0);
    x1 = Math.max(x, x1);
    y0 = Math.min(y, y0);
    y1 = Math.max(y, y1);
    if (r < 135 && g < 135 && b < 140) ink++;
    if (r > 150 && r - g > 54) {
      accent++;
      accentY += y;
      if (x < 112 && y > 250 && y < 325) result++;
      if (x > 125 && x < 165 && y > 360 && y < 392) chip++;
      if (x > 198 && x < 251 && y > 330 && y < 350) print++;
    }
  }
  if (ink < 250) throw Error('Missing drawing or weak contour');
  if (x0 < left || x1 >= right || y0 < top || y1 >= bottom) throw Error('Drawing outside safe area');
  return {
    x0,
    y0,
    x1,
    y1,
    width: x1 - x0 + 1,
    height: y1 - y0 + 1,
    ink,
    accent,
    accentY: accent ? accentY / accent : null,
    result,
    chip,
    print,
  };
}

export function checkPlates(rows) {
  if (rows.length !== samples.length) throw Error('Missing phone samples');
  const require = (ok, issue) => {
    if (!ok) throw Error(issue);
  };
  for (const [i, p] of rows.entries()) {
    const ref = rows[i - (i % 3)];
    require(Math.abs(p.y1 - ref.y1) <= 3, 'Unstable base at frame ' + samples[i]);
    require(i >= 12 ? p.height > 300 : p.width >= 240, 'Small subject at frame ' + samples[i]);
  }
  require(rows.slice(0, 3).every((p) => p.accent > 35) &&
    rows[0].y0 - rows[1].y0 > 25 &&
    rows[1].y0 - rows[2].y0 > 25, 'Lid or pivot missing');
  require(rows[3].chip < 10 &&
    rows[5].chip > 45 &&
    rows[3].y0 - rows[5].y0 > 100, 'GPU layers or die missing');
  const [a, b, c] = rows.slice(6, 9);
  require(a.accent > 60 &&
    b.accent > 60 &&
    b.accentY - a.accentY > 25 &&
    a.result + b.result + a.print + b.print < 12 &&
    c.result > 250 &&
    c.print > 10, 'Stamp action or print missing');
  require(rows.slice(9, 12).every((p) => p.accent > 45) &&
    rows[9].y0 - rows[11].y0 > 24, 'Hatch or strut missing');
  require(rows[14].x1 - rows[12].x1 > 40, 'Pointing hand did not extend');
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, {maxBuffer: bytes * 16});
  if (r.error) throw r.error;
  if (r.status !== 0) throw Error(r.stderr.toString() || cmd + ' failed');
  return r.stdout;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, mode] = process.argv.slice(2);
  if (!file || (mode && mode !== '--samples'))
    throw Error('Use node scripts/check-art-study.mjs FILE.mp4 [--samples]');
  const input = resolve(file);
  const meta = JSON.parse(
    run('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height,nb_frames,avg_frame_rate',
      '-of',
      'json',
      input,
    ]),
  ).streams[0];
  const [rate, denom] = meta.avg_frame_rate.split('/').map(Number);
  if (
    +meta.nb_frames !== (mode ? samples.length : 750) ||
    rate / denom !== FORMAT.fps ||
    meta.width * h !== meta.height * w
  )
    throw Error('Unexpected study duration, rate or aspect ratio');
  // Keep one frame in memory. An unsafe position between the selected poses is still an error.
  const decoder = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-xerror',
      '-i',
      input,
      '-map',
      '0:v:0',
      '-vf',
      'scale=360:640:flags=lanczos',
      '-vsync',
      '0',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-',
    ],
    {stdio: ['ignore', 'pipe', 'inherit']},
  );
  const done = new Promise((resolve) => {
    decoder.once('error', resolve);
    decoder.once('close', resolve);
  });
  const rgb = Buffer.alloc(bytes);
  const rows = [];
  let used = 0,
    count = 0,
    base;
  try {
    for await (const part of decoder.stdout) {
      for (let offset = 0; offset < part.length; ) {
        const n = Math.min(part.length - offset, bytes - used);
        part.copy(rgb, used, offset, offset + n);
        used += n;
        offset += n;
        if (used < bytes) continue;
        const frame = mode ? samples[count] : count;
        const plate = readPlate(rgb);
        if (frame % 150 === 0) base = plate.y1;
        if (Math.abs(plate.y1 - base) > 3) throw Error('Unstable base at frame ' + frame);
        if (samples.includes(frame)) rows.push({frame, ...plate});
        count++;
        used = 0;
      }
    }
  } catch (error) {
    decoder.kill();
    throw Error('Decode ' + count + ': ' + error.message);
  }
  if ((await done) !== 0 || count !== +meta.nb_frames || used !== 0) throw Error('Incomplete frame stream');
  checkPlates(rows);
  console.table(rows);
  console.log(
    count +
      ' decoded frames passed the phone bounds check, including 15 action samples. Review the pictures independently.',
  );
}
