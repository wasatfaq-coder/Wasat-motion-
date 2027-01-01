#!/usr/bin/env node
/**
 * Generates a 4× zoomed joint contact-sheet PNG from a full 1080×1920 rendered frame using ffmpeg
 * (filter-only crop + nearest/lanczos scale + tile, no libfreetype required).
 *
 * Usage:
 *   node scripts/render-joint-crops.mjs --image path/to/frame.png --out out/crops.png --points "120,980;540,1040;780,1090;520,1220" [--box 200] [--scale 4]
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function arg(name, fallback = null) {
  const idx = process.argv.indexOf(`--${name}`);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback;
}

const imagePath = arg('image');
const outPath = arg('out');
const pointsRaw = arg('points', '540,1040');
const boxSize = Number(arg('box', '220'));
const scale = Number(arg('scale', '4'));
if (!Number.isInteger(boxSize) || boxSize < 64 || boxSize > 480 || !Number.isInteger(scale) || scale < 2 || scale > 6)
  throw new Error('Expected integer --box 64..480 and --scale 2..6');

if (!imagePath || !outPath) {
  console.error('Usage: node scripts/render-joint-crops.mjs --image <frame.png> --out <sheet.png> --points "x,y;x,y;..." [--box 220] [--scale 4]');
  process.exit(1);
}
if (!fs.existsSync(imagePath)) {
  console.error(`ERROR: image not found: ${imagePath}`);
  process.exit(1);
}

const points = pointsRaw
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((pair) => {
    if (!/^[^,\s]+\s*,\s*[^,\s]+$/.test(pair)) throw new Error('Expected a pair x,y');
    const [xs, ys] = pair.split(',').map((v) => Number(v.trim()));
    if (!Number.isFinite(xs) || !Number.isFinite(ys)) {
      throw new Error(`Invalid coordinate pair: "${pair}"`);
    }
    return [Math.round(xs), Math.round(ys)];
  });

if (points.length === 0) {
  throw new Error('No crop points provided');
}

// Probe source dimensions via ffprobe
const probe = execFileSync(
  'ffprobe',
  ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', imagePath],
  {encoding: 'utf8'},
).trim();
const [srcW, srcH] = probe.split('x').map(Number);
if (!Number.isFinite(srcW) || !Number.isFinite(srcH) || srcW <= 0 || srcH <= 0) {
  throw new Error(`Could not probe dimensions of ${imagePath}: "${probe}"`);
}

if (boxSize > Math.min(srcW,srcH) || points.some(([x,y])=>x<0 || y<0 || x>=srcW || y>=srcH))
  throw new Error('Crop box must fit and points must lie inside the source PNG');

fs.mkdirSync(path.dirname(path.resolve(outPath)), {recursive: true});

const outCell = boxSize * scale;
const cols = points.length === 1 ? 1 : Math.min(2, points.length);
const rows = Math.ceil(points.length / cols);

// Build filter_complex cropping each joint centered on (x,y), drawing a subtle coral crosshair, scaling up, and tiling
const parts = [];
const labels = [];
points.forEach(([px, py], i) => {
  const half = Math.floor(boxSize / 2);
  const cx = Math.max(0, Math.min(srcW - boxSize, px - half));
  const cy = Math.max(0, Math.min(srcH - boxSize, py - half));
  const localX = Math.max(0, Math.min(boxSize - 1, px - cx));
  const localY = Math.max(0, Math.min(boxSize - 1, py - cy));
  const label = `c${i}`;
  parts.push(
    `[0:v]crop=${boxSize}:${boxSize}:${cx}:${cy},drawbox=x=${Math.max(0, localX - 4)}:y=${Math.max(0, localY - 4)}:w=9:h=9:color=0xE2563F@0.85:t=1,scale=${outCell}:${outCell}:flags=neighbor[${label}]`,
  );
  labels.push(`[${label}]`);
});

let filterComplex;
if (points.length === 1) {
  filterComplex = `${parts[0]};${labels[0]}copy[out]`;
} else {
  const padded = [...labels];
  while (padded.length < cols * rows) {
    const padLabel = `pad${padded.length}`;
    parts.push(`color=c=0xF5F1E8:s=${outCell}x${outCell}[${padLabel}]`);
    padded.push(`[${padLabel}]`);
  }
  const rowLabels = [];
  for (let r = 0; r < rows; r++) {
    const slice = padded.slice(r * cols, (r + 1) * cols);
    if (slice.length === 1) {
      rowLabels.push(slice[0]);
    } else {
      const rl = `r${r}`;
      parts.push(`${slice.join('')}hstack=inputs=${slice.length}[${rl}]`);
      rowLabels.push(`[${rl}]`);
    }
  }
  if (rowLabels.length === 1) {
    filterComplex = `${parts.join(';')};${rowLabels[0]}copy[out]`;
  } else {
    filterComplex = `${parts.join(';')};${rowLabels.join('')}vstack=inputs=${rowLabels.length}[out]`;
  }
}

execFileSync(
  'ffmpeg',
  ['-hide_banner', '-loglevel', 'error', '-y', '-i', imagePath, '-filter_complex', filterComplex, '-map', '[out]', '-frames:v', '1', outPath],
  {stdio: 'inherit'},
);

console.log(`render-joint-crops: wrote ${outPath} (${points.length} crop(s), ${boxSize}px @ ${scale}x = ${outCell}px each, grid ${cols}x${rows})`);
