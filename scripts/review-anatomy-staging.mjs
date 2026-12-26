#!/usr/bin/env node
import {execFileSync,spawn} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {renderHash} from './check-reference-release.mjs';
import {stagingFileSha,stagingObjectSha} from './lib/anatomy-staging-plan.mjs';
import {ffmpegPassthroughArgs} from './lib/ffmpeg-compat.mjs';

const W=360,H=640,PIXELS=W*H,FRAME=PIXELS*3;
const ratio=(s)=>{const [a,b]=String(s).split('/').map(Number);return a/b;};
const require=(valid,message)=>{if(!valid)throw new Error(message);};
const map=(v,k)=>Math.max(0,Math.min(k,Math.round(v/3)));
const sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
function crop(box){
 require(Array.isArray(box)&&box.length===4&&box.every(Number.isFinite)&&
  box[0]>=64-1e-6&&box[1]>=439-1e-6&&box[2]<=924+1e-6&&box[3]<=1448+1e-6,'witness must lie inside the standard graphics field, not the title/subtitle band');
 const out=[map(box[0],W),map(box[1],H),map(box[2],W),map(box[3],H)];
 require(out[2]-out[0]>=12&&out[3]-out[1]>=12,'witness smaller than 12 pixels on a phone');
 return out;
}
/** Luma + color change inside the authored object crop. RGB prevents a real
 * change of color at equal luminance from disappearing from the measurement.
 * Grayscale callers retain the original arithmetic for diagnostic fixtures. */
export function foregroundDelta(a,b,region,hold){
 const [x0,y0,x1,y1]=region,rgb=a.length===FRAME;
 let changed=0,delta=0,color=0,persisted=0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=(y*W+x)*(rgb?3:1);
  const ar=a[i]-b[i],ag=rgb?a[i+1]-b[i+1]:ar,ab=rgb?a[i+2]-b[i+2]:ar;
  const d=Math.max(Math.abs(ar),Math.abs(ag),Math.abs(ab));
  if(d>=11){
   changed++;
   if(hold){
    const hr=b[i]-hold[i],hg=rgb?b[i+1]-hold[i+1]:hr,hb=rgb?b[i+2]-hold[i+2]:hr;
    if(Math.max(Math.abs(hr),Math.abs(hg),Math.abs(hb))<=Math.max(6,d*.35))persisted++;
   }
  }
  color+=d;delta+=Math.abs(.2126*ar+.7152*ag+.0722*ab);
 }
 const n=(x1-x0)*(y1-y0);
 return {fraction:changed/n,meanLuma:delta/n,meanColor:color/n,...(hold?{persistentFraction:persisted/n}:{})};
}
const active=({fraction,meanColor})=>fraction>=.022&&meanColor>=.60;

async function decodeSelected(video,frames,visit){
 const select=frames.map(f=>'eq(n,'+f+')').join('+');
 const child=spawn('ffmpeg',['-hide_banner','-v','error','-nostdin','-threads','2','-i',video,'-an','-sn',
  '-vf',"select='"+select+"',scale=360:640:flags=area,format=rgb24",...ffmpegPassthroughArgs(),
  '-threads','1','-frames:v',String(frames.length),'-c:v','rawvideo','-f','rawvideo','-'],{stdio:['ignore','pipe','pipe']});
 let error='';
 child.stderr.setEncoding('utf8').on('data',s=>{error=(error+s).slice(-4096);});
 const exited=new Promise(resolve=>{
  child.once('error',e=>resolve(String(e)));
  child.once('close',code=>resolve(code===0?null:error||'ffmpeg exited '+code));
 });
 let i=0,offset=0,buf=Buffer.allocUnsafe(FRAME);
 try {
  for await (const chunk of child.stdout)for(let from=0;from<chunk.length;){
   const count=Math.min(FRAME-offset,chunk.length-from);
   chunk.copy(buf,offset,from,from+count);from+=count;offset+=count;
   if(offset===FRAME){visit(frames[i++],buf);offset=0;buf=Buffer.allocUnsafe(FRAME);}
  }
  const problem=await exited;
  require(!problem,problem);
  require(offset===0&&i===frames.length,'did not decode every requested frame');
 } finally {if(child.exitCode===null&&!child.killed)child.kill();}
}

