import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync, realpathSync, statSync, existsSync, lstatSync, writeFileSync, linkSync, unlinkSync, renameSync} from 'node:fs';
import path from 'node:path';

export const sfxId = v => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,80}$/.test(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const sha = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const https = v => {try {return new URL(v).protocol === 'https:';} catch {return false;}};
export const hashBytes = v => createHash('sha256').update(v).digest('hex');

// A source attestation is not a listening proof. A named reviewer must explicitly
// distinguish a recorded material from a stylized/generated material accent.
export function materialRecordValid(v, sourceSha) {
  return v && sfxId(v.material) && Array.isArray(v.effects) && v.effects.length > 0 &&
    new Set(v.effects).size === v.effects.length && v.effects.every(e => ['material-impact','material-slide'].includes(e)) &&
    ['recorded','stylized'].includes(v.kind) && text(v.evidence) && text(v.reviewer) && v.sourceSha256 === sourceSha;
}
function rights(entry, sourceSha = entry.sha256) {
  if (entry.license === 'CC0') return text(entry.author) && https(entry.source) && https(entry.url);
  const r = entry.rights;
  return entry.license === 'host-authorized' && text(entry.author) && text(entry.source) &&
    r?.scope === 'wasat-sfx-render' && r?.permission === 'explicit' && text(r.approvedBy) &&
    text(r.approvalId) && r.sourceSha256 === sourceSha;
}
export function readWav(file) {
  const info = JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,codec_type,channels,sample_rate:format=format_name,duration','-of','json','-i',file],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
  const stream=info.streams?.length===1?info.streams[0]:null;
  const seconds=Number(info.format?.duration);
  if (info.format?.format_name !== 'wav' || stream?.codec_type !== 'audio' ||
    !['pcm_s16le','pcm_s24le','pcm_s32le','pcm_f32le','pcm_u8'].includes(stream.codec_name) ||
    ![1,2].includes(stream.channels) || !(seconds>0 && seconds<=30)) throw Error('Expected a local playable PCM WAV SFX of at most 30 seconds');
  return {channels:stream.channels, seconds};
}
export function localSfxCandidate(root, manifest, id) {
  if (!sfxId(id)) return {id, reason:'invalid-effect-id'};
  const entry = manifest?.sfx?.[id], relative = `public/audio/sfx/${id}.wav`;
  if (!entry || manifest?.sfx_excluded?.[id]) return {id, reason:'missing-or-excluded-catalog-entry'};
  if (entry.file !== relative || !sha(entry.sha256) || !rights(entry,entry.derived?.sourceSha256??entry.sha256))
    return {id, reason:'unverified-local-license-record'};
  if (entry.materialRecord && !materialRecordValid(entry.materialRecord,entry.derived?.sourceSha256??entry.sha256))
    return {id,reason:'invalid-material-evidence'};
  if (entry.derived) {
    const source=manifest.sfx[entry.derived.sourceId];
    if (!source || source.derived || source.sha256!==entry.derived.sourceSha256 ||
      !Number.isFinite(entry.derived.pan) || Math.abs(entry.derived.pan)>.35 ||
      !localSfxCandidate(root,manifest,entry.derived.sourceId).file) return {id,reason:'stale-or-invalid-spatial-source'};
  }
  try {
    const rootReal=realpathSync(root), file=path.join(rootReal,relative);
    if (realpathSync(file)!==file || !statSync(file).isFile()) return {id,reason:'unsafe-local-file'};
    const bytes=readFileSync(file), sha256=hashBytes(bytes);
    if (sha256!==entry.sha256) return {id,reason:'bytes-hash-mismatch'};
    if (bytes.length<44 || bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE') return {id,reason:'not-wav'};
    // Decode metadata for new recordings/derived files. Legacy six entries
    // were hash-pinned already and need no added FFprobe dependency here.
    if (entry.materialRecord || entry.derived || entry.license==='host-authorized') readWav(file);
    return {id,file:`audio/sfx/${id}.wav`,sha256,license:entry.license,author:entry.author,source:entry.source,
      ...(entry.url?{url:entry.url}:{}),...(entry.materialRecord?{materialEvidence:entry.materialRecord}:{}),
      materialVerified:entry.materialRecord?.kind==='recorded',...
        (entry.derived?{spatial:entry.derived}:{})};
  } catch {return {id,reason:'missing-or-unreadable-local-file'};}
}

// Screen centre is neutral. Modest equal-power balance preserves audibility
// when a phone folds a scene to mono. No invented depth or surround.
export function panForScreen(position) {
  if (!position || Object.keys(position).some(k=>!['x','reason'].includes(k)) ||
    !Number.isFinite(position.x) || position.x<0 || position.x>1 || !text(position.reason))
    throw Error('SFX position requires authored normalized x (0..1) and reason');
  return Math.round((position.x*2-1)*35)/100;
}
export function panPcm16(mono, pan) {
  if (!Buffer.isBuffer(mono)||!mono.length||mono.length%2||!Number.isFinite(pan)||Math.abs(pan)>.35) throw Error('Invalid mono PCM or authored pan');
  const g=[Math.cos((pan+1)*Math.PI/4),Math.sin((pan+1)*Math.PI/4)];
  const data=Buffer.alloc(mono.length*2);
  for(let i=0;i<mono.length/2;i++) for(let c=0;c<2;c++) data.writeInt16LE(Math.round(mono.readInt16LE(i*2)*g[c]),4*i+2*c);
  return data;
}
function wavFromPcm(data) {
  const header=Buffer.alloc(44);
  header.write('RIFF',0);header.writeUInt32LE(36+data.length,4);header.write('WAVEfmt ',8);
  header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22);
  header.writeUInt32LE(48000,24);header.writeUInt32LE(192000,28);header.writeUInt16LE(4,32);
  header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(data.length,40);
  return Buffer.concat([header,data]);
}
export function deriveSpatialWav(root, manifest, id, pan) {
  const c=localSfxCandidate(root,manifest,id);
  if(!c.file||c.spatial) throw Error(`SFX source is not an eligible original: ${c.reason??id}`);
  const source=path.join(realpathSync(root),'public',c.file);readWav(source);
  if(!Number.isFinite(pan)||Math.abs(pan)>.35) throw Error('Pan must be between -0.35 and 0.35');
  const mono=execFileSync('ffmpeg',['-hide_banner','-v','error','-xerror','-nostdin','-i',source,'-ac','1','-ar','48000','-c:a','pcm_s16le','-f','s16le','pipe:1'],{maxBuffer:12*1024*1024});
  if(hashBytes(readFileSync(source))!==c.sha256) throw Error('Source changed during spatial derivation');
  return {bytes:wavFromPcm(panPcm16(mono,pan)),source:c};
}
// Explicitly install a source or derived effect atomically as a new asset.
// This does not write a sound map, mark listening approved or make network calls.
export function installSfx(root, manifestFile, id, bytes, entry) {
  if(!sfxId(id)) throw Error('Unsafe effect id');
  const dir=path.join(realpathSync(root),'public','audio','sfx');
  if(realpathSync(dir)!==dir||realpathSync(manifestFile)!==path.join(dir,'licenses.json')||lstatSync(manifestFile).isSymbolicLink())throw Error('Unsafe catalog path');
  const manifest=JSON.parse(readFileSync(manifestFile,'utf8'));
  if(manifest.sfx[id]||manifest.sfx_excluded?.[id]||existsSync(path.join(dir,id+'.wav')))throw Error('Existing SFX ID; use a new ID');
  const lock=path.join(dir,'.catalog-write.lock'), out=path.join(dir,id+'.wav');
  const temp=out+'.'+process.pid+'.tmp', manifestTemp=manifestFile+'.'+process.pid+'.tmp';
  // Re-read and fingerprint under a lock; no concurrent local writes are accepted.
  writeFileSync(lock,'',{flag:'wx'});
  let published=false;
  try {
    const current=JSON.parse(readFileSync(manifestFile,'utf8'));
    if(JSON.stringify(current)!==JSON.stringify(manifest))throw Error('Catalog changed during installation');
    writeFileSync(temp,bytes,{flag:'wx'});readWav(temp);
    const record={...entry,file:`public/audio/sfx/${id}.wav`,sha256:hashBytes(bytes)};
    linkSync(temp,out);published=true;
    current.sfx[id]=record;
    const verification=localSfxCandidate(root,current,id);
    if(!verification.file)throw Error('New SFX rejected: '+verification.reason);
    writeFileSync(manifestTemp,JSON.stringify(current,null,2)+'\n',{flag:'wx'});
    // Atomic rename in same directory keeps old catalog until fully prepared.
    renameSync(manifestTemp,manifestFile);
    published=false;
    return verification;
  }finally{
    if(published)unlinkSync(out);
    for(const f of [temp,manifestTemp,lock])if(existsSync(f))unlinkSync(f);
  }
}

/** Validate opt-in material/spatial cues against the current local asset bytes.
 * Legacy sound maps are unchanged; new host or derived assets cannot bypass
 * the explicit exact asset hash merely by omitting the new fields. */
export function authoredSfxProof(root, cue) {
  const match=/^audio\/sfx\/([a-z0-9][a-z0-9-]{0,80})\.wav$/.exec(cue?.file??'');
  const manifestFile=path.resolve(root,'public/audio/sfx/licenses.json');
  const opted=['assetSha256','material','materialEffect','position'].some(k=>cue?.[k]!==undefined);
  if(!match||!existsSync(manifestFile)){
    if(opted)throw Error('Material/spatial cue needs a verified canonical local catalog file');
    return null;
  }
  const manifest=JSON.parse(readFileSync(manifestFile,'utf8')), id=match[1], entry=manifest.sfx?.[id];
  const asset=localSfxCandidate(root,manifest,id);
  if(!asset.file)throw Error('Rejected local SFX: '+asset.reason);
  if(!opted&&!entry.derived&&entry.license==='CC0'&&!entry.materialRecord)return null;
  if(cue.assetSha256!==asset.sha256)throw Error('SFX cue must bind exact verified asset SHA-256');
  if((cue.material!==undefined||cue.materialEffect!==undefined||entry.materialRecord)&&
    (asset.materialEvidence?.material!==cue.material||!asset.materialEvidence?.effects.includes(cue.materialEffect)))
      throw Error('SFX cue material/action does not match local source evidence');
  const pan=cue.position!==undefined?panForScreen(cue.position):null;
  if((pan!==null||asset.spatial)&&asset.spatial?.pan!==pan)throw Error('SFX cue needs the exact derived spatial pan');
  // New sources use decoded peak alignment, not an old onset-table fallback.
  if(cue.align!=='peak')throw Error('New authored SFX requires decoded peak alignment');
  return {assetSha256:asset.sha256,...(entry.materialRecord?{material:cue.material,materialEffect:cue.materialEffect,
    materialKind:entry.materialRecord.kind}:{}),...(asset.spatial?{pan,position:cue.position,sourceSha256:asset.spatial.sourceSha256}:{})};
}
