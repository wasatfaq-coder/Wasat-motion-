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
  const audioStreams=streams.filter(s=>s.codec_type==='audio').length;
  return {sha256,videoFrames,fps,hasAudio:audioStreams>0,width:v.width,height:v.height,
    audioStreams,streamCount:streams.length,nominalFps:fraction(v.r_frame_rate)};
}

/** For the ordered route, verify the media used for the phone review, not the review form's claims. */
export function orderedAnimaticMediaProblems(register,timeline,draft){
  if(register?.productionFlowVersion!==1)return [];
  const issues=[];
  if(draft?.width!==360||draft?.height!==640)issues.push('phone animatic must be an actual 360×640 vertical MP4');
  if(draft?.nominalFps!==timeline?.fps)issues.push('phone animatic nominal frame rate must match the timeline');
  const audioCount=timeline?.hasAudio===true?1:timeline?.hasAudio===false?0:null;
  if(audioCount===null||draft?.audioStreams!==audioCount||draft?.streamCount!==1+audioCount)
    issues.push('phone animatic must have one picture and exactly the audio tracks planned (one mix or none)');
  return issues;
}

export function animaticReceiptMatchesMedia(register,record,actual){
  const fields=['videoFrames','fps','hasAudio'];
  if(register?.productionFlowVersion===1)fields.push('width','height','nominalFps','audioStreams','streamCount');
  return fields.every(key=>record?.[key]===actual[key]);
}
