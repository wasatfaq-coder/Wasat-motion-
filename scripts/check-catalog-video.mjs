// One encoded frame per KIT_PAGES entry, in Remotion composition order.
import {spawnSync} from 'node:child_process';
import {tsImport} from 'tsx/esm/api';
import {fileURLToPath} from 'node:url';
import {checkCatalogPhone} from './lib/catalog-phone.mjs';
import {readPng} from './lib/png.mjs';
import {ffmpegPassthroughArgs} from './lib/ffmpeg-compat.mjs';
const file = process.argv[2];
if (!file) throw Error('Use node scripts/check-catalog-video.mjs FILE.mp4');
const {KIT_PAGES} = await tsImport('../src/samples/UniversalKitSample.tsx', import.meta.url);
const bytes = 360 * 640 * 3;
const run = spawnSync(
  'ffmpeg',
  [
    '-nostdin',
    '-v',
    'error',
    '-xerror',
    '-i',
    file,
    '-map',
    '0:v:0',
    '-frames:v',
    String(KIT_PAGES.length + 1),
    '-vf',
    'scale=360:640:flags=lanczos',
    ...ffmpegPassthroughArgs(),
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    '-',
  ],
  {maxBuffer: bytes * (KIT_PAGES.length + 2)},
);
if (run.error || run.status !== 0) throw run.error || Error(run.stderr.toString() || 'Decode failed');
if (run.stdout.length !== KIT_PAGES.length * bytes)
  throw Error('Expected exactly ' + KIT_PAGES.length + ' catalogue frames');
let passed = 0;
for (const [i, page] of KIT_PAGES.entries()) {
  const image = {width: 360, height: 640, rgb: run.stdout.subarray(i * bytes, (i + 1) * bytes)};
  const ref = readPng(
    fileURLToPath(new URL('../styles/anatomy/refs/AnatomyUniversal-' + i + '.png', import.meta.url)),
  );
  const {errors, warnings} = checkCatalogPhone(image, page, ref);
  for (const w of warnings) console.warn(page.id, w);
  if (errors.length) {
    console.error(page.id, errors.join(', '));
    process.exitCode = 1;
  } else passed++;
}
console.log(passed + '/' + KIT_PAGES.length + ' catalogue frames passed at 360x640');
