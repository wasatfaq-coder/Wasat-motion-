import {execFileSync} from 'node:child_process';
import {statSync} from 'node:fs';
import {resolve} from 'node:path';
import {digestFile} from './frame-determinism.mjs';

const fraction=x=>{
  if(typeof x!=='string')return NaN;
  const [a,b=1]=x.split('/').map(Number);
  return b>0?a/b:NaN;
};

export function inspectAnatomyAnimaticDraft(file){
  const before=statSync(file);
  if(!before.isFile())throw new Error('draft must be a regular file');
  const data=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json','-i',resolve(file)],{
    encoding:'utf8',timeout:8*60_000,maxBuffer:2**20,
  }));
  if(!String(data.format?.format_name??'').split(',').includes('mp4'))throw new Error('draft must be an MP4');
  const streams=Array.isArray(data.streams)?data.streams:[];
  const videos=streams.filter(s=>s.codec_type==='video'&&s.disposition?.attached_pic!==1);
  if(videos.length!==1)throw new Error('draft must contain one playable video stream');
  const v=videos[0],videoFrames=Number(v.nb_read_frames);
  const mean=fraction(v.avg_frame_rate),fps=Number.isFinite(mean)&&mean>0?mean:fraction(v.r_frame_rate);
  if(!Number.isSafeInteger(videoFrames)||videoFrames<=0||!Number.isFinite(fps)||fps<=0)
    throw new Error('ffprobe could not verify the draft frame count or frame rate');
  const sha256=digestFile(file),after=statSync(file);
  if(before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ctimeMs!==after.ctimeMs)
    throw new Error('draft changed while it was inspected; wait for its export to finish');
  return {sha256,videoFrames,fps,hasAudio:streams.some(s=>s.codec_type==='audio')};
}
