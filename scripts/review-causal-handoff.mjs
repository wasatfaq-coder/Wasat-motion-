#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {tsImport} from 'tsx/esm/api';
import {renderHash} from './check-reference-release.mjs';
import {decode,checkFrames} from './motion-check.mjs';

const file=process.argv[2];if(!file)throw new Error('usage: node scripts/review-causal-handoff.mjs video.mp4');
const demo=await tsImport('../src/samples/gpu-event/GpuCausalHandoff.tsx',import.meta.url);
const W=270,H=480,fps=60;
const local=t=>Math.round((t-demo.CAUSAL_DEMO_START)*fps);
const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
const v=meta.streams.find(x=>x.codec_type==='video'),a=meta.streams.find(x=>x.codec_type==='audio');
const read=i=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',file,'-vf',
  `select=eq(n\\,${i}),scale=${W}:${H}:flags=area,format=rgb24`,'-frames:v','1','-f','rawvideo','-'],{maxBuffer:W*H*3*2});
const before=read(local(demo.HANDOFF_CUT)-1),after=read(local(demo.HANDOFF_CUT));
const marker=(img,i)=>img[i*3]>146&&img[i*3]-img[i*3+1]>43&&img[i*3]-img[i*3+2]>55;
const points=demo.handoffContourAt(demo.HANDOFF_CUT).map(([x,y])=>[x/4,y/4]);
const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
const x1=Math.floor(Math.min(...xs))-5,x2=Math.ceil(Math.max(...xs))+5;
const y1=Math.floor(Math.min(...ys))-5,y2=Math.ceil(Math.max(...ys))+5;
let shared=0,either=0;
for(let y=y1;y<=y2;y++) for(let x=x1;x<=x2;x++){
  const m=marker(before,y*W+x),n=marker(after,y*W+x);
  if(m&&n)shared++;if(m||n)either++;
}
const overlap=shared/Math.max(1,either);
const witness=demo.selectedSample[4];
const xy=demo.handoffGridPoint(witness.x+12.5,witness.y+12.3077).map(c=>Math.round(c/4));
const colorBefore=read(local(demo.CELL_CUE.trigger)-3),colorAfter=read(local(demo.CELL_CUE.payoff)+9);
let tintBefore=0,tintAfter=0,sample=0;
for(let dy=2;dy<8;dy++)for(let dx=2;dx<8;dx++){
  const n=((xy[1]+dy)*W+xy[0]+dx)*3;
  tintBefore+=colorBefore[n]-colorBefore[n+1];tintAfter+=colorAfter[n]-colorAfter[n+1];sample++;
}
const warmChange=(tintAfter-tintBefore)/sample;
const frames=decode(file);
const checks=checkFrames(frames,{cuts:[...demo.HANDOFF_COPY.map(c=>local(c.at)),local(demo.HANDOFF_CUT)],captions:true});
console.log(JSON.stringify({sha256:await renderHash(file),seconds:+meta.format.duration,size:[v.width,v.height],frameRate:v.r_frame_rate,
  frames:frames.length,audio:!!a,cutFrame:local(demo.HANDOFF_CUT),outlineMaskIntersection:shared,outlineMaskOverlap:+overlap.toFixed(3),
  cellWarmChange:+warmChange.toFixed(2),temporal:checks.filter(c=>['pop','jerk'].includes(c.kind)),layoutDiagnostics:checks.filter(c=>!['pop','jerk'].includes(c.kind))},null,2));
if(v.width!==1080||v.height!==1920||v.r_frame_rate!=='60/1'||frames.length!==Math.round(demo.CAUSAL_DEMO_SECONDS*fps)||
  a||shared<40||overlap<.5||warmChange<13||checks.some(c=>['pop','jerk'].includes(c.kind)))process.exitCode=1;
