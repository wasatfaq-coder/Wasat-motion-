#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {createReadStream, existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {argOf, requireTopic} from './lib/topic.mjs';
import {checkReferenceFidelity, checkReferenceFidelityReview} from './lib/reference-fidelity.mjs';

import {checkAnatomyStyle,checkAnatomyStyleReview} from './lib/anatomy-style.mjs';
import {checkEventDirection} from './lib/event-direction.mjs';
import {checkCausalPayoff,checkCausalPayoffReview} from './lib/causal-payoff.mjs';
import {checkDemonstrations,checkDemonstrationReview} from './lib/anatomy-demonstrations.mjs';
import {checkAnatomyTrackSync,checkAnatomyTrackSyncReview} from './lib/anatomy-track-sync.mjs';
import {checkPresentation} from './lib/anatomy-presentation.mjs';
import {checkAnatomyReferencePlan,checkAnatomyReferenceReview} from './lib/anatomy-reference-gate.mjs';
import {checkStorySeriesPlan,checkStorySeriesReview} from './lib/anatomy-story-series.mjs';
import {checkDirectorCardPlan,checkDirectorCardReview} from './lib/anatomy-director-card.mjs';
import {checkFacelessPlan,checkFacelessReview} from './lib/anatomy-faceless-qa.mjs';
import {checkPoseContactPlan,checkPoseContactReview} from './lib/anatomy-pose-contact-qa.mjs';
import {checkAnatomyAnimatic} from './lib/anatomy-animatic.mjs';
import {anatomyReleaseProofProblems} from './lib/anatomy-release-proof.mjs';
import {checkNaturalMotion} from './lib/anatomy-natural-motion.mjs';
import {checkPhysicalMotion} from './lib/anatomy-physical-motion.mjs';
import {checkMetaphorMotion} from './lib/anatomy-metaphor-motion.mjs';
import {checkConstructionDetailReview} from './lib/anatomy-construction-detail.mjs';

export function renderHash(file) {
  return new Promise((resolve,reject) => {
    const sha = createHash('sha256');
    const stream=createReadStream(file);
    stream.on('data',(b)=>sha.update(b));
    stream.on('error',reject);
    stream.on('end',()=>resolve(sha.digest('hex')));
  });
}

if (process.argv[1] && resolve(process.argv[1])===import.meta.filename) {
  const {slug,content,timeline} = requireTopic();
  const file=argOf(process.argv,'file',`out/${slug}/final.mp4`);
  const register=JSON.parse(readFileSync(`${content}/visual-register.json`,'utf8'));
  const reviewName=`${content}/reviews/reference-fidelity.json`;
  const review=existsSync(reviewName)?JSON.parse(readFileSync(reviewName,'utf8')):null;
  const sha=await renderHash(file);
  const errors=[];
  const add=(_,message)=>errors.push(message);
  const exactReferences=register.referenceFidelity?.required===true&&
    Array.isArray(register.referenceFidelity.objects)&&register.referenceFidelity.objects.length>0;
  const anatomyStyleRequired=register.anatomyStyle?.required===true;
  let tl;
  const strict = !process.argv.includes('--diagnostic') || process.argv.includes('--require-anatomy');
  if (strict||exactReferences||anatomyStyleRequired) {
    try { tl=JSON.parse(readFileSync(timeline,'utf8')); }
    catch (error) { add('error',`visual release: cannot read timed scene timeline: ${error.message}`); }
  }
  if (strict) for (const problem of anatomyReleaseProofProblems(register,tl)) add('error',problem);
  if (strict&&Array.isArray(tl?.scenes)&&tl.scenes.length) {
    const detailName=`${content}/reviews/construction-detail.json`;
    const detail=existsSync(detailName)?JSON.parse(readFileSync(detailName,'utf8')):null;
    checkConstructionDetailReview(register,tl,detail,sha,add);
  }
  checkReferenceFidelity(register,add);
  checkReferenceFidelityReview(register,review,sha,add,tl);
  if (anatomyStyleRequired&&!Array.isArray(tl?.scenes)) add('error','anatomy style: requires a timed scene timeline');
  if (anatomyStyleRequired&&Array.isArray(tl?.scenes)) {
    const styleReviewName=`${content}/reviews/anatomy-style.json`;
    const styleReview=existsSync(styleReviewName)?JSON.parse(readFileSync(styleReviewName,'utf8')):null;
    checkAnatomyStyle(register,tl.scenes.map(s=>s?.id),add);
    checkEventDirection(register,tl,add);
    checkCausalPayoff(register,tl,add,{strict});
    checkDemonstrations(register,tl,add);
    checkAnatomyTrackSync(register,tl,add);
    checkPresentation(register,tl,add);
    checkAnatomyReferencePlan(register,tl,add);
    checkStorySeriesPlan(register,tl,add);
    checkDirectorCardPlan(register,tl,add);
    checkFacelessPlan(register,tl,add);
    checkPoseContactPlan(register,tl,add);
    checkAnatomyStyleReview(register,tl,styleReview,sha,add);
    checkCausalPayoffReview(register,tl,styleReview,add,{strict});
    checkDemonstrationReview(register,tl,styleReview,add);
    checkAnatomyTrackSyncReview(register,tl,styleReview,add);
    checkAnatomyReferenceReview(register,tl,styleReview,add,{strict});
    checkStorySeriesReview(register,tl,styleReview,add);
    checkDirectorCardReview(register,tl,styleReview,add);
    checkFacelessReview(register,tl,styleReview,add);
    checkPoseContactReview(register,tl,styleReview,add);
    if(strict){
      checkNaturalMotion(register,tl,styleReview,add);
      checkPhysicalMotion(register,tl,styleReview,add);
      checkMetaphorMotion(register,tl,styleReview,add);
    }
    if(register.eventDirection?.animatic?.required===true){
      const draft=argOf(process.argv,'animatic',`out/${slug}/animatic.mp4`);
      const draftReportName=`${content}/reviews/anatomy-animatic.json`;
      const draftReport=existsSync(draftReportName)?JSON.parse(readFileSync(draftReportName,'utf8')):null;
      if(!existsSync(draft))add('error','anatomy animatic: exact draft MP4 is required; pass --animatic');
      checkAnatomyAnimatic(register,tl,draftReport,add,{draftSha256:existsSync(draft)?await renderHash(draft):undefined,finalSha256:sha});
    }
  }
  if(errors.length){errors.forEach((s)=>console.error(s));process.exitCode=1;}
  else console.log(`${strict?'mandatory Anatomy visual checks passed':'selected visual checks passed (diagnostic only)'} for SHA-256 ${sha}`);
}
