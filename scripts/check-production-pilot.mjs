#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {argOf, requireTopic} from './lib/topic.mjs';
import {pilotScene, pilotSourceFingerprint, productionPilotProblems} from './lib/production-pilot.mjs';

const load = file => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
const exec = (command,args) => execFileSync(command,args,{maxBuffer:24*1024*1024,timeout:120_000});

function probe(file) {
  const {streams,format} = JSON.parse(exec('ffprobe',['-v','error','-count_frames','-show_entries',
    'format=format_name:stream=codec_type,width,height,avg_frame_rate,nb_read_frames','-of','json',file]));
  const videos = streams.filter(s=>s.codec_type==='video');
  if (videos.length!==1 || !format?.format_name?.split(',').includes('mp4')) throw Error('pilot must decode as MP4 with one video track');
  const v=videos[0];
  const [a,b]=String(v.avg_frame_rate).split('/').map(Number);
  const fps=a/b;
  const count=Number(v.nb_read_frames);
  if (!Number.isFinite(fps)||fps<=0||fps>120||!Number.isSafeInteger(count)||count/fps<3||count/fps>45)
    throw Error('pilot needs a supported frame rate and duration from 3 to 45 seconds');
  const times=JSON.parse(exec('ffprobe',['-v','error','-select_streams','v:0','-show_frames','-show_entries',
    'frame=best_effort_timestamp_time','-of','json',file])).frames.map(f=>Number(f.best_effort_timestamp_time));
  if(times.length!==count||times.some((s,i)=>!Number.isFinite(s) || Math.abs(s-i/fps)>0.001))
    throw Error('pilot needs a constant frame clock starting at zero');
  const bytes=fs.readFileSync(file);
  return {sha256:createHash('sha256').update(bytes).digest('hex'),
    width:v.width,height:v.height,frames:count,fps,
    audioStreams:streams.filter(s=>s.codec_type==='audio').length};
}

function witnessMedia(file,clip,report) {
  const frames=['before','action','result'].map(k=>report?.witness?.[k]?.frame);
  if (frames.every((n,i)=>Number.isSafeInteger(n)&&n>=0&&n<clip.frames&&(i===0||n>frames[i-1]))) {
    const exp=frames.map(n=>'eq(n\\,'+n+')').join('+');
    const pixels=exec('ffmpeg',['-v','error','-threads','2','-i',file,'-map','0:v:0','-filter_threads','1',
      '-vf','select='+exp+',scale=96:170:flags=area,format=gray','-fps_mode','passthrough',
      '-an','-f','rawvideo','-']);
    const size=96*170;
    if (pixels.length!==size*3) throw Error('could not decode the three cited pilot frames');
    clip.witnessChanges=[0,1].map(at=>{
      let diff=0;
      for(let j=0;j<size;j++) diff+=Math.abs(pixels[size*at+j]-pixels[size*(at+1)+j]);
      // Detect a frozen pose, not artistic quality. A reviewer still owns causality.
      return diff/size>0.02;
    });
  }
  const v=report?.voice;
  if (clip.audioStreams===1 && [v?.from,v?.through].every(n=>Number.isSafeInteger(n)&&n>=0&&n<clip.frames) && v.through>v.from) {
    const buf=exec('ffmpeg',['-v','error','-ss',String(v.from/clip.fps),'-i',file,'-t',String((v.through-v.from+1)/clip.fps),
      '-map','0:a:0','-vn','-ar','16000','-ac','1','-f','s16le','-']);
    let sum=0;
    for(let i=0;i+1<buf.length;i+=2) sum+=(buf.readInt16LE(i)/32768)**2;
    clip.phraseAudible=buf.length>0 && Math.sqrt(sum/(buf.length/2))>=10**(-48/20);
  }
  return clip;
}

export function inspectProductionPilot({slug, content, file, receipt, scene, timeline, identityOnly=false}) {
  const report=identityOnly ? null : load(receipt);
  const plan=pilotScene({slug, id:scene ?? report?.scene,
    working:load(path.join(content,'production-scenes.json')),
    script:load(path.join(content,'script.json')),
    register:load(path.join(content,'visual-register.json')),
    timeline:timeline ? load(timeline) : null});
  const clip=probe(file);
  if (!identityOnly) witnessMedia(file,clip,report);
  const errors=productionPilotProblems(plan,report,clip,{identityOnly});
  return {errors, identity: {scene:plan.scene?.id ?? null,mode:plan.mode,
    sha256:clip.sha256,sourceSha256:plan.scene ? pilotSourceFingerprint(plan) : null,
    frames:clip.frames,fps:clip.fps}};
}

function main(argv) {
  const t=requireTopic('stage:pilot',argv);
  const identityOnly=argv.includes('--identity');
  const file=argOf(argv,'file',path.join('out',t.slug,'pilot.mp4'));
  const receipt=argOf(argv,'observations',path.join(t.content,'reviews','production-preflight.json'));
  if (!fs.statSync(file,{throwIfNoEntry:false})?.isFile()) throw Error('render and retain the actual short pilot MP4 before starting the full render');
  const result=inspectProductionPilot({...t,file,receipt,identityOnly,scene:argOf(argv,'scene',undefined)});
  if(result.errors.length) throw Error(result.errors.join('\n'));
  if(identityOnly) console.log(JSON.stringify(result.identity,null,2));
  else console.log('Pilot identity, decoded witnesses, engineering record and time ranges match. The full animatic and release checks still apply.');
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {main(process.argv);} catch(e) {console.error(e.message);process.exitCode=1;}
}
