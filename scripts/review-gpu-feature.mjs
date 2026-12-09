#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {renderHash} from './check-reference-release.mjs';
import {decode,checkFrames} from './motion-check.mjs';
import {retentionProblems} from './lib/retention-plan.mjs';

const read=(name)=>JSON.parse(fs.readFileSync(new URL('../src/samples/gpu-feature/'+name,import.meta.url),'utf8'));
const story=read('story.json'), caps=read('captions.json'), retention=read('retention.json');
const retentionCheck=retentionProblems(retention);
if(retentionCheck.errors.length||retention.duration!==story.duration)throw new Error(JSON.stringify(retentionCheck));
for(const [i,s] of story.scenes.entries()){
  if (s.from!==(i?story.scenes[i-1].to:0)||!(s.to>s.from)) throw new Error('scene timeline has a gap, overlap or reversal');
  const phrases=caps.filter(c=>c.scene===s.id);
  if(phrases.length!==s.lines.length||phrases.some((c,j)=>c.start<s.from||c.end>s.to||c.end<=c.start||(j>0&&c.start<phrases[j-1].end))) throw new Error('voice overlaps a cue or another scene');
}
if(story.scenes[story.scenes.length-1].to!==story.duration) throw new Error('incorrect story duration');
const file=process.argv[2];
if(!file) throw new Error('usage: node scripts/review-gpu-feature.mjs video.mp4');
const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
const v=meta.streams.find(s=>s.codec_type==='video'),a=meta.streams.find(s=>s.codec_type==='audio');
const frames=decode(file), W=270,H=480, edge=[], blank=[];
const bg=frames[0]?.[0];
for(const [i,f] of frames.entries()){
  let outer=0, area=0;
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    if(Math.abs(f[y*W+x]-bg)<=22)continue;
    if(x<2||x>=W-2||y<2||y>=H-2)outer++;
    if(y>=131&&y<425)area++;
  }
  if(outer>16)edge.push(i);if(area<275)blank.push(i);
}
const indices=new Set([
  ...story.scenes.slice(1).map(s=>Math.round(s.from*60)),
  ...caps.map(c=>Math.ceil(c.start*60)),
  Math.ceil((story.scenes[1].from+(story.scenes[1].to-story.scenes[1].from)*.30)*60),
  Math.ceil((story.scenes[1].from+(story.scenes[1].to-story.scenes[1].from)*.58)*60),
  Math.ceil((story.scenes[6].from+(story.scenes[6].to-story.scenes[6].from)*.75)*60),
]);
const out=checkFrames(frames,{cuts:[...indices],captions:true});
const pcm=execFileSync('ffmpeg',['-v','error','-i',file,'-vn','-ar','8000','-ac','1','-f','s16le','-'],{maxBuffer:6_000_000});
const silentPhrases=caps.filter(c=>{
  let loud=0,total=0;
  for(let i=2*Math.ceil(8000*c.start);i+1<Math.min(pcm.length,2*Math.floor(8000*c.end));i+=2) {
    total++;
    if(Math.abs(pcm.readInt16LE(i))>300)loud++;
  }
  return !total||loud/total<.075;
}).map(c=>c.scene+'@'+c.start);

console.log(JSON.stringify({sha256:await renderHash(file),scenes:story.scenes.length,narratedPhrases:caps.length,
  meaningEvents:retention.events.length,retentionWarnings:retentionCheck.warnings,duration:+meta.format.duration,size:[v.width,v.height],frameRate:v.r_frame_rate,videoCodec:v.codec_name,audioCodec:a?.codec_name,silentPhrases,decodedFrames:frames.length,
  edgeFrames:edge,blankFrames:blank,temporal:out.filter(x=>['pop','jerk'].includes(x.kind)),layoutDiagnostics:out.filter(x=>!['pop','jerk'].includes(x.kind))},null,2));
if(v.r_frame_rate!=='60/1'||frames.length!==Math.round(story.duration*60)||+v.nb_read_frames!==frames.length||!a||silentPhrases.length||edge.length||blank.length||out.some(x=>x.kind==='pop'||x.kind==='jerk'))process.exitCode=1;
