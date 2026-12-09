#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {tsImport} from 'tsx/esm/api';

const {SEGMENTS,CUES,EVENT_SECONDS}=await tsImport('../src/samples/gpu-event/GpuEventStory.ts',import.meta.url);
const W=180,H=320,FPS=6,units=W*H;
const intended=[...CUES.map(x=>x.at),...SEGMENTS.map(x=>x.at),13.75];
const input=process.argv.slice(2);
if(!input.length) throw new Error('usage: node scripts/measure-vertical-motion.mjs video.mp4 [baseline.mp4]');
function inspect(file){
  const frames=execFileSync('ffmpeg',['-v','error','-i',file,'-vf',`fps=${FPS},scale=${W}:${H}:flags=area,format=gray`,'-f','rawvideo','-'],{maxBuffer:24*1024*1024});
  const all=[0,0,0];
  const windows=SEGMENTS.map((x,i)=>({scene:x.id,from:x.at,to:SEGMENTS[i+1]?.at??EVENT_SECONDS,delta:[0,0,0]}));
  for(let i=1;i<Math.floor(frames.length/units);i++){
    const t=i/FPS,w=windows.find(x=>t>=x.from&&t<x.to);
    if(!w||t<w.from+.25||t>=w.to-.1||intended.some(cut=>Math.abs(t-cut)<=.25))continue;
    for(let k=0;k<units;k++){
      if(Math.abs(frames[i*units+k]-frames[(i-1)*units+k])<=14)continue;
      const zone=k<units*.25?0:k<units*.75?1:2;
      all[zone]++;w.delta[zone]++;
    }
  }
  const distribution=(xs)=>{const total=xs.reduce((a,b)=>a+b,0);return {
    upper:Number((total?100*xs[0]/total:0).toFixed(2)),
    middle:Number((total?100*xs[1]/total:0).toFixed(2)),
    lower:Number((total?100*xs[2]/total:0).toFixed(2))
  };};
  return {file,...distribution(all),scenes:windows.map(x=>({scene:x.scene,...distribution(x.delta)}))};
}
const reports=input.map(inspect);
console.log(JSON.stringify({analysis:'share of notable grayscale pixel changes per zone, sampled at 6 fps within shots; not retention or a judgment of style',reports},null,2));
