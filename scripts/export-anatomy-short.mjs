#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {existsSync,renameSync,rmSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {runMotionAutoReview} from './lib/anatomy-motion-auto-review.mjs';
import {inspectExportMotion} from './lib/export-motion.mjs';

const args=process.argv.slice(2);
const arg=k=>args[args.indexOf(k)+1];
const has=k=>args.includes(k);
const ff=(file)=>JSON.parse(execFileSync('ffprobe',
  ['-v','error','-show_entries','stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,duration','-of','json',file],
  {encoding:'utf8'})).streams;
if(!has('--candidate')||!has('--video')||!has('--out')||has('--audio')===has('--silent'))
 throw new Error('draft packaging only: npm run export:preview -- --candidate --video render.mp4 (--audio narration.wav | --silent) --out name.preview.mp4; use npm run release:anatomy to approve a final export');
const input=resolve(arg('--video')),out=resolve(arg('--out')),audio=has('--audio')?resolve(arg('--audio')):null;
if(!out.endsWith('.preview.mp4'))throw new Error('draft output must end with .preview.mp4');
if(input===out||audio===out||existsSync(out))throw new Error('choose a new output file, not a source or existing export');
const v=ff(input).find(v=>v.codec_type==='video');
if(v?.codec_name!=='h264'||v.width!==1080||v.height!==1920||v.r_frame_rate!=='60/1'||v.avg_frame_rate!=='60/1')
 throw new Error('master must be H.264, 1080×1920, 60 fps');
const tmp=join(dirname(out),'.anatomy-export-'+process.pid+'.mp4');
try{
 const track=audio?ff(audio).find(s=>s.codec_type==='audio'):null;
 if(audio&&(!track||!Number.isFinite(+track.duration)||!Number.isFinite(+v.duration)||Math.abs(+track.duration-+v.duration)>1/60+.001))
  throw new Error('narration must match the video duration; do not silently truncate');
 const inputs=audio?['-i',input,'-i',audio]:['-i',input];
 const tracks=audio?['-map','1:a:0','-c:a',track.codec_name==='aac'?'copy':'aac',...(track.codec_name==='aac'?[]:['-ar','48000','-ac','2','-b:a','160k'])]:['-an'];
 execFileSync('ffmpeg',['-hide_banner','-v','error','-nostdin',...inputs,'-map','0:v:0','-c:v','copy',...tracks,'-map_metadata','-1','-map_chapters','-1','-sn','-dn','-movflags','+faststart',tmp],{stdio:['ignore','inherit','inherit']});
 const streams=ff(tmp), want=audio?['audio','video']:['video'];
 if(streams.map(s=>s.codec_type).sort().join()!==want.join()||audio&&streams.find(s=>s.codec_type==='audio')?.codec_name!=='aac')
   throw new Error('unexpected stream; mobile players must not get an automatically enabled subtitle track');
 const motion=await inspectExportMotion(tmp);
 if(motion.problem)throw new Error('export motion: '+motion.problem);
 renameSync(tmp,out);
 let motionExpert;
 try{motionExpert=runMotionAutoReview(out).status;}catch{motionExpert='agent-pending';}
 console.log(JSON.stringify({output:out,disposition:'candidate-not-approved',duration:Number(v.duration),format:'1080×1920 · 60 fps',voice:!!audio,subtitles:0,visualReview:'not reviewed',motion,motionExpert}));
}finally{rmSync(tmp,{force:true});}
