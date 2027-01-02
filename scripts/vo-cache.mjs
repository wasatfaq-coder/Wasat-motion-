#!/usr/bin/env node
// Status: node scripts/vo-cache.mjs --topic SLUG (exit 2 when work is pending).
// Record: node scripts/vo-cache.mjs --topic SLUG record SCENE GENERATION --receipt FILE.
// Request receipt: node scripts/vo-cache.mjs --topic SLUG request SCENE (plan only).
// An approved provider response/download must be checked before supplying a receipt.
// The CLI binds the declared settings to the exact MP3; it does not call or authenticate a provider.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {argOf,requireTopic} from './lib/topic.mjs';
import {hashFileSha256,isSha256} from './lib/audio-provenance.mjs';
import {planNarration} from './lib/audio-provider.mjs';
import {inferredAudioMode,sceneAudioMode,speechWords} from './lib/speech-tokens.mjs';

const VERSION=2;
const slug=/^[a-z0-9][a-z0-9_-]*$/i;
const token=/^[a-z0-9][a-z0-9_.-]*$/i;
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.trim().length>0;
const canonical=x=>Array.isArray(x)?x.map(canonical):object(x)
  ?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const fingerprint=request=>createHash('sha256').update(JSON.stringify(canonical(request))).digest('hex');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const textOf=scene=>(scene.fragments??[]).map(f=>typeof f?.tts==='string'?f.tts:'').join(' ').trim();
const outputRate=v=>typeof v==='string'?/^mp3_(22050|24000|32000|44100|48000)(?:_\d+)?$/.exec(v)?.[1]:null;

// Only the existing flat safe keys and an optional inline JSON object are read from brief.yaml.
// Per-scene JSON voiceRequest overrides can specify a distinct voice/language and provider options.
function voiceDefaults(brief){
  const field=k=>{
    const values=[...brief.matchAll(new RegExp('^'+k+':[^\\S\\r\\n]*(.*)$','gm'))];
    if(values.length>1)throw new Error('brief repeats '+k);
    const raw=values[0]?.[1].trim();
    if(!raw){if(values.length&&k==='voice_settings')throw new Error('brief voice_settings must be an inline JSON object');return undefined;}
    const value=raw.replace(/\s+#.*$/,'').trim();
    if(!value||value==='null'||value==='~')return undefined;
    return /^["']/.test(value)?value.slice(1,-1):value;
  };
  return {
    provider:field('voice_provider')??'elevenlabs',
    voiceId:field('voice_id'),
    model:field('voice_model'),
    language:field('language')??'ru',
    outputFormat:field('voice_output_format')??'mp3_44100_128',
    settings:JSON.parse(field('voice_settings')??'{}'),
    options:{},
  };
}

function requestFor(scene,defaults){
  const speech=textOf(scene);
  if(!speechWords(speech).length)throw new Error(scene.id+': voiced scene has no TTS text');
  const custom=scene.voiceRequest??{};
  if(!object(custom)||Object.keys(custom).some(k=>!Object.hasOwn(defaults,k)))
    throw new Error(scene.id+': invalid voiceRequest keys; use provider, voiceId, model, language, outputFormat, settings or options');
  const request={...defaults,...custom,text:speech};
  if(![request.provider,request.voiceId,request.model].every(v=>typeof v==='string'&&token.test(v))||
    !/^[a-z]{2,3}(?:-[a-zA-Z0-9]+)*$/.test(request.language)||!outputRate(request.outputFormat)||
    !object(request.settings)||!object(request.options))
    throw new Error(scene.id+': explicit usable voice settings (provider, voice, model, language, MP3 format and settings/options objects) are required');
  return request;
}

function verifyProviderProof(sceneId, request, proof){
  // Existing manually verified ElevenLabs v2 receipts remain compatible.
  // A new Realtime transport must retain the exact approved host operation.
  if(proof==null){if(request.provider==='openai')throw new Error('OpenAI narration needs a staged host provider proof');return;}
  const plan=planNarration({version:VERSION,sceneId,request});
  const conversion=request.provider==='openai'?'pcm_s16le WAV 24000 mono -> MP3 24000 mono 128k':'unchanged MP3 bytes';
  if(proof.planSha256!==plan.planSha256||!text(proof.hostId)||!text(proof.approvalId)||!isSha256(proof.sourceMediaSha256)||
    !isSha256(proof.hostReceiptSha256)||proof.conversion!==conversion||
    (request.provider==='openai'&&proof.disclosure!==plan.transport.disclosure))throw new Error('Provider proof does not match exact host transport');
}

function verifyFile(root,file,request){
  if(!fs.existsSync(file))throw new Error('missing canonical narration MP3');
  const real=fs.realpathSync(file), relative=path.relative(root,real);
  if(relative.startsWith('..'+path.sep)||relative==='..'||path.isAbsolute(relative)||
    fs.lstatSync(file).isSymbolicLink()||!fs.statSync(real).isFile())
    throw new Error('narration must be a regular file within the canonical topic audio directory');
  const before=hashFileSha256(real);
  let stream,duration;
  try {
    const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,codec_type,sample_rate:format=duration','-of','json','-i',real],
      {encoding:'utf8',stdio:['ignore','pipe','pipe']}));
    stream=probe.streams?.length===1?probe.streams[0]:null;
    duration=Number(probe.format?.duration);
  }catch{throw new Error('narration file is not a playable MP3');}
  if(stream?.codec_type!=='audio'||stream.codec_name!=='mp3'||stream.sample_rate!==outputRate(request.outputFormat)||!(duration>0))
    throw new Error('narration is not a playable MP3 in the requested sample rate');
  if(before!==hashFileSha256(real))throw new Error('narration changed during verification');
  return before;
}

