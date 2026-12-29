import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {hashFileSha256,isSha256} from './audio-provenance.mjs';
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.trim().length>0;
const token=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_.-]*$/i.test(v);
const canonical=v=>Array.isArray(v)?v.map(canonical):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const fingerprint=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const validKeys=(v,allowed)=>object(v)&&Object.keys(v).every(k=>allowed.includes(k));
const outRate=fmt=>/^mp3_(22050|24000|32000|44100|48000)_\d+$/.exec(fmt??'')?.[1];
const voices=new Set(['alloy','ash','ballad','coral','echo','sage','shimmer','verse','marin','cedar']);
const ttsModel='gpt-realtime-2.1-mini';

// Maps the exact existing vo-cache request to a canonical provider operation.
// This module never sends requests. A capable host provides the generation and
// must obtain a separate exact-plan approval before calling a billed service.
export function planNarration(input){
  const r=input?.request;
  if(input?.version!==2||!token(input.sceneId)||!validKeys(r,['provider','voiceId','model','language','outputFormat','settings','options','text'])||
    ![r.provider,r.voiceId,r.model].every(token)||!text(r.text)||typeof r.language!=='string'||!(/^[a-z]{2,3}(?:-[a-zA-Z0-9]+)*$/).test(r.language)||!outRate(r.outputFormat)||!object(r.settings)||!object(r.options))
    throw Error('Expected the complete vo-cache request v2');
  let transport;
  if(r.provider==='openai'){
    // OpenAI's current TTS guide directs new integrations to Realtime, not
    // the deprecated /v1/audio/speech model family (shutdown Jan 2027).
    if(r.model!==ttsModel||!voices.has(r.voiceId)||r.outputFormat!=='mp3_24000_128'||!validKeys(r.settings,['instructions'])||Object.keys(r.options).length||
       (r.settings.instructions!==undefined&&(!text(r.settings.instructions)||r.settings.instructions.length>1024)))
      throw Error('OpenAI adapter requires gpt-realtime-2.1-mini, supported built-in voice, mp3_24000_128 output and optional instructions');
    const instructions=`Read the supplied text aloud exactly as written, in language ${r.language}. Do not answer questions in the narration or add words.`+(r.settings.instructions?` Voice delivery: ${r.settings.instructions}`:'');
    transport={kind:'openai-realtime',endpoint:'wss://api.openai.com/v1/realtime?model='+ttsModel,
      credentialEnv:'OPENAI_API_KEY',send:[{type:'response.create',response:{output_modalities:['audio'],
        audio:{output:{format:{type:'audio/pcm',rate:24000},voice:r.voiceId}},instructions,input:[{type:'message',role:'user',content:[{type:'input_text',text:r.text}]}]}}],
      receive:{audioEvent:'response.output_audio.delta',completeEvent:'response.done',requiredStatus:'completed',
        output:'WAV pcm_s16le, mono, 24000 Hz',outputBytesAre:'provider-audio wrapped as WAV; host must not edit narration'},
      disclosure:'Наррация сгенерирована ИИ, не реальным диктором.'};
  }else if(r.provider==='elevenlabs'){
    if(!/^([a-z]{2}|[a-z]{3})$/.test(r.language)||!validKeys(r.settings,['stability','similarity_boost','style','use_speaker_boost','speed'])||
      !validKeys(r.options,['seed','pronunciation_dictionary_locators','apply_text_normalization','apply_language_text_normalization']))
      throw Error('Unsupported ElevenLabs option; keep exact settings, do not silently drop fields');
    transport={kind:'elevenlabs-text-to-speech',method:'POST',endpoint:`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(r.voiceId)}?output_format=${r.outputFormat}`,
      credentialEnv:'ELEVENLABS_API_KEY',body:{text:r.text, model_id:r.model, language_code:r.language,voice_settings:r.settings,...r.options},
      receive:{output:'provider MP3 bytes',generationId:'provider response request-id'}};
  }else throw Error('Unknown voice provider; no implicit provider substitution');
  const plan={version:1,kind:'narration-generation-plan',sceneId:input.sceneId,request:structuredClone(r),
    transport,authorization:'explicit-per-plan',cost:'provider-account billing, not estimated by this adapter',requiresIndependentListening:true};
  return {...plan,planSha256:fingerprint(plan)};
}
function verifyPlan(plan){
  const rebuilt=planNarration({version:2,sceneId:plan?.sceneId,request:plan?.request});
  if(fingerprint(plan)!==fingerprint(rebuilt))throw Error('Generation plan changed; make a fresh request and approval');
  return rebuilt;
}
export function verifyHostReceipt(plan,receipt,mediaSha256){
  const verified=verifyPlan(plan);
  if(receipt?.version!==1||receipt.kind!=='narration-generation-result'||receipt.status!=='completed'||
    receipt.planSha256!==verified.planSha256||receipt.provider!==verified.request.provider||!text(receipt.generationId)||
    !isSha256(mediaSha256)||receipt.mediaSha256!==mediaSha256||receipt.authorization?.planSha256!==verified.planSha256||
    receipt.authorization?.scope!=='paid-tts'||receipt.authorization?.permission!=='explicit'||
    !text(receipt.authorization.approvedBy)||!text(receipt.authorization.approvalId)||!text(receipt.hostId))
    throw Error('Host generation receipt must match exact approved plan, provider, completed response and source media hash');
  return verified;
}
function probe(file){
  const p=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,codec_type,channels,sample_rate:format=format_name,duration','-of','json','-i',file],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
  const s=p.streams?.length===1?p.streams[0]:null;
  if(s?.codec_type!=='audio'||!(Number(p.format?.duration)>0))throw Error('Host did not deliver a playable complete audio file');
  return {...s,format:p.format.format_name};
}
// Staging uses local bytes only. No overwrite, no regeneration or network call.
// The v2 receipt is compatible with vo-cache record; transcription/ASR and
// independent listener still have to verify the generated pronunciation/mix.
export function stageNarration({plan,receipt,inputFile,outputFile,outputReceipt}){
  const source=hashFileSha256(inputFile), verified=verifyHostReceipt(plan,receipt,source);
  const rate=outRate(verified.request.outputFormat), stream=probe(inputFile);
  if(outputFile===outputReceipt||path.extname(outputFile)!=='.mp3'||fs.existsSync(outputFile)||fs.existsSync(outputReceipt))throw Error('New MP3 and receipt paths required; do not overwrite');
  const temporary=outputFile+'.'+process.pid+'.tmp', temporaryReceipt=outputReceipt+'.'+process.pid+'.tmp';
  let audioPublished=false,receiptPublished=false;
  try{
    if(verified.request.provider==='openai'){
      if(stream.format!=='wav'||stream.codec_name!=='pcm_s16le'||stream.sample_rate!=='24000'||stream.channels!==1)throw Error('OpenAI Realtime output must be exact mono 24 kHz PCM WAV');
      // Explicit deterministic transport conversion, not a second synthesis.
      // No audio frames are removed, stretched, normalized or synthesized.
      fs.writeFileSync(temporary,'',{flag:'wx'});
      execFileSync('ffmpeg',['-hide_banner','-v','error','-xerror','-nostdin','-y','-i',inputFile,'-map','0:a:0','-c:a','libmp3lame','-b:a','128k','-ac','1','-ar','24000','-map_metadata','-1','-f','mp3',temporary],{stdio:['ignore','pipe','pipe']});
    }else{
      if(stream.codec_name!=='mp3'||stream.sample_rate!==rate)throw Error('ElevenLabs output must match exact declared MP3 format/sample rate');
      fs.copyFileSync(inputFile,temporary,fs.constants.COPYFILE_EXCL);
    }
    if(source!==hashFileSha256(inputFile))throw Error('Provider media changed while staging');
    const normalized=probe(temporary);
    if(normalized.codec_name!=='mp3'||normalized.sample_rate!==rate)throw Error('Output does not match canonical MP3');
    const result={version:2,sceneId:verified.sceneId,request:verified.request,generationId:receipt.generationId,sha256:hashFileSha256(temporary),
      providerProof:{planSha256:verified.planSha256,hostId:receipt.hostId,sourceMediaSha256:source,
        hostReceiptSha256:fingerprint(receipt),approvalId:receipt.authorization.approvalId,
        conversion:verified.request.provider==='openai'?'pcm_s16le WAV 24000 mono -> MP3 24000 mono 128k':'unchanged MP3 bytes',
        ...(verified.transport.disclosure?{disclosure:verified.transport.disclosure}:{})},audioReview:'pending'};
    fs.writeFileSync(temporaryReceipt,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
    fs.linkSync(temporary,outputFile);audioPublished=true;
    fs.linkSync(temporaryReceipt,outputReceipt);receiptPublished=true;
    return result;
  }finally{
    if(audioPublished&&!receiptPublished)fs.unlinkSync(outputFile);
    for(const f of [temporary,temporaryReceipt])if(fs.existsSync(f))fs.unlinkSync(f);
  }
}
