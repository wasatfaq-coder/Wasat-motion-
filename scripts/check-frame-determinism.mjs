#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {findBrowser} from './lib/browser.mjs';
import {argOf, requireTopic} from './lib/topic.mjs';
import {digestFile,fingerprintFrameSource,makeFrameReport,movieRasters,renderFrameWitnesses,
 selectWitnesses,verifyFrameReportProof} from './lib/frame-determinism.mjs';

const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const arg=(name, fallback)=>argOf(process.argv,name,fallback);
const has=name=>process.argv.includes('--'+name);
const numberArg=name=>{
 const value=arg(name);
 if(!/^\d+$/.test(value??'')||!Number.isSafeInteger(+value))throw new Error('invalid --'+name+' count');
 return +value;
};
function writeAtomic(name,data){
 fs.mkdirSync(path.dirname(name),{recursive:true});
 const tmp=fs.mkdtempSync(path.join(path.dirname(name),'.frame-determinism-'));
 try {
  const local=path.join(tmp,'receipt.json');
  fs.writeFileSync(local,JSON.stringify(data,null,2)+'\n');
  fs.renameSync(local,name);
 } finally { fs.rmSync(tmp,{force:true,recursive:true}); }
}

async function main(){
 const topic=requireTopic('check-frame-determinism');
 const verify=has('verify-report');
 const root=process.cwd();
 const timeline=read(topic.timeline),register=read(path.join(topic.content,'visual-register.json'));
 const candidate=arg('file');
 if(!candidate||candidate.startsWith('--'))throw new Error('pass --file with the exact encoded candidate MP4');
 const receipt=arg('report',path.join('out',topic.slug,'frame-determinism.json'));
 if(!receipt||receipt.startsWith('--')||path.resolve(receipt)===path.resolve(candidate)||
    (fs.existsSync(receipt)&&fs.realpathSync(receipt)===fs.realpathSync(candidate)))
  throw new Error('use a separate --report JSON path (do not overwrite the candidate)');
 let cache=(has('cache-reused')||has('cache-rendered')||has('cache-scenes'))?
  {reused:numberArg('cache-reused'),rendered:numberArg('cache-rendered'),sceneIds:(arg('cache-scenes','')||'').split(',').filter(Boolean)}:null;
 if(verify&&cache)throw new Error('--verify-report reads cache provenance from the original render receipt, not command line counts');
 let report;
 if(verify){
  if(!fs.existsSync(receipt))throw new Error('missing frame-determinism receipt; rerun the real browser check on this exact candidate');
  report=read(receipt);
  if(report.cache?.status!=='not-attested')cache=report.cache;
 }
 const witnesses=selectWitnesses(timeline,register.frameDeterminism,cache);
 const inputs={root,composition:topic.comp,timeline,witnesses};
 const exact=()=>({fileSha256:digestFile(candidate),sourceSha256:fingerprintFrameSource(inputs)});
 const identity=exact();
 const encoded=movieRasters(candidate,witnesses);
 const proof={...identity,witnesses,encoded,sceneIds:timeline.scenes.map(s=>s.id)};
 if(!verify){
  const browser=arg('browser',process.env.WASAT_CHROME||process.env.REMOTION_BROWSER_EXECUTABLE||findBrowser());
  if(!browser||browser.startsWith('--')||!fs.statSync(browser,{throwIfNoEntry:false})?.isFile())
   throw new Error('frame check needs installed Chromium: pass --browser PATH or WASAT_CHROME; no pass without a real browser');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-frame-determinism-'));
  try{
   report=makeFrameReport({...proof,cache,...await renderFrameWitnesses({entry:path.resolve(root,'src/index.ts'),
    composition:topic.comp,timeline,witnesses,browser,temp})});
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
 }
 verifyFrameReportProof({...proof,report});
 const after=exact();
 if(after.fileSha256!==identity.fileSha256||after.sourceSha256!==identity.sourceSha256)
  throw new Error('MP4 or render sources changed during frame validation');
 if(!verify)writeAtomic(receipt,report);
 console.log(`Frame determinism: ${witnesses.length} sampled frames passed, exact lossless seeks and encoded candidate checked. Cache: ${report.cache.status}.`);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
