#!/usr/bin/env node
// Store an independent, exact-byte preview review. Strict video finals use the master receipt instead.
import {mkdir,rename,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {approvedPreview,readJson} from './lib/release-handoff.mjs';

const args=process.argv.slice(2);
try {
  if(args[0]!=='--review'||!args[1]||args.length<3)
    throw new Error('usage: node scripts/gate-stamp.mjs --review <preview-review.json> <file>...');
  const root=process.env.CLAUDE_PROJECT_DIR??process.cwd();
  const review=await readJson(resolve(root,args[1]));
  const records=await Promise.all(args.slice(2).map(f=>approvedPreview(resolve(root,f),review,{root})));
  const dir=resolve(root,'.claude'),store=resolve(dir,'gate-pass.json');
  await mkdir(dir,{recursive:true});
  let db={};
  try {db=await readJson(store);} catch(error){if(error.code!=='ENOENT')throw error;}
  for(const a of records)db[a.sha256]=a;
  const temp=store+'.'+process.pid+'.tmp';
  await writeFile(temp,JSON.stringify(db,null,2)+'\n',{flag:'wx'});
  await rename(temp,store);
  for(const a of records)console.log('stamped preview '+a.sha256);
} catch(error) {console.error('gate-stamp: '+error.message);process.exitCode=1;}
