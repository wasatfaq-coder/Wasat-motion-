#!/usr/bin/env node
// Import a rights-cleared WAV delivered by a host, or derive a modest
// stereo balance from an existing verified local SFX. No network activity.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {deriveSpatialWav, hashBytes, installSfx, localSfxCandidate, materialRecordValid, panForScreen, readWav, sfxId} from './lib/local-sfx-assets.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const manifestFile=path.join(root,'public/audio/sfx/licenses.json');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const help=`Usage:\n  node scripts/prepare-local-sfx.mjs import new-id local.wav receipt.json\n  node scripts/prepare-local-sfx.mjs spatial source-id new-id position.json\nAn import requires an explicit rights grant for the exact bytes and a recording/stylization source receipt. See docs/sfx-catalog.md. No network requests or audio map changes.`;
try {
 const [mode,...args]=process.argv.slice(2);
 if(mode==='--help'&&!args.length){console.log(help);}
 else if(mode==='import'&&args.length===3){
  const [id,file,receiptPath]=args;
  if(!sfxId(id))throw Error('Invalid new ID');
  const receipt=read(receiptPath), bytes=fs.readFileSync(file), sha256=hashBytes(bytes);
  readWav(file);
  if(receipt.version!==1||receipt.kind!=='effect'||receipt.mediaSha256!==sha256||receipt.notMusic!==true||
    receipt.rights?.sourceSha256!==sha256||receipt.rights?.scope!=='wasat-sfx-render'||
    receipt.rights?.permission!=='explicit'||!receipt.rights?.approvedBy||!receipt.rights?.approvalId)
      throw Error('Expected explicit effect-only rights receipt for exact media bytes');
  if(receipt.materialRecord&&!materialRecordValid(receipt.materialRecord,sha256))throw Error('Invalid material record');
  const result=installSfx(root,manifestFile,id,bytes,{license:'host-authorized',author:receipt.author,source:receipt.source,
    rights:receipt.rights,...(receipt.materialRecord?{materialRecord:receipt.materialRecord}:{})});
  console.log(JSON.stringify({status:'installed-unreviewed',effect:result},null,2));
 }else if(mode==='spatial'&&args.length===3){
  const [src,id,position]=args, manifest=read(manifestFile), pan=panForScreen(read(position));
  const {bytes,source}=deriveSpatialWav(root,manifest,src,pan);
  const entry=manifest.sfx[src];
  if(localSfxCandidate(root,manifest,src).sha256!==source.sha256)throw Error('Spatial source changed');
  const result=installSfx(root,manifestFile,id,bytes,{...entry,...{derived:{sourceId:src,sourceSha256:source.sha256,pan}}});
  console.log(JSON.stringify({status:'installed-unreviewed',effect:result},null,2));
 }else throw Error(help);
}catch(e){console.error('prepare-local-sfx: '+e.message);process.exitCode=1;}
