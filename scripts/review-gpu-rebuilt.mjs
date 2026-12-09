#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {tsImport} from 'tsx/esm/api';
import {renderHash} from './check-reference-release.mjs';
import {decode,checkFrames} from './motion-check.mjs';

const file=process.argv[2];if(!file)throw new Error('usage: node scripts/review-gpu-rebuilt.mjs video.mp4');
const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
const v=meta.streams.find(s=>s.codec_type==='video'),a=meta.streams.find(s=>s.codec_type==='audio');
const subtitleCount=meta.streams.filter(s=>s.codec_type==='subtitle').length;
const frames=decode(file),W=270,H=480,edge=[],blank=[],bg=frames[0]?.[0];
let lowestForeground=Infinity;
for(const [i,f] of frames.entries()){
 let border=0,subject=0;
 for(let y=0;y<H;y++) for(let x=0;x<W;x++){
   if(Math.abs(f[y*W+x]-bg)<=23)continue;
   if(x<2||x>=W-2||y<2||y>=H-2)border++;
   if(y>=99&&y<430)subject++;
 }
 lowestForeground=Math.min(lowestForeground,subject);
 if(border>16)edge.push(i);if(subject<380)blank.push(i);
}
// Graphic cuts only. For temporal checks, mask the fixed caption area and
// its section heading: replacing a caption is supposed to be instantaneous.
const cuts=[0,252,546,990,1560,2046,2436,2862];
const {rasterSlide,rasterWitness}=await tsImport('../src/samples/gpu-event/GpuRebuilt.tsx',import.meta.url);
const {mix,tween}=await tsImport('../src/samples/gpu-event/GpuEventStory.ts',import.meta.url);
const intentional=[];
let prior=rasterWitness(-2.72);
for(let f=Math.floor(rasterSlide.start*60);f<=Math.ceil(rasterSlide.end*60);f++){
 const now=rasterWitness(mix(-2.72,0,tween(f/60,rasterSlide.start,rasterSlide.end)));
 if(now.enters!==prior.enters||now.leaves!==prior.leaves)intentional.push(f);
 prior=now;
}
const graphicFrames=frames.map(f=>{ const copy=Buffer.from(f);copy.fill(bg,0,85*W);return copy; });
// Only waive the intentional witness label animation in the bottom comparison tiles.
const whole=checkFrames(graphicFrames,{cuts:[...cuts,...intentional],captions:true});
const masked=graphicFrames.map((g,i)=>intentional.some(f=>Math.abs(f-i)<=2)?Buffer.from(g):g);
for(const f of intentional)for(let k=f-2;k<=f+2;k++)masked[k].fill(bg,348*W,432*W);
const sameFrameChecks=intentional.flatMap(f=>checkFrames(masked.slice(f-2,f+3),{cuts:[1,3,4],captions:true})
 .filter(x=>x.kind==='pop').map(x=>({...x,frame:f-2+x.frame,text:'Unexpected change outside the witness labels at '+f})));
const graphics=[...whole,...sameFrameChecks];
const temporal=graphics.filter(x=>['pop','jerk'].includes(x.kind));
const okFormat=subtitleCount===0&&meta.streams.length===2&&v.width===1080&&v.height===1920&&v.r_frame_rate==='60/1'&&frames.length===3060&&
  +v.nb_read_frames===frames.length&&a?.codec_name==='aac'&&a?.channels===2&&Number(a?.sample_rate)===48000&&Math.abs(Number(a?.duration)-51)<.05;
console.log(JSON.stringify({sha256:await renderHash(file),duration:Number(meta.format.duration),
 format:{width:v.width,height:v.height,fps:v.r_frame_rate,videoCodec:v.codec_name,audioCodec:a?.codec_name,audioChannels:a?.channels,subtitleTracks:subtitleCount},
 decoded:frames.length,lowestForeground,edges:edge,blank,temporal,intentionalRasterChanges:intentional,
 advisory:graphics.filter(x=>!['pop','jerk'].includes(x.kind)).map(x=>x.text),
 scope:'All-frame decode, actual frame edge and blank check, subject motion between scene cuts. Layout flags require viewing.'},null,2));
if(!okFormat||edge.length||blank.length||temporal.length)process.exitCode=1;
