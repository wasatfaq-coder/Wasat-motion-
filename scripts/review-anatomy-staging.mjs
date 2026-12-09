#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {renderHash} from './check-reference-release.mjs';

const W=360,H=640,PIXELS=W*H;
const ratio=(s)=>{const [a,b]=String(s).split('/').map(Number);return a/b;};
const require=(valid,message)=>{if(!valid)throw new Error(message);};
const map=(v,k)=>Math.max(0,Math.min(k,Math.round(v/3)));
function crop(box){
 require(Array.isArray(box)&&box.length===4&&box.every(Number.isFinite)&&
  box[0]>=64-1e-6&&box[1]>=439-1e-6&&box[2]<=924+1e-6&&box[3]<=1448+1e-6,'witness must lie inside the standard graphics field, not the title/subtitle band');
 const out=[map(box[0],W),map(box[1],H),map(box[2],W),map(box[3],H)];
 require(out[2]-out[0]>=12&&out[3]-out[1]>=12,'witness smaller than 12 pixels on a phone');
 return out;
}
/** Luma change inside the authored object crop, excluding the top caption
 * band. Doesn't classify geometry, plausibility or semantic correctness. */
export function foregroundDelta(a,b,region){
 const [x0,y0,x1,y1]=region;
 let changed=0,delta=0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const d=Math.abs(a[y*W+x]-b[y*W+x]);
  if(d>=11)changed++;
  delta+=d;
 }
 const n=(x1-x0)*(y1-y0);
 return {fraction:changed/n,meanLuma:delta/n};
}
const active=({fraction,meanLuma})=>fraction>=.022&&meanLuma>=.60;

export async function inspectStaging(video,plan){
 require(plan?.version===1&&Number.isSafeInteger(plan.fps)&&plan.fps>0&&
  Number.isSafeInteger(plan.totalFrames)&&plan.totalFrames>2&&Array.isArray(plan.beats)&&plan.beats.length>0&&plan.beats.length<=150,'invalid staging plan');
 const before=await renderHash(video);
 const probed=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries',
  'stream=width,height,avg_frame_rate,nb_read_frames','-of','json',video],{encoding:'utf8'})).streams?.[0];
 require(probed?.width*16===probed?.height*9&&ratio(probed.avg_frame_rate)===plan.fps&&+probed.nb_read_frames===plan.totalFrames,'video does not match the plan dimensions, fps and frame count');
 const names=new Set();
 const beats=plan.beats.map(beat=>{
  require(typeof beat?.beat==='string'&&beat.beat.trim()&&!names.has(beat.beat),'duplicate or missing beat');
  names.add(beat.beat);
  const frames=beat.frames;
  require(Array.isArray(frames)&&frames.length===3&&frames.every(f=>Number.isSafeInteger(f)&&f>=0&&f<plan.totalFrames)&&
   frames[0]<frames[1]&&frames[1]<frames[2],'expected ordered before/during/after frame indices');
  require(Array.isArray(beat.witnesses)&&beat.witnesses.length>0&&beat.witnesses.length<=24,'expected witness parts for every beat');
  return {...beat,frames,witnesses:beat.witnesses.map(w=>({part:w.part,region:crop(w.box)}))};
 });
 const wanted=[...new Set(beats.flatMap(beat=>beat.frames))].sort((a,b)=>a-b);
 const select=wanted.map(f=>'eq(n,'+f+')').join('+');
 const pixels=execFileSync('ffmpeg',['-hide_banner','-v','error','-nostdin','-threads','2','-i',video,'-an','-sn',
  '-vf',"select='"+select+"',scale=360:640:flags=area,format=gray",'-fps_mode','passthrough',
  '-threads','1','-frames:v',String(wanted.length),'-c:v','rawvideo','-f','rawvideo','-'],
  {maxBuffer:PIXELS*wanted.length+1048576});
 require(pixels.length===PIXELS*wanted.length,'did not decode every requested frame');
 require(before===await renderHash(video),'video changed during inspection');
 const indexed=new Map(wanted.map((f,i)=>[f,pixels.subarray(i*PIXELS,(i+1)*PIXELS)]));
 const observed=beats.map(b=>{
  const [a,d,c]=b.frames.map(f=>indexed.get(f));
  const witnesses=b.witnesses.map(w=>({...w,during:foregroundDelta(a,d,w.region),result:foregroundDelta(a,c,w.region)}));
  return {beat:b.beat,frames:b.frames,witnesses,
   visibleMotion:witnesses.some(w=>active(w.during)),visibleResult:witnesses.some(w=>active(w.result))};
 });
 return {status:observed.every(b=>b.visibleMotion&&b.visibleResult)?'visible-change-detected':'check-staging',
  visualApproval:false,sha256:before,decodedFrames:plan.totalFrames,fps:plan.fps,width:W,height:H,beats:observed};
}
if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
 try {
  const {values}=parseArgs({options:{video:{type:'string'},plan:{type:'string'},out:{type:'string'}}});
  require(values.video&&values.plan&&values.out,'usage: review:staging -- --video FILE --plan JSON --out NEW_JSON');
  const data=await inspectStaging(resolve(values.video),JSON.parse(readFileSync(values.plan,'utf8')));
  writeFileSync(values.out,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  console.log(data.status+': '+data.beats.length+' beats checked on the actual 360×640 pixel regions; not an editorial approval');
  process.exitCode=data.status==='visible-change-detected'?0:1;
 }catch(error){console.error(error.message);process.exitCode=2;}
}
