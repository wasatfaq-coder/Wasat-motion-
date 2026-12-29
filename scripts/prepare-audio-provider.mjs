#!/usr/bin/env node
import fs from 'node:fs';
import {planNarration,stageNarration} from './lib/audio-provider.mjs';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const help=`Usage:\n  node scripts/prepare-audio-provider.mjs plan <vo-cache-request.json>\n  node scripts/prepare-audio-provider.mjs stage <plan.json> <host-receipt.json> <provider-media> <new-audio.mp3> <new-vo-cache-receipt.json>\nNo network calls. Actual provider generation and exact-plan paid authorization must be handled by the host. See docs/audio-provider-workflow.md.`;
try{
 const [mode,...args]=process.argv.slice(2);
 if(mode==='--help'&&!args.length)console.log(help);
 else if(mode==='plan'&&args.length===1)console.log(JSON.stringify(planNarration(read(args[0])),null,2));
 else if(mode==='stage'&&args.length===5){
   const [plan,receipt,inputFile,outputFile,outputReceipt]=args;
   console.log(JSON.stringify(stageNarration({plan:read(plan),receipt:read(receipt),inputFile,outputFile,outputReceipt}),null,2));
 }else throw Error(help);
}catch(e){console.error('prepare-audio-provider: '+e.message);process.exitCode=1;}
