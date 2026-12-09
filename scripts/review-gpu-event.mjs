#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {tsImport} from 'tsx/esm/api';
import {renderHash} from './check-reference-release.mjs';
import {decode,checkFrames} from './motion-check.mjs';

const file=process.argv[2];if(!file)throw new Error('usage: node scripts/review-gpu-event.mjs video.mp4');
const {SEGMENTS,CUES,EVENT_SECONDS}=await tsImport('../src/samples/gpu-event/GpuEventStory.ts',import.meta.url);
const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
const v=meta.streams.find(s=>s.codec_type==='video'),a=meta.streams.find(s=>s.codec_type==='audio');
const frames=decode(file),W=270,H=480,edge=[],blank=[];
const bg=frames[0]?.[0];
for(const [i,f] of frames.entries()){
 let border=0,subject=0;
 for(let y=0;y<H;y++) for(let x=0;x<W;x++){
   if(Math.abs(f[y*W+x]-bg)<=23)continue;
   if(x<2||x>=W-2||y<2||y>=H-2)border++;
   if(y>=122&&y<411)subject++;
 }
 if(border>16)edge.push(i);if(subject<380)blank.push(i);
}
const cuts=[...new Set([...SEGMENTS.map(s=>s.at),...CUES.map(s=>s.at),13.75].map(t=>Math.round(t*60)))].sort((a,b)=>a-b);
const motion=checkFrames(frames,{cuts,captions:true});
console.log(JSON.stringify({sha256:await renderHash(file),events:CUES.length,scenes:SEGMENTS.length,
 duration:+meta.format.duration,size:[v.width,v.height],frameRate:v.r_frame_rate,audio:!!a,decoded:frames.length,
 edges:edge,blank,temporal:motion.filter(x=>['pop','jerk'].includes(x.kind)),layoutDiagnostics:motion.filter(x=>!['pop','jerk'].includes(x.kind))},null,2));
if(v.width!==1080||v.height!==1920||v.r_frame_rate!=='60/1'||frames.length!==EVENT_SECONDS*60||
   +v.nb_read_frames!==frames.length||a||edge.length||blank.length||motion.some(x=>x.kind==='pop'||x.kind==='jerk'))process.exitCode=1;