function verifyMetadata(plan,videoSha256,{source,art}){
 const {planSha256,...body}=plan;
 require(sha(planSha256)&&stagingObjectSha(body)===planSha256,'staging plan fingerprint does not match its contents');
 require(typeof plan.composition==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(plan.composition)&&
  sha(plan.sourceSha256)&&Array.isArray(plan.art)&&plan.art.every(a=>a&&typeof a.name==='string'&&a.name!==''&&sha(a.sha256)),
  'staging plan must identify its composition and source/art digests');
 require(plan.videoSha256===null||sha(plan.videoSha256),'staging plan: invalid video digest');
 require(plan.videoSha256===null||plan.videoSha256===videoSha256,'staging plan is bound to a different video SHA-256');
 if(source)require(stagingFileSha(source)===plan.sourceSha256,'score source SHA-256 differs from staging plan');
 if(art)require(Array.isArray(art)&&art.length===plan.art.length&&art.every((f,i)=>stagingFileSha(f)===plan.art[i].sha256),
  'art input SHA-256 differs from staging plan (supply inputs in the original order)');
 return {composition:plan.composition,planSha256,videoBound:plan.videoSha256===videoSha256,
  sourceSha256:plan.sourceSha256,sourceVerified:Boolean(source),artRecorded:plan.art.length,artVerified:art?.length??0};
}

