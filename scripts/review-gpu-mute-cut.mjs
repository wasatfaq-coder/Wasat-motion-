#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {tsImport} from 'tsx/esm/api';
import {renderHash} from './check-reference-release.mjs';
import {decode,checkFrames} from './motion-check.mjs';

const file=process.argv[2];
if(!file) throw new Error('usage: node scripts/review-gpu-mute-cut.mjs video.mp4');
const {MUTE_SECONDS,MUTE_BEATS}=await tsImport('../src/samples/gpu-feature/MuteStory.ts',import.meta.url);
const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
const v=meta.streams.find(s=>s.codec_type==='video'),a=meta.streams.find(s=>s.codec_type==='audio');
const frames=decode(file), W=270,H=480, edge=[], blank=[];
const bg=frames[0]?.[0];
for(const [i,f] of frames.entries()){
  let outer=0, area=0;
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    if(Math.abs(f[y*W+x]-bg)<=22)continue;
    if(x<2||x>=W-2||y<2||y>=H-2)outer++;
    if(y>=139&&y<425)area++;
  }
  if(outer>16)edge.push(i);if(area<275)blank.push(i);
}
const out=checkFrames(frames,{cuts:MUTE_BEATS.slice(1).map(s=>Math.round(s.at*60)),captions:true});
console.log(JSON.stringify({sha256:await renderHash(file),beats:MUTE_BEATS.length,
  duration:+meta.format.duration,size:[v.width,v.height],frameRate:v.r_frame_rate,videoCodec:v.codec_name,audioTrack:!!a,decodedFrames:frames.length,
  edgeFrames:edge,blankFrames:blank,temporal:out.filter(x=>['pop','jerk'].includes(x.kind)),layoutDiagnostics:out.filter(x=>!['pop','jerk'].includes(x.kind))},null,2));
if(v.r_frame_rate!=='60/1'||frames.length!==MUTE_SECONDS*60||+v.nb_read_frames!==frames.length||a||edge.length||blank.length||out.some(x=>x.kind==='pop'||x.kind==='jerk'))process.exitCode=1;