function main(){
  const topic=requireTopic('vo-cache');
  const readIf=(file,def)=>fs.existsSync(file)?read(file):def;
  const script=read(path.join(topic.content,'script.json'));
  const register=readIf(path.join(topic.content,'visual-register.json'),{});
  if(!Array.isArray(script.scenes)||!script.scenes.length)throw new Error('write the scene script before checking voice');
  const mode=inferredAudioMode(script,register);
  const sceneMap=new Map();
  for(const scene of script.scenes) {
    if(typeof scene?.id!=='string'||!slug.test(scene.id)||sceneMap.has(scene.id))throw new Error('scene IDs must be unique and safe');
    const sceneMode=sceneAudioMode(scene,mode);
    sceneMap.set(scene.id,{scene,mode:sceneMode});
  }
  if(mode==='voiced'&&![...sceneMap.values()].some(s=>s.mode==='voiced'))throw new Error('declare a fully silent topic explicitly');
  const args=process.argv.slice(2);
  const pos=[];
  for(let i=0;i<args.length;i++){
    if(['--topic','--content','--public-prefix','--receipt'].includes(args[i])){
      if(!args[i+1]||args[i+1].startsWith('--'))throw new Error(args[i]+' needs a value');
      i++;
    }else if(args[i].startsWith('--'))throw new Error('unknown option '+args[i]);
    else pos.push(args[i]);
  }
  const [command,id,gen]=pos;
  const cmd=command==='status'?undefined:command;
  const receiptPath=argOf(process.argv,'receipt',null);
  if(!((pos.length===0||pos.length===1&&command==='status')&&!receiptPath||pos.length===2&&cmd==='request'&&!receiptPath||
    pos.length===3&&cmd==='record'&&text(gen)&&receiptPath))
    throw new Error('use status, request SCENE, or record SCENE GENERATION --receipt FILE');
  const selected=cmd?sceneMap.get(id):null;
  if(cmd&&!selected)throw new Error('unknown narration scene '+id);
  if(selected?.mode==='silent')throw new Error(id+': explicitly silent scene has no narration to request or record');
  const defaults=[...sceneMap.values()].some(s=>s.mode==='voiced')
    ?voiceDefaults(fs.readFileSync(path.join(topic.content,'brief.yaml'),'utf8')):null;
  if(cmd==='request'){
    console.log(JSON.stringify({version:VERSION,sceneId:id,request:requestFor(selected.scene,defaults)},null,2));
    return;
  }
  if(topic.prefix&&!slug.test(topic.prefix))throw new Error('voice cache requires a canonical topic prefix');
  const root=path.resolve('public',topic.prefix??'','audio','vo');
  const fileOf=key=>path.join('public',topic.prefix??'','audio','vo',key+'.mp3');
  const assetsPath=path.join(topic.content,'assets.json');
  const assets=readIf(assetsPath,{});
  if(!object(assets)||assets.vo!=null&&!object(assets.vo))throw new Error('invalid assets.json voice register');
  assets.vo??={};
  if(cmd==='record'){
    const request=requestFor(selected.scene,defaults);
    const file=fileOf(id), sha256=verifyFile(root,file,request);
    const receipt=read(receiptPath);
    if(receipt?.version!==VERSION||receipt.sceneId!==id||receipt.generationId!==gen||
      !same(receipt.request,request)||receipt.sha256!==sha256)
      throw new Error(id+': receipt must match exact TTS request, generation identifier and downloaded MP3 SHA-256');
    verifyProviderProof(id,request,receipt.providerProof);
    assets.vo[id]={version:VERSION,file,key:fingerprint(request),request,generationId:gen,sha256,...(receipt.providerProof?{providerProof:receipt.providerProof}:{})};
    const temp=assetsPath+'.'+process.pid+'.tmp';
    try{
      fs.writeFileSync(temp,JSON.stringify(assets,null,2)+'\n',{flag:'wx'});
      fs.renameSync(temp,assetsPath);
    }finally{if(fs.existsSync(temp))fs.rmSync(temp);}
    console.log('recorded',id);
    return;
  }
  for(const [id,s] of sceneMap) {
    if(s.mode==='silent'){
      if(fs.existsSync(fileOf(id))||Object.hasOwn(assets.vo,id)) {
        console.log(id,'UNEXPECTED VOICE', '(silent scene has a stored record or canonical MP3; review and remove stale artifacts explicitly)');
        process.exitCode=2;
      }else console.log(id,'silent (no narration)');
      continue;
    }
    const a=Object.hasOwn(assets.vo,id)?assets.vo[id]:null;
    try{
      const request=requestFor(s.scene,defaults);
      if(a?.version!==VERSION||!text(a.generationId)||a.file!==fileOf(id)||!isSha256(a.sha256)||
        !same(a.request,request)||a.key!==fingerprint(request))throw new Error('missing, legacy or changed request/receipt');
      verifyProviderProof(id,request,a.providerProof);
      if(verifyFile(root,a.file,request)!==a.sha256)throw new Error('narration bytes changed since recording');
      console.log(id,'cached');
    }catch(error){
      console.log(id,'NEEDS VOICE', '('+error.message+')');
      process.exitCode=2;
    }
  }
}

try{main();}
catch(error){console.error('vo-cache: '+error.message);process.exitCode=1;}
