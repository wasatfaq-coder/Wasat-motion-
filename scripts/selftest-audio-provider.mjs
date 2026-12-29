import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {planNarration,stageNarration} from './lib/audio-provider.mjs';
import {hashFileSha256} from './lib/audio-provenance.mjs';

const input={version:2,sceneId:'opening',request:{provider:'openai',voiceId:'alloy',model:'gpt-realtime-2.1-mini',
  language:'ru',outputFormat:'mp3_24000_128',settings:{instructions:'Calm.'},options:{},text:'Образец.'}};
const receipt=(plan,file)=>({version:1,kind:'narration-generation-result',status:'completed',planSha256:plan.planSha256,
  provider:plan.request.provider,generationId:'test-fixture-id',hostId:'test-only-local-fixture',mediaSha256:hashFileSha256(file),
  authorization:{planSha256:plan.planSha256,scope:'paid-tts',permission:'explicit',approvedBy:'fixture-only',approvalId:'fixture-only'}});
const cli=path.resolve('scripts/prepare-audio-provider.mjs'), cache=path.resolve('scripts/vo-cache.mjs');

test('current OpenAI and existing ElevenLabs plans preserve exact text/options and reject deprecated/wrong routes',()=>{
 const plan=planNarration(input);
 assert.equal(plan.transport.kind,'openai-realtime');
 assert.equal(plan.transport.send[0].response.input[0].content[0].text,input.request.text);
 assert.equal(plan.transport.send[0].response.audio.output.voice,input.request.voiceId);
 assert.equal(plan.transport.receive.requiredStatus,'completed');
 assert.equal(plan.transport.credentialEnv,'OPENAI_API_KEY');
 assert.notEqual(planNarration({...input,request:{...input.request,text:'Другой текст'}}).planSha256,plan.planSha256);
 for(const extra of [{model:'gpt-4o-mini-tts'},{outputFormat:'mp3_44100_128'},{options:{seed:3}},{voiceId:'arbitrary'}])
   assert.throws(()=>planNarration({...input,request:{...input.request,...extra}}),/OpenAI adapter/);
 const eleven=planNarration({...input,request:{...input.request,provider:'elevenlabs',model:'eleven_v3',voiceId:'voice_id',
   outputFormat:'mp3_44100_128',options:{seed:42},settings:{stability:.5}}});
 assert.equal(eleven.transport.body.seed,42);
 assert.equal(eleven.transport.body.text,input.request.text);
 assert.equal(eleven.transport.body.language_code,'ru');
 assert.match(eleven.transport.endpoint,/voice_id\?output_format=mp3_44100_128$/);
 assert.throws(()=>planNarration({...input,request:{...input.request,provider:'unknown'}}),/Unknown voice provider/);
});

test('host transport stages real locally decodable WAV bytes, requires exact approval, and records in current vo-cache',()=>{
 const dir=fs.mkdtempSync(path.join(tmpdir(),'wasat-audio-provider-'));
 try {
  const wav=path.join(dir,'fixture.wav'), planFile=path.join(dir,'plan.json'), reqFile=path.join(dir,'request.json'), hostFile=path.join(dir,'host.json');
  // Synthetic PCM tone exclusively exercises the media/provenance checks; it is not speech or any production approval.
  execFileSync('ffmpeg',['-hide_banner','-v','error','-f','lavfi','-i','sine=frequency=640:sample_rate=24000:duration=0.1','-c:a','pcm_s16le',wav]);
  fs.writeFileSync(reqFile,JSON.stringify(input));
  const run=(cmd,args)=>spawnSync(process.execPath,[cmd,...args],{cwd:dir,encoding:'utf8'});
  const planned=run(cli,['plan',reqFile]);assert.equal(planned.status,0,planned.stderr);
  const plan=JSON.parse(planned.stdout), host=receipt(plan,wav);
  fs.writeFileSync(planFile,JSON.stringify(plan));
  const content=path.join(dir,'projects','fixture','content'), pub=path.join(dir,'public','fixture','audio','vo');
  fs.mkdirSync(content,{recursive:true});fs.mkdirSync(pub,{recursive:true});
  fs.writeFileSync(path.join(content,'script.json'),JSON.stringify({audioMode:'voiced',scenes:[{id:'opening',fragments:[{tts:input.request.text}],voiceRequest:{options:{}}}]}));
  fs.writeFileSync(path.join(content,'brief.yaml'),`voice_provider: openai\nvoice_id: alloy\nvoice_model: gpt-realtime-2.1-mini\nlanguage: ru\nvoice_output_format: mp3_24000_128\nvoice_settings: {"instructions":"Calm."}\n`);
  const mp3=path.join(pub,'opening.mp3'), out=path.join(dir,'receipt.json');
  for(const bad of [{...host,authorization:undefined},{...host,status:'failed'},{...host,mediaSha256:'0'.repeat(64)},{...host,planSha256:'0'.repeat(64)}])
    assert.throws(()=>stageNarration({plan,receipt:bad,inputFile:wav,outputFile:mp3,outputReceipt:out}),/Host generation receipt/);
  fs.writeFileSync(hostFile,JSON.stringify(host));
  const staged=run(cli,['stage',planFile,hostFile,wav,mp3,out]);assert.equal(staged.status,0,staged.stderr);
  const result=JSON.parse(fs.readFileSync(out,'utf8'));assert.equal(result.audioReview,'pending');
  assert.equal(result.sha256,hashFileSha256(mp3));assert.equal(result.providerProof.sourceMediaSha256,hashFileSha256(wav));
  const record=run(cache,['--topic','fixture','record','opening',host.generationId,'--receipt',out]);assert.equal(record.status,0,record.stderr);
  const asset=JSON.parse(fs.readFileSync(path.join(content,'assets.json'),'utf8'));
  assert.equal(asset.vo.opening.providerProof.hostReceiptSha256,result.providerProof.hostReceiptSha256);
  assert.match(run(cache,['--topic','fixture']).stdout,/opening cached/);
  assert.throws(()=>stageNarration({plan,receipt:host,inputFile:wav,outputFile:mp3,outputReceipt:out}),/do not overwrite/);
  const tampered={...plan,transport:{...plan.transport,endpoint:'https://unexpected.invalid'}};
  assert.throws(()=>stageNarration({plan:tampered,receipt:host,inputFile:wav,outputFile:path.join(dir,'new.mp3'),outputReceipt:path.join(dir,'new.json')}),/Generation plan changed/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
