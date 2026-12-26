#!/usr/bin/env node
// Diagnostic samples only: never a reviewer observation, pass report, or release approval.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createReadStream} from 'node:fs';
import {mkdir, readFile, readdir, rename, rm, writeFile} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {ffmpegPassthroughArgs} from './lib/ffmpeg-compat.mjs';

const list=(x)=>Array.isArray(x)?x:[];
const id=(x)=>typeof x==='string'&&x.trim().length>0;
const inFrames=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const pad=(n)=>String(n).padStart(6,'0');
const WIDTH=360,HEIGHT=640;
const MAX_EXPORTS=16_384;
const invalid=(m)=>{throw new Error(m);};
async function fileHash(path){
  const sha=createHash('sha256');
  for await (const bytes of createReadStream(path)) sha.update(bytes);
  return sha.digest('hex');
}

export function anatomyBeatFrames(register,timeline){
  if(!Array.isArray(timeline?.scenes)||!timeline.scenes.length||
     !Number.isFinite(timeline.fps)||timeline.fps<=0) invalid('timeline must have timed scenes and a positive fps');
  const ids=new Map();
  let total=0;
  for(const s of timeline.scenes){
    if(!id(s?.id)||ids.has(s.id)||s.from!==total||
       !Number.isSafeInteger(s.durationInFrames)||s.durationInFrames<1||!Number.isSafeInteger(total+s.durationInFrames))
      invalid('timeline scene IDs must be unique and ranges contiguous safe integers from frame zero');
    total+=s.durationInFrames;
    ids.set(s.id,s);
  }
  if(timeline.totalFrames!==undefined&&timeline.totalFrames!==total) invalid('timeline totalFrames disagrees with its scene ranges');
  const scenes=register?.eventDirection?.scenes;
  if(!scenes||typeof scenes!=='object'||Array.isArray(scenes)) invalid('register has no eventDirection.scenes map');
  const registered=new Map(Object.entries(scenes));
  for (const [key,sc] of registered)
    if(!ids.has(key) && (list(sc?.events).length||list(sc?.referenceBeats).length)) invalid(`registered scene ${key} is missing from timeline`);
  const events=[];
  for(const shot of ids.values()){
    const sc=registered.get(shot.id);
    if(!sc)continue;
    if((sc.events!==undefined&&!Array.isArray(sc.events))||(sc.referenceBeats!==undefined&&!Array.isArray(sc.referenceBeats)))
      invalid(`${shot.id} must store events/referenceBeats as arrays`);
    const views=new Map();
    for(const beat of list(sc.referenceBeats).filter(x=>x?.kind==='change')){
      if(!id(beat.event)||views.has(beat.event)||!inFrames(beat.from,0,shot.durationInFrames-1)||
         !inFrames(beat.through,beat.from,shot.durationInFrames-1)) invalid(`${shot.id} has an invalid or duplicate reference beat window`);
      views.set(beat.event,beat);
    }
    const seen=new Set(),last=shot.durationInFrames-1;
    for(const e of list(sc.events)){
      const handle=`${shot.id}/${e?.id??'?'}`;
      if(!id(e?.id)||seen.has(e.id)||!inFrames(e.frame,0,last)||!inFrames(e.resultFrame,e.frame+1,last))
        invalid(`${handle} needs a unique event ID and ordered scene-local action/result frames`);
      seen.add(e.id);
      const b=views.get(e.id),c=e.change;
      if(b&&(e.frame<b.from||e.resultFrame>b.through)) invalid(`${handle} action/result falls outside its reference beat window`);
      const hasBefore=c?.before?.frame!==undefined,hasHold=c?.visibleThrough!==undefined;
      const before=hasBefore?c.before.frame:b?.from??Math.max(0,e.frame-1);
      const after=hasHold?c.visibleThrough:b?.through??Math.min(last,e.resultFrame+Math.max(1,Math.round(timeline.fps*.24)));
      if(!inFrames(before,0,e.frame)||!inFrames(after,e.resultFrame,last)||
         (c?.after?.frame!==undefined&&c.after.frame!==e.resultFrame))
        invalid(`${handle} before/result hold must be ordered in-scene, and change.after.frame must match resultFrame`);
      const stamp=(role,localFrame,source)=>({role,localFrame,frame:shot.from+localFrame,source});
      events.push({
        scene:shot.id,event:e.id,...(id(b?.id)?{beat:b.id}:{}),
        sceneRange:{from:shot.from,through:shot.from+last},
        roles:[
          stamp('before',before,hasBefore?'change.before.frame':b?'referenceBeat.from':'previous in-scene frame'),
          stamp('action',e.frame,'event.frame'),
          stamp('result',e.resultFrame,'event.resultFrame'),
          stamp('after',after,hasHold?'change.visibleThrough':b?'referenceBeat.through':'in-scene post-result sample'),
        ],
        coincidentRoles: [before===e.frame?['before','action']:null,after===e.resultFrame?['result','after']:null].filter(Boolean),
      });
    }
    for(const event of views.keys())
      if(!seen.has(event)) invalid(`${shot.id} reference beat names absent event ${event}`);
  }
  if(!events.length) invalid('register has no timed key events to sample');
  const selected=[...new Set(events.flatMap(e=>e.roles.map(r=>r.frame)))].sort((a,b)=>a-b);
  if(selected.length>MAX_EXPORTS) invalid(`too many planned frames (max ${MAX_EXPORTS})`);
  return {fps:timeline.fps,totalFrames:total,events,selected};
}

