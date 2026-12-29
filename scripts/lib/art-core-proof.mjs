import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {readPng, shrink} from './png.mjs';
import {checkCatalogPhone, phoneStats} from './catalog-phone.mjs';

// A control image for every kit module, including the studies outside KIT_PAGES.
export const views = {
  organic: 'fruit', data: 'balance', document: 'docs', mapTable: 'map', timeline: 'chron',
  symbols: 'trapdoor', nature: 'drops', crowd: 'crowd', device: 'monitor', money: 'cash',
  units: 'units', character: 'walker', crank: 'crank', switch: 'switch', signal: 'signal',
  cutaway: 'cutaway-study', cascade: 'cascade', actorMechanism: 'actor-mechanism',
};
export const extras = ['units', 'walker', 'crank', 'switch', 'signal', 'gears', 'hinges', 'finish', 'stride', 'landing', 'cutaway-study', 'cascade', 'actor-mechanism'];

// Measure real edge contrast across the same neighbouring pixels after decoding.
// Ignore captions so text cannot rescue a missing diagram. This is a regression
// signal, not a recognizability score or an independent artistic verdict.
export function edgeRetention(before, after) {
  for (const img of [before, after])
    if (img.width !== 360 || img.height !== 640 || img.rgb.length !== 360 * 640 * 3)
      throw Error('Expected 360x640 RGB');
  let edges = 0, retained = 0;
  for (let y = 170; y < 490; y++) {
    for (let x = 1; x < 360; x++) {
      const i = (360 * y + x) * 3 + 1;
      for (const step of [3, 1080]) {
        const delta = before.rgb[i] - before.rgb[i - step];
        if (Math.abs(delta) < 70) continue;
        edges++;
        if ((after.rgb[i] - after.rgb[i - step]) / delta >= 0.55) retained++;
      }
    }
  }
  return edges < 300 ? 0 : retained / edges;
}

function extraIssues(id, image) {
  // StudyFrame has live titles and notes. Count only the drawing. Dark clothes
  // have small highlights, unlike the white planar faces of the kit objects.
  const stats = phoneStats({width: 360, height: 320, rgb: image.rgb.subarray(170 * 1080, 490 * 1080)});
  const issues = [];
  if (stats.ink < 500 || stats.middle < 900 || stats.light < 150) issues.push('missing contour or shading');
  if (id !== 'finish' && stats.coral < 150) issues.push('missing working accent');
  if (!['gears', 'hinges', 'finish'].includes(id) && (stats.left < 21 || stats.right >= 302 || stats.top < 3 || stats.bottom >= 308))
    issues.push('cropped working part');
  return issues;
}

// Render the actual showcase once in sequence order. Retain the full-size PNG
// inputs for the existing colour, duplicate-page and reference checks.
export function renderPhoneProof(dir, pages, refs, browser) {
  const raw = fs.mkdtempSync(path.join(dir, 'source-'));
  const cli = ['remotion', 'render', 'experiments/art-core/entry.tsx', 'AnatomyArtCore', raw,
    '--sequence', '--image-format=png', '--concurrency=2', '--log=error', '--overwrite'];
  if (browser) cli.push('--browser-executable=' + browser);
  execFileSync('npx', cli, {stdio: 'inherit'});
  const files = fs.readdirSync(raw).filter(f => f.endsWith('.png')).sort((a, b) => a.localeCompare(b, 'en', {numeric: true}));
  const ids = [...pages.map(p => p.id), ...extras];
  if (new Set(ids).size !== ids.length) throw Error('Duplicate art-core view ID would overwrite a proof');
  if (files.length !== ids.length) throw Error('Incomplete art-core render');
  files.forEach((file, i) => fs.renameSync(path.join(raw, file), path.join(dir, 'f' + i + '.png')));
  fs.rmSync(raw, {recursive: true});
  const run = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], {stdio: 'inherit'});
  const movie = path.join(dir, 'catalogue-h264.mp4');
  // Unrelated poses: one keyframe per image, no prediction across cuts.
  run('-start_number', '0', '-i', path.join(dir, 'f%d.png'), '-frames:v', String(ids.length),
    '-vf', 'scale=360:640:flags=area', '-c:v', 'libx264', '-g', '1', '-crf', '26', '-pix_fmt', 'yuv420p', movie);
  const decoded = fs.mkdtempSync(path.join(dir, 'decoded-'));
  run('-i', movie, '-pix_fmt', 'rgb24', '-start_number', '0', path.join(decoded, '%d.png'));
  if (fs.readdirSync(decoded).length !== ids.length) throw Error('Incomplete H.264 decode');
  const errors = [];
  for (const [i, id] of ids.entries()) {
    const file = path.join(dir, 'h264-' + id + '.png');
    fs.renameSync(path.join(decoded, i + '.png'), file);
    const phone = readPng(file);
    const ratio = edgeRetention(shrink(readPng(path.join(dir, 'f' + i + '.png')), 3), phone);
    const issues = pages[i]
      ? checkCatalogPhone(phone, pages[i], readPng(path.join(refs, 'AnatomyUniversal-' + i + '.png')))
      : {errors: extraIssues(id, phone), warnings: []};
    if (ratio < 0.9) errors.push(id + ': lost edge contrast');
    for (const e of [...issues.errors, ...issues.warnings]) errors.push(id + ': ' + e);
    console.log('H.264 360x640', id, 'strong edges retained', (ratio * 100).toFixed(1) + '%');
  }
  fs.rmdirSync(decoded);
  if (errors.length) throw Error(errors.join('\n'));
}
