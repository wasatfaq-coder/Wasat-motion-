#!/usr/bin/env node
/**
 * CLI validator for Blueprint Sheet files (*.blueprint.json) and built-in AI mechanism blueprints.
 * Usage:
 *   node scripts/blueprint-check.mjs <file.blueprint.json...>
 *   node scripts/blueprint-check.mjs --topic <slug> [--trajectory]
 *   node scripts/blueprint-check.mjs --ai-kit
 */
import fs from 'node:fs';
import path from 'node:path';
import {tsImport} from 'tsx/esm/api';
import {findRefsTmpLeaks, validateBlueprintSheetJson} from './lib/craft-gate.mjs';

function walkJson(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return walkJson(full);
    return e.name.endsWith('.blueprint.json') ? [full] : [];
  });
}

const args = process.argv.slice(2);
const aiKit = args.includes('--ai-kit');
const topicIdx = args.indexOf('--topic');
const topic = topicIdx >= 0 ? args[topicIdx + 1] : null;

if (topicIdx >= 0 && (!topic || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic) ||
    !fs.existsSync(path.join('projects',topic,'content','visual-register.json')))) {
  throw Error('blueprint-check: expected an existing --topic SLUG');
}
if(args.includes('--trajectory')){
  if(!topic||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic))throw Error('--trajectory requires a valid --topic');
  const content=path.join('projects',topic,'content');
  const {inspectCraftTrajectory}=await import('./lib/craft-trajectory.mjs');
  const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
  const timeline=read(path.join('src','projects',topic,'data','timeline.json'));
  if(!timeline?.scenes?.length){console.error('craft trajectory: no timeline scenes to check');process.exit(2);}
  const r=await inspectCraftTrajectory(process.cwd(),topic,read(path.join(content,'visual-register.json')),timeline,content);
  if(r.issues.length){for(const issue of r.issues)console.error('ERROR '+issue);process.exit(1);}
  console.log(r.reports.length
    ? 'craft trajectory: '+r.reports.reduce((n,x)=>n+x.checkedFrames,0)+' rebuilt frames checked; not a rendered-pixel or universal collision proof'
    : 'craft trajectory: not applicable (no authored ordered mechanism)');
  process.exit(0);
}

const files = [];
if (topic) {
  files.push(...walkJson(path.join('projects', topic, 'content')));
}
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--ai-kit') continue;
  if (a === '--topic') {
    i++;
    continue;
  }
  if (!a.startsWith('--')) files.push(a);
}

const errors = [];
let checked = 0;

for (const file of files) {
  if (!fs.existsSync(file)) {
    errors.push(`${file}: файл не найден`);
    continue;
  }
  const raw = fs.readFileSync(file, 'utf8');
  errors.push(...findRefsTmpLeaks([{file, content: raw}]));
  const parsed = JSON.parse(raw);
  const issues = validateBlueprintSheetJson(parsed);
  for (const msg of issues) errors.push(`${file}: ${msg}`);
  checked++;
}

if (aiKit || (!topic && files.length === 0)) {
  const mod = await tsImport(new URL('../src/lib/ai-mechanisms.ts', import.meta.url).href, import.meta.url);
  mod.assertAllAiMechanisms();
  const sheets = mod.ALL_AI_BLUEPRINTS ?? [];
  for (const sheet of sheets) {
    const issues = validateBlueprintSheetJson(sheet);
    for (const msg of issues) errors.push(`ai-mechanisms(${sheet.objectId}): ${msg}`);
    checked++;
  }
}

if (checked === 0 && !errors.length) {
  console.log('blueprint-check: нет файлов *.blueprint.json для проверки (добавьте файл или укажите --ai-kit).');
  process.exit(2);
}

if (errors.length > 0) {
  for (const e of errors) console.error(`ERROR ${e}`);
  console.error(`blueprint-check: FAIL (${errors.length} error(s) across ${checked} sheet(s))`);
  process.exit(1);
}

console.log(`blueprint-check: OK (${checked} blueprint sheet(s) verified)`);
