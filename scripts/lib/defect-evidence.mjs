import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {ffmpegPassthroughArgs} from './ffmpeg-compat.mjs';

const exec = promisify(execFile);
const tools = {maxBuffer: 8 * 1024 * 1024, timeout: 240_000};
const nonblank = s => typeof s === 'string' && s.trim().length > 0;
const sha = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const int = n => Number.isSafeInteger(n) && n >= 0;
const phases = ['original','preview','final'];
const priorityWeight = {P0:3,P1:2,P2:1};
const notePriority = {BLOCKER:'P0',MAJOR:'P1',MINOR:'P2'};
export const defectCategories = ['geometry','annotation','motion','composite','continuity','layout','readability','timing','sound','other'];
const tidy = s => String(s ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
const ratio = text => {
  const values = String(text).match(/^(\d+)\/(\d+)$/);
  return values && Number(values[2]) > 0 ? Number(values[1]) / Number(values[2]) : NaN;
};

export async function defectFileHash(file) {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}
async function fileIdentity(file) {
  const s = await stat(file,{bigint:true});
  if (!s.isFile()) throw new Error('expected a regular MP4 file');
  return [s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':');
}
async function inAssets(base, value) {
  if (!nonblank(value) || value.includes('\\') || path.isAbsolute(value) || value.split('/').includes('..') ||
      path.extname(value).toLowerCase() !== '.mp4')
    throw new Error('evidence clip must be a relative .mp4 path inside the project');
  const resolved = await realpath(path.resolve(base,value));
  const relative = path.relative(base,resolved);
  if (!relative || relative.startsWith('..'+path.sep) || relative === '..' || path.isAbsolute(relative))
    throw new Error('evidence clip leaves the project directory');
  return resolved;
}

async function probe(file) {
  const {stdout} = await exec('ffprobe',['-v','error','-select_streams','v','-count_frames',
    '-show_entries','format=format_name:stream=width,height,avg_frame_rate,r_frame_rate,nb_read_frames',
    '-of','json',file],tools);
  const x = JSON.parse(stdout);
  const [v] = x.streams ?? [];
  const fps = ratio(v?.avg_frame_rate);
  const frames = Number(v?.nb_read_frames);
  if (!x.format?.format_name?.split(',').includes('mp4') || x.streams?.length !== 1 ||
      !Number.isFinite(fps) || fps <= 0 || fps > 240 || Math.abs(fps - ratio(v.r_frame_rate)) > 1e-6 ||
      !Number.isFinite(ratio(v.r_frame_rate)) || !int(frames) || !frames || frames > 100_000 ||
      !int(v.width) || !int(v.height) || !v.width || !v.height)
    throw new Error('expected one bounded MP4 video stream with a supported constant frame rate and decoded frame count');
  return {fps,frames,width:v.width,height:v.height};
}

async function hashFrames(file, indexes) {
  const select = indexes.map(n => 'eq(n\\,'+n+')').join('+');
  const {stdout} = await exec('ffmpeg',['-hide_banner','-v','error','-xerror','-threads','1','-i',file,
    '-map','0:v:0','-an','-sn','-dn','-filter_threads','1','-vf','select='+select+',format=rgb24',
    '-c:v','rawvideo','-threads:v','1',...ffmpegPassthroughArgs(),
    '-frames:v',String(indexes.length),'-f','framehash','-hash','sha256','-'],tools);
  const tb = stdout.match(/^#tb\s+0:\s*(\d+\/\d+)/m)?.[1];
  const rows = stdout.split('\n').filter(line => /^0,/.test(line)).map(line => line.split(',').map(col => col.trim()));
  if (!Number.isFinite(ratio(tb)) || rows.length !== indexes.length || rows.some(r => !sha(r[5]) || !Number.isFinite(Number(r[2]))))
    throw new Error('could not decode all cited frame witnesses');
  return rows.map((r,i) => ({frame:indexes[i],sha256:r[5],seconds:Number(r[2])*ratio(tb)}));
}

export async function captureDefectEvidence(file, indexes) {
  if (!Array.isArray(indexes) || !indexes.length || indexes.length > 300 ||
      indexes.some((n,i)=>!int(n) || (i>0 && n<=indexes[i-1])))
    throw new Error('choose 1–300 distinct increasing frame numbers');
  const absolute = path.resolve(file);
  const before = await fileIdentity(absolute);
  const [info, sha256] = await Promise.all([probe(absolute),defectFileHash(absolute)]);
  if (indexes.some(n => n >= info.frames)) throw new Error('evidence frame is out of bounds');
  const decoded = await hashFrames(absolute,indexes);
  if (decoded.some(r => Math.abs(r.seconds-r.frame/info.fps) > Math.min(0.002,0.2/info.fps)))
    throw new Error('evidence needs zero-based constant frame timing at the cited frames');
  if (before !== await fileIdentity(absolute)) throw new Error('MP4 changed while checking evidence');
  return {sha256, ...info, witnesses:decoded.map(({frame,sha256})=>({frame,sha256}))};
}

export function defectLedgerProblems(ledger,notes=[]) {
  const errors = [];
  if (ledger?.version !== 1 || !sha(ledger?.finalSha256)) errors.push('record version 1 and SHA-256 of the exact final-candidate MP4');
  const reviewer = ledger?.reviewer;
  if (!nonblank(ledger?.maker) || !nonblank(reviewer?.name) || tidy(ledger?.maker) === tidy(reviewer?.name) ||
      !['human','model'].includes(reviewer?.kind) || reviewer?.independent !== true || reviewer?.watchedFullVideo !== true)
    errors.push('the full video requires a named independent human or model reviewer and an explicit full-watch attestation');
  if (!Array.isArray(ledger?.findings) || ledger.findings.length > 100)
    return [...errors,'provide a consolidated findings array (maximum 100)'];
  if (ledger.outcome !== (ledger.findings.length ? 'findings' : 'no-findings'))
    errors.push('declare findings or independent no-findings; do not invent a defect');
  if (!nonblank(ledger.reviewNotes)) errors.push('state what the independent reviewer actually checked');
  const seen = new Set(), linked = new Map();
  const knownNotes=new Map(notes.filter(n=>nonblank(n?.id)).map(n=>[n.id,n]));
  for (const [i,f] of ledger.findings.entries()) {
    const label = nonblank(f?.id) ? f.id : 'finding '+(i+1);
    const fail = s => errors.push(label+': '+s);
    if (typeof f?.id!=='string' || !/^[a-z][a-z0-9-]*$/i.test(f.id) || seen.has(f.id)) fail('use distinct finding IDs');
    else seen.add(f.id);
    const noteId=f?.noteId ?? (knownNotes.has(f?.id) ? f.id : null);
    if (noteId!==null) {
      const note=knownNotes.get(noteId);
      if (!note || linked.has(noteId)) fail('linked development note must exist and be linked only once');
      else {
        linked.set(noteId,f);
        if (priorityWeight[f.priority] < priorityWeight[notePriority[note.severity]])
          fail('cannot lower the priority of a linked development note');
      }
    }
    if (!['P0','P1','P2'].includes(f?.priority) || !defectCategories.includes(f.category) || !nonblank(f.observation))
      fail('record a P0/P1/P2 priority, supported category and observed defect');
    if (f?.status !== 'resolved') {
      if (f?.priority !== 'P2' || f?.status !== 'deferred' || !nonblank(f.deferReason))
        fail('unresolved finding blocks release; only recorded P2 deferrals are allowed');
      continue;
    }
    if (!nonblank(f.fix)) fail('describe the concrete correction');
    for (const phase of phases) {
      const row = f.evidence?.[phase];
      if (!nonblank(row?.observed) || !sha(row?.sha256) ||
          (phase !== 'final' ? !nonblank(row?.file) : row?.file != null || row.sha256 !== ledger.finalSha256))
        fail(phase+' needs the exact clip identity and a concrete observation');
      const frames = row?.witnesses;
      if (!Array.isArray(frames) || frames.length !== 3 || frames.some((item,n) =>
        !int(item?.frame) || !sha(item?.sha256) || (n > 0 && item.frame <= frames[n-1]?.frame)))
        fail(phase+' must cite three ordered decoded frames: before, at and after the observation');
    }
    const original = f.evidence?.original;
    const preview = f.evidence?.preview;
    const final = f.evidence?.final;
    if (preview?.sha256 === original?.sha256 || final?.sha256 === original?.sha256)
      fail('original, faulty evidence cannot also stand in for a corrected phase');
    if (preview?.sha256 === final?.sha256 && (!nonblank(final?.sameAsPreviewReason) ||
        !Array.isArray(preview?.witnesses) || !Array.isArray(final?.witnesses) ||
        preview.witnesses.length !== final.witnesses.length ||
        preview.witnesses.some((w,i)=>w?.frame!==final.witnesses[i]?.frame || w?.sha256!==final.witnesses[i]?.sha256)))
      fail('matching preview and final bytes need explicit unchanged-promotion reasoning and identical witness frames');
  }
  for (const note of knownNotes.values()) {
    if (note.legacy===true || !['BLOCKER','MAJOR'].includes(note.severity)) continue;
    if (note.status!=='fixed') errors.push(note.id+': development note still blocks release');
    if (!linked.has(note.id)) errors.push(note.id+': blocking development note must be included in the release evidence');
  }
  return errors;
}

export async function verifyDefectLedger({ledger,notes=[],file,assetRoot=process.cwd()}) {
  const errors = defectLedgerProblems(ledger,notes);
  if (errors.length) return errors;
  const exact = await realpath(path.resolve(file));
  const finalIdentity = await fileIdentity(exact);
  if (await defectFileHash(exact) !== ledger.finalSha256) return ['ledger does not match the SHA-256 of the exact final candidate'];
  const root = await realpath(assetRoot);
  const requests = new Map(), bindings = [];
  for (const found of ledger.findings.filter(f => f.status === 'resolved')) {
    for (const phase of phases) {
      try {
        const row = found.evidence[phase];
        const target = phase === 'final' ? exact : await inAssets(root,row.file);
        if (!requests.has(target)) requests.set(target,new Set());
        row.witnesses.forEach(w=>requests.get(target).add(w.frame));
        bindings.push({found,phase,row,target});
      } catch(error) { errors.push(found.id+'/'+phase+': '+error.message); }
    }
  }
  if (!requests.has(exact)) {
    try { await probe(exact); }
    catch(error) { errors.push('final: '+error.message); }
  }
  const clips = new Map();
  for (const [target,set] of requests) {
    try { clips.set(target,await captureDefectEvidence(target,[...set].sort((a,b)=>a-b))); }
    catch(error) { errors.push(path.basename(target)+': '+error.message); }
  }
  for (const {found,phase,row,target} of bindings) {
    const clip = clips.get(target);
    if (!clip) continue;
    if (row.sha256 !== clip.sha256) errors.push(found.id+'/'+phase+': exact MP4 hash changed');
    const actual = new Map(clip.witnesses.map(w=>[w.frame,w.sha256]));
    for (const {frame,sha256} of row.witnesses)
      if (actual.get(frame) !== sha256) errors.push(found.id+'/'+phase+': stale decoded frame '+frame);
    if (phase !== 'original') {
      const original = clips.get(bindings.find(b=>b.found===found && b.phase==='original')?.target);
      if (original) {
        const a = found.evidence.original.witnesses[1].frame/original.fps;
        const b = row.witnesses[1].frame/clip.fps;
        if (Math.abs(a-b) > 0.5/Math.max(original.fps,clip.fps) && !nonblank(row.retimeReason))
          errors.push(found.id+'/'+phase+': moved focal time needs an explicit retime reason');
        if (original.width===clip.width && original.height===clip.height &&
            !['sound','timing'].includes(found.category) &&
            found.evidence.original.witnesses.every((w,i)=>w.sha256===row.witnesses[i].sha256))
          errors.push(found.id+'/'+phase+': the three originally faulty decoded images are unchanged');
      }
    }
  }
  if (finalIdentity !== await fileIdentity(exact)) errors.push('final candidate changed during verification');
  return errors;
}
