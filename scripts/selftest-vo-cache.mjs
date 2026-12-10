import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {hashFileSha256} from './lib/audio-provenance.mjs';

const cli=path.resolve('scripts/vo-cache.mjs');
const dir=fs.mkdtempSync(path.join(tmpdir(),'wasat-vo-cache-'));
const content=path.join(dir,'projects','fixture','content');
const pub=path.join(dir,'public','fixture','audio','vo');
const audio=path.join(pub,'opening.mp3');
const asset=path.join(content,'assets.json');
const receipt=path.join(dir,'receipt.json');
const data=(f,v)=>fs.writeFileSync(f,JSON.stringify(v));
const get=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const brief=`voice_provider: elevenlabs
voice_id: engineer
voice_model: model-v4 # voice model
language: ru
voice_output_format: mp3_44100_128
voice_settings: {"stability":0.4,"similarity_boost":0.8}
`;
const briefFile=path.join(content,'brief.yaml');
const scriptFile=path.join(content,'script.json');
const registerFile=path.join(content,'visual-register.json');
const initial={audioMode:'voiced',scenes:[
  {id:'opening',fragments:[{tts:'[calm] Реальная реплика.',display:'Субтитры идут отдельно.'}],
    voiceRequest:{options:{seed:42,pronunciation_dictionary_locators:[{id:'one',version:'two'}]}}},
  {id:'pause',audioMode:'silent',fragments:[{display:'Без диктора.'}]},
]};
try{
  fs.mkdirSync(content,{recursive:true});
  fs.mkdirSync(pub,{recursive:true});
  fs.writeFileSync(briefFile,brief);
  data(scriptFile,initial);
  data(registerFile,{eventDirection:{trackSync:{mode:'voiced'}}});
  const run=(...args)=>spawnSync(process.execPath,[cli,'--topic','fixture',...args],{cwd:dir,encoding:'utf8'});
  const expect=(status,pattern,...args)=>{
    const r=run(...args);
    assert.equal(r.status,status,r.stdout+r.stderr);
    assert.match(r.stdout+r.stderr,pattern);
    return r;
  };
  const makeAudio=(hz,rate=44100)=>execFileSync('ffmpeg',['-hide_banner','-v','error','-y','-f','lavfi','-i',
    'sine=frequency='+hz+':sample_rate='+rate+':duration=0.25','-c:a','libmp3lame',audio],{stdio:'pipe'});
  makeAudio(440);
  expect(2,/missing, legacy or changed request/);
  const plan=JSON.parse(expect(0,/"opening"/,'request','opening').stdout);
  assert.deepEqual(plan.request,{
    text:'[calm] Реальная реплика.',provider:'elevenlabs',voiceId:'engineer',model:'model-v4',language:'ru',
    outputFormat:'mp3_44100_128',settings:{stability:.4,similarity_boost:.8},options:initial.scenes[0].voiceRequest.options,
  });
  const result={...plan,generationId:'gen-test',sha256:hashFileSha256(audio)};
  data(receipt,{...result,request:{...result.request,settings:{stability:.9}}});
  expect(1,/receipt must match exact TTS/,'record','opening','gen-test','--receipt',receipt);
  data(receipt,{...result,sha256:'0'.repeat(64)});
  expect(1,/receipt must match exact TTS/,'record','opening','gen-test','--receipt',receipt);
  data(receipt,result);
  expect(1,/use status, request/,'record','opening','gen-test');
  expect(1,/receipt must match exact TTS/,'record','opening','gen-other','--receipt',receipt);
  expect(0,/recorded opening/,'record','opening','gen-test','--receipt',receipt);
  expect(0,/opening cached[\s\S]*pause silent/);
  const original=fs.readFileSync(audio), record=get(asset);
  fs.writeFileSync(briefFile,brief.replace('{"stability":0.4,"similarity_boost":0.8}','{"similarity_boost":0.8,"stability":0.4}'));
  expect(0,/opening cached/);
  for(const [from,to] of [['0.4','0.5'],['engineer','translator'],['model-v4','model-v5'],['language: ru','language: ar'],
    ['elevenlabs','other-provider'],['mp3_44100_128','mp3_48000_128']]){
    fs.writeFileSync(briefFile,brief.replace(from,to));expect(2,/missing, legacy or changed/);
  }
  fs.writeFileSync(briefFile,brief);
  const change=fn=>{const s=structuredClone(initial);fn(s.scenes[0]);data(scriptFile,s);};
  change(s=>s.fragments[0].display='Изменились только субтитры.');
  expect(0,/opening cached/);
  change(s=>s.fragments[0].tts='[excited] Полностью другая реплика.');
  expect(2,/missing, legacy or changed/);
  change(s=>s.voiceRequest.options.seed=43);
  expect(2,/missing, legacy or changed/);
  change(s=>s.voiceRequest.options.pronunciation_dictionary_locators[0].version='three');
  expect(2,/missing, legacy or changed/);
  data(scriptFile,initial);
  makeAudio(800);
  expect(2,/bytes changed/);
  makeAudio(440,48000);
  expect(2,/requested sample rate/);
  expect(1,/requested sample rate/,'record','opening','gen-test','--receipt',receipt);
  fs.writeFileSync(audio,'fixture is not MP3');
  expect(2,/playable MP3/);
  fs.rmSync(audio);
  expect(2,/missing canonical narration/);
  fs.writeFileSync(audio,original);
  const renamed=path.join(pub,'alternate.mp3');
  fs.copyFileSync(audio,renamed);
  const wrong=structuredClone(record);
  wrong.vo.opening.file=wrong.vo.opening.file.replace('opening.mp3','alternate.mp3');
  data(asset,wrong);
  expect(2,/missing, legacy or changed/);
  const legacy=structuredClone(record);
  delete legacy.vo.opening.version;
  data(asset,legacy);
  expect(2,/legacy or changed/);
  data(asset,record);
  fs.rmSync(audio);
  fs.symlinkSync(renamed,audio);
  expect(2,/regular file within/);
  fs.rmSync(audio);
  fs.writeFileSync(audio,original);
  expect(1,/silent scene has no narration/,'request','pause');
  expect(1,/silent scene has no narration/,'record','pause','gen-test','--receipt',receipt);
  fs.copyFileSync(audio,path.join(pub,'pause.mp3'));
  expect(2,/pause UNEXPECTED VOICE/);
  fs.rmSync(path.join(pub,'pause.mp3'));
  // An explicitly trackless topic does not need voice credentials or even a brief file.
  fs.rmSync(briefFile);
  data(scriptFile,{audioMode:'silent',scenes:[initial.scenes[1]]});
  data(registerFile,{eventDirection:{trackSync:{mode:'silent'}}});
  expect(0,/pause silent/);
  data(scriptFile,{audioMode:'silent',scenes:[{...initial.scenes[1],fragments:[{tts:'Нельзя читать это.'}]}]});
  expect(1,/still declares narration/);
  console.log('Voice cache: exact TTS request/receipt and canonical MP3 bytes, stale/replaced/symlink/legacy assets, settings, per-scene options, and declared silence verified.');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
