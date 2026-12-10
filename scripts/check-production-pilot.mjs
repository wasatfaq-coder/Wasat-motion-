#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {argOf, requireTopic} from './lib/topic.mjs';
import {inspectProductionPilot} from './lib/production-pilot-media.mjs';
export {inspectProductionPilot};
function main(argv) {
  const t=requireTopic('stage:pilot',argv);
  const identityOnly=argv.includes('--identity');
  const file=argOf(argv,'file',path.join('out',t.slug,'pilot.mp4'));
  const receipt=argOf(argv,'observations',path.join(t.content,'reviews','production-preflight.json'));
  if (!fs.statSync(file,{throwIfNoEntry:false})?.isFile()) throw Error('render and retain the actual short pilot MP4 before starting the full render');
  const result=inspectProductionPilot({...t,timeline:fs.existsSync(t.timeline)?t.timeline:undefined,file,receipt,identityOnly,scene:argOf(argv,'scene',undefined)});
  if(result.errors.length) throw Error(result.errors.join('\n'));
  if(identityOnly) console.log(JSON.stringify(result.identity,null,2));
  else console.log('Pilot identity, decoded witnesses, engineering record and time ranges match. The full animatic and release checks still apply.');
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {main(process.argv);} catch(e) {console.error(e.message);process.exitCode=1;}
}
