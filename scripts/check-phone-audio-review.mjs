#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {argOf,requireTopic} from './lib/topic.mjs';
import {renderHash} from './check-reference-release.mjs';
import {hashDecodedAudioSha256} from './lib/audio-provenance.mjs';
import {phoneAudioPlan,phoneAudioReviewProblems} from './lib/phone-audio-review.mjs';

const required=p=>JSON.parse(readFileSync(p,'utf8'));
const optional=p=>existsSync(p)?required(p):null;
try{
  const t=requireTopic('phone-audio-review');
  const file=argOf(process.argv,'file',null);
  if(!file||file.startsWith('--'))throw new Error('specify the actual candidate MP4 with --file');
  const register=required(path.join(t.content,'visual-register.json'));
  const timeline=required(t.timeline);
  const plan=phoneAudioPlan(register,timeline,optional(path.join(t.content,'sound-map.json')));
  if(plan.problems.length)throw new Error(plan.problems.join('\n'));
  const sha256=await renderHash(file);
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name:format=duration','-of','json','-i',file],{encoding:'utf8'}));
  const audio=probe.streams.filter(s=>s.codec_type==='audio');
  if(audio.length>1||!probe.streams.some(s=>s.codec_type==='video')||audio.some(s=>s.codec_name!=='aac')||
    !Number.isFinite(Number(probe.format?.duration))||Math.abs(Number(probe.format.duration)-timeline.totalFrames/plan.fps)>.12)
    throw new Error('use the full video candidate with its one delivered AAC mix or no track for intentional silence');
  const identity={sha256,hasAudio:audio.length===1,finalAudioSha256:audio.length?await hashDecodedAudioSha256(file):null};
  if(sha256!==await renderHash(file))throw new Error('candidate changed during validation');
  if(identity.hasAudio!==plan.hasAudio)throw new Error('actual audio presence differs from the intended timeline');
  if(process.argv.includes('--identity')){
    console.log(JSON.stringify({...identity,version:1,mode:plan.mode,scenes:plan.scenes},null,2));
  }else{
    const report=optional(path.join(t.content,'reviews','phone-audio.json'));
    const failures=phoneAudioReviewProblems(plan,register,report,identity);
    if(failures.length)throw new Error(failures.join('\n'));
    console.log(plan.hasAudio?'Phone-speaker attestation covers the exact final mix and its critical audio cues.':'Confirmed intentional silence: no audio stream and no listening claimed.');
  }
}catch(error){console.error(error.message);process.exitCode=1;}
