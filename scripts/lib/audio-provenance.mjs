import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

export const hashFileSha256=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
export const isSha256=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);

export function voiceDurationMs(file){
  const data=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','a:0',
    '-show_entries','stream=codec_type:format=duration','-of','json','-i',file],
    {encoding:'utf8',stdio:['ignore','pipe','pipe']}));
  const seconds=Number(data.format?.duration);
  if(!data.streams?.some(stream=>stream.codec_type==='audio')||!Number.isFinite(seconds)||seconds<=0)
    throw new Error(`voice file has no playable audio duration: ${file}`);
  return Math.round(seconds*1000);
}

/** Hash the first actual audio stream as PCM, independent of container metadata. */
export function hashDecodedAudioSha256(file){
  return new Promise((resolve,reject)=>{
    const hash=createHash('sha256');
    let bytes=0,stderr='';
    const child=spawn('ffmpeg',['-hide_banner','-v','error','-xerror','-nostdin','-i',file,'-map','0:a:0',
      '-vn','-sn','-dn','-ac','2','-ar','48000','-c:a','pcm_s16le','-f','s16le','pipe:1'],
    {stdio:['ignore','pipe','pipe']});
    child.stdout.on('data',data=>{bytes+=data.length;hash.update(data);});
    child.stderr.on('data',data=>{stderr=(stderr+data.toString()).slice(-800);});
    child.on('error',reject);
    child.on('close',code=>{
      if(code!==0||bytes===0)reject(new Error(`cannot fingerprint decoded audio: ${stderr.trim()||'no playable audio stream'}`));
      else resolve(hash.digest('hex'));
    });
  });
}
