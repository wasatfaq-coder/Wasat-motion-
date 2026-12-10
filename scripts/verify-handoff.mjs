#!/usr/bin/env node
import {handoffFile,isHandoffMedia,readJson} from './lib/release-handoff.mjs';
const args=process.argv.slice(2),get=name=>{
  const i=args.indexOf(name);
  if(i<0)return undefined;
  if(!args[i+1]||args[i+1].startsWith('--'))throw new Error('missing value for '+name);
  return args[i+1];
};
try{
  const file=get('--file'),reportPath=get('--report'),reviewPath=get('--preview-review');
  if(!isHandoffMedia(file))throw new Error('use --file <final.mp4 or an explicitly reviewed preview>');
  const result=await handoffFile(process.cwd(),file,{reportPath,topic:get('--topic'),previewReview:reviewPath?await readJson(reviewPath):undefined});
  console.log(JSON.stringify(result));
}catch(error){console.error('handoff: '+error.message);process.exitCode=1;}