const rational=(s)=>{
  const [a,b]=String(s??'').split('/').map(Number);
  return a/b;
};
function actualVideo(path, plan){
  const raw=execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries',
    'stream=nb_read_frames,avg_frame_rate,width,height','-of','json',path],{encoding:'utf8'});
  const track=JSON.parse(raw).streams?.[0], frames=Number(track?.nb_read_frames);
  if(!Number.isSafeInteger(frames)||frames!==plan.totalFrames)
    invalid(`decoded video has ${track?.nb_read_frames??'unknown'} frames; timeline requires ${plan.totalFrames}`);
  const fps=rational(track.avg_frame_rate);
  if(!Number.isFinite(fps)||Math.abs(fps-plan.fps)>0.001)
    invalid(`video average fps ${track.avg_frame_rate} differs from timeline fps ${plan.fps}`);
  return {width:track.width,height:track.height,decodedFrames:frames,averageFps:fps};
}

export async function exportAnatomyBeats({video,timeline,register,out}){
  if(![video,timeline,register,out].every(id)) invalid('video, timeline, register and output paths are required');
  video=resolve(video);timeline=resolve(timeline);register=resolve(register);out=resolve(out);
  const plan=anatomyBeatFrames(JSON.parse(await readFile(register,'utf8')),JSON.parse(await readFile(timeline,'utf8')));
  const sha256=await fileHash(video), media=actualVideo(video,plan);
  await mkdir(dirname(out),{recursive:true});
  await mkdir(out); // exclusive: never overwrite existing previews, even an empty directory
  const bundle=join(out,'png');
  const filterFile=join(out,'.select-filter');
  await mkdir(bundle);
  try{
    const select=plan.selected.map(n=>`eq(n,${n})`).join('+');
    await writeFile(filterFile,`select='${select}',scale=${WIDTH}:${HEIGHT}:flags=lanczos:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2,setsar=1`,{flag:'wx'});
    execFileSync('ffmpeg',['-hide_banner','-v','error','-xerror','-nostdin','-n','-i',video,'-map','0:v:0','-an',
      '-filter_script:v',filterFile,...ffmpegPassthroughArgs(),
      '-frames:v',String(plan.selected.length),'-c:v','png','-threads','1','-start_number','0',join(bundle,'pick-%06d.png')],{stdio:['ignore','ignore','pipe']});
    const rendered=new Set(await readdir(bundle));
    if(rendered.size!==plan.selected.length||plan.selected.some((_,i)=>!rendered.has(`pick-${pad(i)}.png`)))
      invalid(`FFmpeg returned ${rendered.size} planned frames; expected ${plan.selected.length}`);
    if(sha256!==await fileHash(video)) invalid('source video changed while extracting; preview is not tied to exact bytes');
    const byFrame=new Map();
    const frames=[];
    for(const [i,n] of plan.selected.entries()){
      const name=`frame-${pad(n)}.png`;
      await rename(join(bundle,`pick-${pad(i)}.png`),join(bundle,name));
      const file=`png/${name}`;
      byFrame.set(n,file); frames.push({frame:n,seconds:n/plan.fps,file});
    }
    const report={
      version:1,purpose:'diagnostic-key-event-frames-only',manualReviewStillRequired:true,
      source:{file:basename(video),sha256,...media},
      fps:plan.fps,timelineFrames:plan.totalFrames,preview:{width:WIDTH,height:HEIGHT},frames,
      events:plan.events.map(e=>({...e,roles:e.roles.map(r=>({...r,file:byFrame.get(r.frame)}))})),
    };
    await writeFile(join(out,'beat-frames.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    return report;
  }finally{
    await rm(filterFile,{force:true});
  }
}

if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
  try{
    const {values:a}=parseArgs({options:{
      topic:{type:'string'},timeline:{type:'string'},register:{type:'string'},video:{type:'string'},out:{type:'string'},
      help:{type:'boolean',short:'h'},
    }});
    if(a.help) console.log('Usage: node scripts/review-anatomy-beats.mjs (--topic SLUG | --timeline FILE --register FILE) --video FILE --out NEW_DIR');
    else{
      if(a.topic!==undefined&&!/^[a-z0-9][a-z0-9_-]*$/.test(a.topic)) invalid('invalid topic slug');
      const report=await exportAnatomyBeats({
        timeline:a.timeline??(a.topic&&join('src','projects',a.topic,'data','timeline.json')),
        register:a.register??(a.topic&&join('projects',a.topic,'content','visual-register.json')),
        video:a.video,out:a.out,
      });
      console.log(`Extracted ${report.frames.length} phone-size frames for ${report.events.length} key events; diagnostic only. SHA-256 ${report.source.sha256}`);
    }
  }catch(error){
    console.error(`review-anatomy-beats: ${error.message}`); process.exitCode=1;
  }
}
