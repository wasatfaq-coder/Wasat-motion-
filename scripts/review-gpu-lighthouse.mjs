#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {tsImport} from 'tsx/esm/api';
import {renderHash} from './check-reference-release.mjs';
import {decode,checkFrames} from './motion-check.mjs';
import {lighthousePlan} from './lib/gpu-lighthouse-plan.mjs';
const file=process.argv[2];if(!file)throw new Error('usage: node scripts/review-gpu-lighthouse.mjs video.mp4');
const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
const v=meta.streams.find(s=>s.codec_type==='video'),a=meta.streams.find(s=>s.codec_type==='audio');
const frames=decode(file),W=270,H=480,edge=[],blank=[],bg=frames[0]?.[0];
let lowestForeground=Infinity;
for(const [i,f] of frames.entries()){
 let border=0,art=0;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  if(Math.abs(f[y*W+x]-bg)<=23)continue;
  if(x<2||x>=W-2||y<2||y>=H-2)border++;
  if(y>=95&&y<433)art++;
 }
 lowestForeground=Math.min(lowestForeground,art);
 if(border>16)edge.push(i);if(art<360)blank.push(i);
}
const {reg,tl}=lighthousePlan(),motionRows=(a,b)=>{
 let n=0;if(!a||!b)return n;
 for(let k=95*W;k<433*W;k++)if(Math.abs(a[k]-b[k])>16)n++;
 return n;
};
const observed=tl.scenes.flatMap(sc=>{
 const r=reg.eventDirection.scenes[sc.id];return r.events.map(e=>({beat:e.id,frame:sc.from+e.frame,result:sc.from+e.resultFrame,
 changedPixels:motionRows(frames[Math.max(sc.from+e.frame-1,sc.from)],frames[sc.from+e.resultFrame])}));
});
const unreadable=observed.filter(e=>e.changedPixels<40);
const {rasterCue,witnesses}=await tsImport('../src/samples/gpu-lighthouse/GpuLighthouse.tsx',import.meta.url);
const {smooth,blend}=await tsImport('../src/samples/gpu-lighthouse/LighthouseStory.ts',import.meta.url);
let prev=witnesses(rasterCue.before);
const changes=[];
for(let f=Math.round(rasterCue.from*60);f<Math.ceil(rasterCue.through*60);f++){
 const now=witnesses(blend(rasterCue.before,rasterCue.after,smooth(f/60,rasterCue.from,rasterCue.through)));
 if(now.some((q,i)=>q!==prev[i]))changes.push(f);
 prev=now;
}
const curated=frames.map(f=>{const b=Buffer.from(f);b.fill(bg,0,85*W);return b;});
const motion=checkFrames(curated,{cuts:[...tl.scenes.map(s=>s.from),...changes],captions:true});
console.log(JSON.stringify({sha256:await renderHash(file),duration:Number(meta.format.duration),size:[v.width,v.height],nativeRate:v.r_frame_rate,
 voice:a?.codec_name,subtitleTracks:meta.streams.filter(s=>s.codec_type==='subtitle').length,decodedFrames:frames.length,
 lowestForeground,edge,blank,unreadable,observed,intentionalCellSwitches:changes,
 advisory:motion.map(x=>x.text),
 scope:'All-frame technical inspection and measured changes at authored visual beats. Not a full embodied playback or a claim that the delivery matches audience retention.'},null,2));
if(v.width!==1080||v.height!==1920||v.r_frame_rate!=='60/1'||+v.nb_read_frames!==3240||frames.length!==3240||
 a?.codec_name!=='aac'||meta.streams.length!==2||edge.length||blank.length||unreadable.length)process.exitCode=1;
