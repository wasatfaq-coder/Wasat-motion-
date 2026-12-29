import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {proposeEventSfx} from './lib/event-sfx-proposals.mjs';

const help = 'Usage: node scripts/propose-event-sfx.mjs --plan <directing-plan.json> [--requests <array.json>]\n' +
  'Without --requests, use the authored plan.sfxRequests array. Each request: {id,beatId,phase:"action"|"result",effect:"page-turn"|"click"|"switch"|"shutter"|"fast-motion"|"material-impact"|"material-slide"|"other",reason,material?,position?:{x:0..1,reason}}.\n' +
  'Prints proposals/gaps to stdout only. No sound-map changes, generation or downloads.';
const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {console.log(help); process.exit(0);}
try {
  const options = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i], value = args[i + 1];
    if (!['--plan','--requests'].includes(key) || !value || value.startsWith('--') || options.has(key)) throw Error(help);
    options.set(key, value);
  }
  if (!options.has('--plan')) throw Error(help);
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const plan = JSON.parse(readFileSync(options.get('--plan'), 'utf8'));
  const requests = options.has('--requests') ? JSON.parse(readFileSync(options.get('--requests'), 'utf8')) : plan.sfxRequests;
  const report = proposeEventSfx({root, plan, requests});
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== 'proposals-only') process.exitCode = 2;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
