import {execFileSync} from 'node:child_process';
import {imageRaster,lossyDifference,movieRasters,TOLERANCE} from './frame-determinism.mjs';

/**
 * Match exact zero-based decoded indices against the already approved stills.
 * A full preview uses the canonical timeline/frame rate, even at smaller resolution.
 * Uses the existing compression-tolerant phone raster metrics (global mean, outlier
 * fraction, worst local tile), not file hashes or a second provenance attestation.
 */
export function compareAppearancePreview({file,totalFrames,fps,witnesses}){
 let probe;
 try {
  probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames',
   '-show_entries','stream=width,height,r_frame_rate,avg_frame_rate,nb_read_frames:format=format_name','-of','json',file],
   {encoding:'utf8',timeout:120_000,maxBuffer:16384}));
 } catch {
  throw new Error('preview must be a readable vertical MP4');
 }
 const video=probe.streams?.[0];
 if(!probe.format?.format_name?.split(',').includes('mp4')||!(video?.width>0&&video?.height>video?.width))
  throw new Error('preview must be a readable vertical MP4');
 const rateMatches=rate=>{
  const [num,den]=String(rate).split('/').map(Number);
  return den>0&&num===den*fps;
 };
 if(Number(video.nb_read_frames)!==totalFrames||!rateMatches(video.r_frame_rate)||!rateMatches(video.avg_frame_rate))
  throw new Error(`preview must cover the full ${fps} fps timeline (${totalFrames} decoded frames); a partial pilot is not a full appearance preview`);
 const failures=[];
 // Bound the stdout allocation independently of total witness count.
 for(let start=0;start<witnesses.length;start+=96){
  const batch=witnesses.slice(start,start+96);
  const decoded=movieRasters(file,batch);
  for(const [i,w] of batch.entries()){
   const d=lossyDifference(imageRaster(w.file,true),decoded[i]);
   if(d.mean>TOLERANCE.mean||d.outlierFraction>TOLERANCE.outlierFraction||d.maxTileMean>TOLERANCE.tileMean)
    failures.push(`${w.scene} @ ${w.frame} (mean ${d.mean.toFixed(2)}/${TOLERANCE.mean}, outliers ${d.outlierFraction.toFixed(4)}/${TOLERANCE.outlierFraction}, tile ${d.maxTileMean.toFixed(2)}/${TOLERANCE.tileMean})`);
  }
 }
 if(failures.length)throw new Error('exact preview disagrees with approved stills: '+failures.slice(0,8).join('; ')+
  (failures.length>8?`; plus ${failures.length-8} more`:''));
}
