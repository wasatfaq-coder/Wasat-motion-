import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyControlReport} from './render-modeling-control.mjs';
const required=(ok,message)=>{if(!ok)throw Error(message);};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const run=(cmd,args,limit=64*1024*1024)=>{
 const r=spawnSync(cmd,args,{encoding:null,maxBuffer:limit,timeout:180000});
 required(!r.error&&r.status===0,cmd+' decode failed: '+(r.error?.message??r.stderr?.toString()??r.status));
 return r.stdout;
};
export async function verifyControlMedia(output,model=path.join(output,'model')){
 const report=await verifyControlReport(output,model);
 required(report.media&&report.media.frames===1800&&report.media.fps===60,'full control MP4 required, not still-only proof');
 const file=path.join(output,'control.mp4');
 // Decode every video frame at diagnostic phone subscale. A damaged or missing frame blocks.
 const raw=run('ffmpeg',['-v','error','-xerror','-i',file,'-map','0:v:0','-vf','scale=90:160','-pix_fmt','gray','-f','rawvideo','-']);
 const frameSize=90*160,count=raw.length/frameSize;
 required(count===1800,'full decode did not produce every frame');
 let minimumRange=255,staticRun=0,longestStatic=0,last=null;
 for(let i=0;i<count;i++){
  const current=raw.subarray(i*frameSize,(i+1)*frameSize);let low=255,high=0,changed=0;
  for(let j=0;j<frameSize;j++){low=Math.min(low,current[j]);high=Math.max(high,current[j]);if(last&&Math.abs(current[j]-last[j])>4)changed++;}
  minimumRange=Math.min(minimumRange,high-low);
  staticRun=changed<8?staticRun+1:0;longestStatic=Math.max(longestStatic,staticRun);
  last=current;
 }
 required(minimumRange>25,'decoded blank/flat frame');
 // A hold of a demonstrated result is permitted; a completely frozen multi-second video is not.
 required(longestStatic<240,'decoded video is near-static for four seconds or more');
 const witnessFrames=report.frames.map(f=>f.frame),filter='select='+witnessFrames.map(n=>'eq(n\\,'+n+')').join('+');
 const decoded=run('ffmpeg',['-v','error','-xerror','-i',file,'-map','0:v:0','-vf',filter,'-vsync','0','-pix_fmt','rgb24','-f','rawvideo','-']);
 const fullSize=360*640*3;
 required(decoded.length===witnessFrames.length*fullSize,'missing decoded milestone frames');
 const witnesses=report.frames.map((f,i)=>{
  const png=run('ffmpeg',['-v','error','-xerror','-i',path.join(output,f.file),'-pix_fmt','rgb24','-f','rawvideo','-']);
  const actual=decoded.subarray(i*fullSize,(i+1)*fullSize);
  required(png.length===actual.length,'wrong witness dimensions');
  let sum=0,large=0;const start=115*360*3,end=519*360*3;
  for(let k=start;k<end;k++){const diff=Math.abs(png[k]-actual[k]);sum+=diff;if(diff>45)large++;}
  const meanAbs=sum/(end-start),largeDiffFraction=large/(end-start);
  // Compression can change exact colors, but cannot move the explained object.
  required(meanAbs<7&&largeDiffFraction<.015,'decoded MP4 no longer matches actual browser witness at frame '+f.frame);
  return {frame:f.frame,meanAbs,largeDiffFraction,pngSha256:f.sha256};
 });
 const result={version:1,status:'technical-decoded-media-verified',releaseApproval:false,reportSha256:hash(fs.readFileSync(path.join(output,'report.json'))),
  videoSha256:report.media.sha256,decodedFrames:count,minimumLumaRange:minimumRange,longestNearStaticSeconds:longestStatic/60,witnesses,
  audioPeaks:report.media.audioPeaks,independentArtisticReview:'not-completed'};
 fs.writeFileSync(path.join(output,'media-review.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 return result;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const [output,model]=process.argv.slice(2);required(output,'usage: verify-modeling-control-media.mjs OUTPUT [MODEL_DIR]');
 const result=await verifyControlMedia(path.resolve(output),model?path.resolve(model):undefined);
 console.log('Decoded '+result.decodedFrames+' final frames and '+result.witnesses.length+' matching browser witnesses. Longest near-static '+result.longestNearStaticSeconds.toFixed(2)+' s.');}
 catch(error){console.error(error.stack);process.exitCode=1;}
}
