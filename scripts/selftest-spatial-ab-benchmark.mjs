import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {compareBenchmarkPair,runBenchmark} from './benchmark-scene-render-cache.mjs';
import {criteria,makeRequest,verifyReview,prepare,verify} from './review-spatial-ab.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
const source='1'.repeat(40);
const refs=['AnatomyUniversal-2.png','AnatomyUniversal-14.png','AnatomyUniversal-17.png'];
const clips=['A','B'].map(a=>({alias:a,file:a+'.mp4',sha256:hash(a)}));
const request=makeRequest({source,authors:['Artist'],clipRows:clips,references:refs.map(file=>({file,sha256:hash(file)}))});
const mapping={A:'svg',B:'three'};
function response(req=request){
  return {version:1,requestSha256:hash(JSON.stringify(req)),watchedFullMuteClips:true,blindOrder:true,
    executionId:'SYNTHETIC-TEST-ONLY',reviewer:{id:'test-reviewer',kind:'human',host:'synthetic-fixture'},
    clips:req.clips.map(c=>({alias:c.alias,sha256:c.sha256,coldExplanation:'Synthetic test fixture; this is not a real visual assessment.',
      criteria:Object.keys(criteria).map(id=>({id,verdict:'pass',startFrame:0,endFrame:839,observation:'Synthetic test entry used only for validator coverage.'})),
      phases:req.phases.map(p=>({id:p.id,verdict:'pass',startFrame:p.from,endFrame:p.to,observation:'Synthetic test entry used only for validator coverage.'}))})),
    preference:'B',comparison:'Synthetic comparison string for contract exercise only.',benefitCriterion:'spatial-comprehension',
    comparativeEvidence:{A:{startFrame:400,endFrame:420},B:{startFrame:400,endFrame:420}}};
}
test('benchmark rejects changed pixels, fake warm reuse, missing frames and invalid timing',()=>{
  const cold={elapsedMs:100,stats:{reused:0,rendered:2},frameCount:120,decodedSha256:hash('pixels'),fileSha256:hash('cold')};
  const warm={...cold,elapsedMs:50,stats:{reused:2,rendered:0},fileSha256:hash('warm')};
  assert.deepEqual(compareBenchmarkPair(cold,warm,2),{identicalDecodedFrames:true,identicalContainerBytes:false,coldToWarmRatio:2});
  assert.throws(()=>compareBenchmarkPair(cold,{...warm,decodedSha256:hash('wrong')},2),/pixels differ/);
  assert.throws(()=>compareBenchmarkPair(cold,{...warm,stats:{reused:1,rendered:1}},2),/reuse every scene/);
  assert.throws(()=>compareBenchmarkPair(cold,{...warm,frameCount:119},2),/length differs/);
  assert.throws(()=>compareBenchmarkPair(cold,{...warm,elapsedMs:0},2),/duration/);
  assert.throws(()=>runBenchmark({topic:'claude-how'}),/browser/);
});
test('real FFmpeg fixture measures cache paths and exact complete decoded output',()=>{
  const result=runBenchmark({fixture:true});
  assert.equal(result.mode,'ffmpeg-fixture-only');
  assert.equal(result.frameCount,120);
  assert.equal(result.pairs.length,1);
  assert.equal(result.pairs[0].identicalDecodedFrames,true);
  assert.ok(Number.isFinite(result.medianColdToWarmRatio));
  assert.equal(result.releaseApproval,false);
  // No minimum speedup assertion: load and shared-host scheduling vary.
});
test('blind comparison validates exact clips, independent full-view and phase/criteria coverage, never approves release',()=>{
  const r=response();
  const result=verifyReview(request,r,mapping);
  assert.equal(result.disposition,'three-candidate-for-separate-artistic-admission');
  assert.equal(result.artisticApproval,false);assert.equal(result.releaseApproval,false);
  assert.equal(verifyReview(request,{...r,preference:'tie'},mapping).disposition,'retain-svg');
  const bad=structuredClone(r);bad.clips[1].criteria[3].verdict='fail';
  assert.equal(verifyReview(request,bad,mapping).disposition,'retain-svg');
  const unclear=structuredClone(r);unclear.clips[0].phases[0].verdict='uncertain';unclear.clips[1].phases[0].verdict='uncertain';
  assert.equal(verifyReview(request,unclear,mapping).disposition,'inconclusive-no-admission');
  assert.throws(()=>verifyReview(request,{...r,reviewer:{...r.reviewer,id:'ARTIST'}},mapping),/own work/);
  assert.throws(()=>verifyReview(request,{...r,watchedFullMuteClips:false},mapping),/full muted/);
  const stale=structuredClone(r);stale.clips[1].sha256=clips[0].sha256;
  assert.throws(()=>verifyReview(request,stale,mapping),/clip hash/);
  const partial=structuredClone(r);partial.clips[0].phases.pop();
  assert.throws(()=>verifyReview(request,partial,mapping),/incomplete phases/);
  const wrongPhase=structuredClone(r);wrongPhase.clips[0].phases[1].startFrame=0;
  assert.throws(()=>verifyReview(request,wrongPhase,mapping),/frame-based/);
  const unrelated=structuredClone(r);unrelated.benefitCriterion='anatomy-style';
  assert.throws(()=>verifyReview(request,unrelated,mapping),/causal\/spatial/);
});
test('packet builder checks actual video stream, source, hashes, packet tampering and missing evidence',()=>{
  // Artificial clips and technical metadata restricted to temporary test directory.
  // Never publish them as live-render evidence.
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-spatial-packet-test-'));
  try{
    const artifact=path.join(temp,'artifact');fs.mkdirSync(artifact);
    const reports=['SpatialRevealSvgMute.mp4','SpatialRevealMute.mp4'].map((file,i)=>{
      const dest=path.join(artifact,file);
      execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',`color=c=${i?'blue':'red'}:size=360x640:rate=60`,
        '-frames:v','840','-c:v','libx264','-preset','ultrafast','-an',dest],{stdio:'pipe'});
      return {file,sha256:hash(fs.readFileSync(dest)),frame:840,beats:8};
    });
    const proof=path.join(artifact,'proof.json');
    fs.writeFileSync(proof,JSON.stringify({spatialReports:reports,source,artisticApproval:false}));
    const packet=path.join(temp,'packet');
    assert.throws(()=>prepare({artifact,out:packet,source:'2'.repeat(40),authors:['Artist']}),/source/);
    const expected=prepare({artifact,out:packet,source,authors:['Artist']});
    const req=JSON.parse(fs.readFileSync(path.join(packet,'reviewer-bundle','request.json')));
    assert.equal(hash(JSON.stringify(req)),expected);
    assert.ok(!JSON.stringify(req).includes('SpatialRevealMute'));
    const res=path.join(temp,'response.json');fs.writeFileSync(res,JSON.stringify(response(req)));
    assert.equal(verify({artifact,packet,response:res,source}).releaseApproval,false);
    fs.appendFileSync(path.join(packet,'reviewer-bundle','A.mp4'),'corrupt');
    assert.throws(()=>verify({artifact,packet,response:res,source}),/media changed/);
    fs.unlinkSync(proof);
    assert.throws(()=>prepare({artifact,out:path.join(temp,'new'),source,authors:['Artist']}),/ENOENT/);
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
