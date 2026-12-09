import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

/** Integrity fingerprint, not signature of the author or proof that the
 * renderer read these input files. Key order is canonical; arrays keep order. */
const ordered=x=>Array.isArray(x)?x.map(ordered):x&&typeof x==='object'?
  Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
export const stagingObjectSha=x=>createHash('sha256').update(JSON.stringify(ordered(x))).digest('hex');
export const stagingBytesSha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const stagingFileSha=file=>stagingBytesSha(readFileSync(file));

export function exportStagingPlan({score,composition,sourceSha256,videoSha256=null,art=[]}){
 const plan={version:2,composition,sourceSha256,videoSha256,art,fps:score.fps,totalFrames:score.totalFrames,beats:score.reviewFrames};
 return {...plan,planSha256:stagingObjectSha(plan)};
}

export function mergeStagingScores(scores){
 let totalFrames=0;
 const fps=scores[0]?.fps,reviewFrames=[];
 if(!fps||scores.some(s=>s.fps!==fps))throw new Error('staging scores must use the same fps');
 for(const score of scores){
  for(const beat of score.reviewFrames)reviewFrames.push({
   ...beat,frames:beat.frames.map(f=>f+totalFrames),actionFrames:beat.actionFrames.map(f=>f+totalFrames),holdFrame:beat.holdFrame+totalFrames,
  });
  totalFrames+=score.totalFrames;
 }
 return {fps,totalFrames,reviewFrames};
}
