#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {renderHash} from './check-reference-release.mjs';
import {decode,checkFrames} from './motion-check.mjs';

const file=process.argv[2];
if(!file) throw new Error('usage: node scripts/review-founders-export.mjs path/to/encoded-video.mp4');
const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=codec_name,width,height,r_frame_rate,nb_read_frames','-of','json',file],{encoding:'utf8'})).streams[0];
const frames=decode(file);
const W=270,H=480;
const bg=frames[0]?.[0];
const borderFrames=[],blankFrames=[];
for(const [i,pixels] of frames.entries()){
  let border=0,ink=0;
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    if(Math.abs(pixels[y*W+x]-bg)<=22) continue;
    if(x<2||x>=W-2||y<2||y>=H-2)border++;
    if(y>=131&&y<425)ink++;
  }
  if(border>14) borderFrames.push(i);
  if(ink<260) blankFrames.push(i);
}
const issues=checkFrames(frames,{cuts:[135,303,480,743],captions:true});
console.log(JSON.stringify({sha256:await renderHash(file),stream,decodedFrames:frames.length,borderFrames,blankFrames,temporal:issues.filter(i=>['pop','jerk'].includes(i.kind)),compositionDiagnostics:issues.filter(i=>!['pop','jerk'].includes(i.kind))},null,2));
if(stream.codec_name!=='h264'||stream.r_frame_rate!=='60/1'||+stream.nb_read_frames!==870||frames.length!==870||borderFrames.length||blankFrames.length||issues.some(i=>i.kind==='pop'||i.kind==='jerk')) process.exitCode=1;