export async function inspectStaging(video,plan,inputs={}){
 require([1,2].includes(plan?.version)&&Number.isSafeInteger(plan.fps)&&plan.fps>0&&
  Number.isSafeInteger(plan.totalFrames)&&plan.totalFrames>2&&Array.isArray(plan.beats)&&plan.beats.length>0&&plan.beats.length<=150,'invalid staging plan');
 const before=await renderHash(video);
 const legacy=plan.version===1;
 if(legacy)require(!inputs.source&&!inputs.art,'a legacy plan cannot verify score or art files; export a v2 plan');
 const provenance=legacy?{videoBound:false}:verifyMetadata(plan,before,inputs);
 const probed=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries',
  'stream=width,height,avg_frame_rate,nb_read_frames','-of','json',video],{encoding:'utf8'})).streams?.[0];
 require(probed?.width*16===probed?.height*9&&ratio(probed.avg_frame_rate)===plan.fps&&+probed.nb_read_frames===plan.totalFrames,'video does not match the plan dimensions, fps and frame count');
 const names=new Set();
 const beats=plan.beats.map(beat=>{
  require(typeof beat?.beat==='string'&&beat.beat.trim()&&!names.has(beat.beat),'duplicate or missing beat');
  names.add(beat.beat);
  const frames=beat.frames;
  const inside=f=>Number.isSafeInteger(f)&&f>=0&&f<plan.totalFrames;
  require(Array.isArray(frames)&&frames.length===3&&frames.every(inside)&&frames[0]<frames[1]&&frames[1]<frames[2],
   'expected ordered before/during/after frame indices');
  require(Array.isArray(beat.witnesses)&&beat.witnesses.length>0&&beat.witnesses.length<=24,'expected witness parts for every beat');
  const parts=new Set(),witnesses=beat.witnesses.map(w=>{
   require(typeof w?.part==='string'&&w.part.trim()&&!parts.has(w.part),'missing or duplicate staging witness part');parts.add(w.part);
   return {part:w.part,region:crop(w.box),actions:[]};
  });
  const actionFrames=legacy?[frames[1]]:beat.actionFrames, holdFrame=legacy?frames[2]:beat.holdFrame;
  require(Array.isArray(actionFrames)&&actionFrames.length>=1&&actionFrames.length<=2&&new Set(actionFrames).size===actionFrames.length&&
   actionFrames.includes(frames[1])&&actionFrames.every(f=>inside(f)&&f>frames[0]&&f<frames[2]),'invalid probes for the visible action');
  if(!legacy)require(inside(holdFrame)&&holdFrame>=frames[2]+Math.max(1,Math.floor(.12*plan.fps)),
   'sample the same result again during the hold, not at an adjacent frame');
  const links=legacy?[]:beat.evidenceLinks;
  require(Array.isArray(links)&&(legacy||links.length>0)&&links.length<=24&&links.every(l=>l&&parts.has(l.actionPart)&&parts.has(l.resultPart))&&
   new Set(links.map(l=>l.actionPart+'/'+l.resultPart)).size===links.length,'each evidence link must connect declared witness parts');
  return {beat:beat.beat,frames,actionFrames,holdFrame,witnesses,links};
 });
 // Ordered, non-overlapping beat windows allow just one full-resolution
 // baseline/result pair in memory regardless of video length or frame count.
 require(beats.every((b,i)=>!i||b.frames[0]>beats[i-1].holdFrame),'staging probe windows must be ordered and cannot overlap');
 const wanted=[...new Set(beats.flatMap(b=>[b.frames[0],...b.actionFrames,b.frames[2],b.holdFrame]))].sort((a,b)=>a-b);
 let cursor=0, baseline=null, result=null;
 await decodeSelected(video,wanted,(frame,data)=>{
  const b=beats[cursor];
  if(frame===b.frames[0])baseline=data;
  else if(b.actionFrames.includes(frame))
   for(const w of b.witnesses)w.actions.push(foregroundDelta(baseline,data,w.region));
  else if(frame===b.frames[2])result=data;
  if(frame===b.holdFrame){
   for(const w of b.witnesses){
    w.result=foregroundDelta(baseline,result,w.region,legacy?undefined:data);
    w.held=foregroundDelta(baseline,data,w.region);
   }
   baseline=null;result=null;cursor++;
  }
 });
 require(before===await renderHash(video),'video changed during inspection');
 const observed=beats.map(b=>{
  const witnesses=b.witnesses.map(w=>({
   part:w.part,region:w.region,during:w.actions[b.actionFrames.indexOf(b.frames[1])],actions:w.actions,result:w.result,held:w.held,
  }));
  const linked=b.links.filter(link=>{
   const a=witnesses.find(w=>w.part===link.actionPart),r=witnesses.find(w=>w.part===link.resultPart);
   return a.actions.every(active)&&(a===r||a.actions.length>=2)&&active(r.result)&&active(r.held)&&r.result.persistentFraction>=.022;
  });
  return {beat:b.beat,frames:b.frames,actionFrames:b.actionFrames,holdFrame:b.holdFrame,witnesses,linked,
   visibleMotion:witnesses.some(w=>w.actions.every(active)),visibleResult:witnesses.some(w=>active(w.result)),
   evidenceDetected:linked.length>0};
 });
 const status=legacy?'legacy-diagnostic-only':!provenance.videoBound?'unbound-diagnostic-only':
  observed.every(b=>b.evidenceDetected)?'visible-change-detected':'check-staging';
 return {status,visualApproval:false,sha256:before,provenance,decodedFrames:plan.totalFrames,fps:plan.fps,width:W,height:H,beats:observed};
}
if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
 try {
  const {values}=parseArgs({options:{video:{type:'string'},plan:{type:'string'},out:{type:'string'},score:{type:'string'},art:{type:'string',multiple:true}}});
  require(values.video&&values.plan&&values.out,'usage: review:staging -- --video FILE --plan JSON --out NEW_JSON [--score FILE] [--art FILE]');
  const data=await inspectStaging(resolve(values.video),JSON.parse(readFileSync(values.plan,'utf8')),{source:values.score,art:values.art});
  writeFileSync(values.out,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  console.log(data.status+': '+data.beats.length+' beats checked on the actual 360×640 pixel regions; not an editorial approval');
  process.exitCode=data.status==='visible-change-detected'?0:1;
 }catch(error){console.error(error.message);process.exitCode=2;}
}
