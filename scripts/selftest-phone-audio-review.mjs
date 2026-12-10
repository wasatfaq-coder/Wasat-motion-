import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';

const dir=mkdtempSync(path.join(tmpdir(),'wasat-phone-mix-'));
const data=(p,o)=>writeFileSync(path.join(dir,p),JSON.stringify(o));
try{
  mkdirSync(path.join(dir,'reviews'));
  const maker={maker:'Scene author'};
  const register={phoneAudioReview:{required:true,version:1},eventDirection:{referenceGate:maker,scenes:{
    click:{events:[{id:'latch',frame:24,resultFrame:28}]}
  }}};
  const sound={file:'audio/click.wav',beat:'catch',offset:0,volume:.4,reason:'audible latch',layer:'event',
    phoneCue:{event:'latch',phase:'action'}};
  const track={file:sound.file,frame:24,volume:sound.volume,reason:sound.reason};
  const timeline={fps:60,hasAudio:true,audioMode:'voiced',totalFrames:60,
    scenes:[{id:'click',from:0,durationInFrames:60,audio:'voice.mp3',sfx:[track]}]};
  data('visual-register.json',register);
  data('timeline.json',timeline);
  data('sound-map.json',{click:[sound]});
  const file=path.join(dir,'candidate.mp4'), silent=path.join(dir,'no-audio.mp4'), other=path.join(dir,'other.mp4');
  const make=(p,hz)=>execFileSync('ffmpeg',[
    '-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=white:s=128x192:r=60:d=1',
    ...(hz?['-f','lavfi','-i','sine=frequency='+hz+':sample_rate=48000:duration=1','-c:a','aac']:[]),
    '-c:v','libx264','-threads','1','-pix_fmt','yuv420p',p,
  ],{stdio:'pipe'});
  make(file,440);make(silent);make(other,880);
  const run=(media=file,args=[])=>spawnSync(process.execPath,['scripts/check-phone-audio-review.mjs',
    '--topic','fixture','--content',dir,'--timeline',path.join(dir,'timeline.json'),'--file',media,...args],{encoding:'utf8'});
  const bad=(pattern,media=file)=>{const r=run(media);assert.equal(r.status,1,r.stdout+r.stderr);assert.match(r.stderr,pattern);};
  const good=(media=file,pattern=/attestation/)=>{const r=run(media);assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,pattern);};
  const identify=media=>{const r=run(media,['--identity']);assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);};
  bad(/actual final MP4/);
  const id=identify(file);
  assert.notEqual(id.sha256,identify(other).sha256);
  assert.notEqual(id.finalAudioSha256,identify(other).finalAudioSha256);
  assert.deepEqual(id.scenes[0].cues,[{index:0,event:'latch',phase:'action',frame:24}]);
  // Synthetic contract fixture only. No claim of actual playback or audible dialogue.
  const proof={version:1,status:'pass',mode:'voiced',sha256:id.sha256,finalAudioSha256:id.finalAudioSha256,
    reviewer:{name:'Fixture reviewer',kind:'human',independent:true},
    playback:{output:'phone-speaker',device:'Fixture phone',playedFullMix:true},
    scenes:[{id:'click',speechClear:true,heardWords:'Synthetic phrase',
      cues:[{index:0,event:'latch',phase:'action',contactFrame:24,heardFrame:25,heardSound:'Fixture click',audible:true,masksSpeech:false}]}]};
  const write=patch=>{const p=structuredClone(proof);patch?.(p);data('reviews/phone-audio.json',p);};
  write();good();bad(/actual final MP4/,other);
  bad(/audio presence/,silent);
  write(p=>p.version=2);bad(/actual final MP4/);
  write(p=>p.finalAudioSha256='0'.repeat(64));bad(/decoded AAC/);
  write(p=>p.reviewer.name='Scene author');bad(/independent human/);
  write(p=>p.playback.output='headphones');bad(/phone speaker/);
  write(p=>p.scenes[0].cues[0].audible=false);bad(/audible observed sound/);
  write(p=>p.scenes[0].cues[0].heardFrame=34);bad(/80 ms/);
  write(p=>p.scenes[0].cues[0].masksSpeech=true);bad(/without masking/);
  write(p=>p.scenes[0].speechClear=false);bad(/clearly heard phrase/);
  write(p=>p.scenes[0].cues=[]);bad(/every critical/);
  data('sound-map.json',{click:[{...sound,phoneCue:undefined}]});bad(/must bind phoneCue/);
  data('sound-map.json',{click:[sound]});

  const fxOnly={...timeline,audioMode:'silent',scenes:[{...timeline.scenes[0],audio:''}]};
  data('timeline.json',fxOnly);
  write();bad(/audio mode/);
  write(p=>{p.mode='silent';p.scenes[0].speechClear=null;delete p.scenes[0].heardWords;p.scenes[0].cues[0].masksSpeech=null;});
  good();
  data('timeline.json',{...fxOnly,hasAudio:false,scenes:[{...fxOnly.scenes[0],sfx:[]}]});
  data('sound-map.json',{});
  bad(/must not claim/,silent);
  rmSync(path.join(dir,'reviews/phone-audio.json'));
  good(silent,/intentional silence/);
  bad(/audio presence/,file);
  console.log('Phone audio gate: exact MP4 and decoded AAC hashes, actual streams, human phone review, cue timing, masking, effects-only and intentional silence checked.');
}finally{rmSync(dir,{recursive:true,force:true});}
