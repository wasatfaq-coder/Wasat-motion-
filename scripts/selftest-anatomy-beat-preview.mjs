import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {anatomyBeatFrames} from './review-anatomy-beats.mjs';

const tl={fps:60,totalFrames:16,scenes:[{id:'one',from:0,durationInFrames:8},{id:'two',from:8,durationInFrames:8}]};
const register={eventDirection:{scenes:{
  one:{events:[{id:'first',frame:1,resultFrame:3,change:{before:{frame:0},after:{frame:3},visibleThrough:5}}]},
  two:{events:[{id:'second',frame:2,resultFrame:5},{id:'edge',frame:0,resultFrame:7}],
    referenceBeats:[{id:'second-beat',event:'second',kind:'change',from:1,through:6}]},
}}};
const plan=anatomyBeatFrames(register,tl);
assert.deepEqual(plan.selected,[0,1,3,5,8,9,10,13,14,15]);
assert.deepEqual(plan.events[1].roles.map(r=>[r.role,r.localFrame,r.frame]),[['before',1,9],['action',2,10],['result',5,13],['after',6,14]]);
assert.deepEqual(plan.events[2].coincidentRoles,[['before','action'],['result','after']]);
const copy=structuredClone(register);
copy.eventDirection.scenes.one.events[0].resultFrame=8;
assert.throws(()=>anatomyBeatFrames(copy,tl),/ordered scene-local action\/result/);
const dir=mkdtempSync(join(tmpdir(),'wasat-anatomy-beats-'));
try{
  const args=['-v','error','-f','lavfi','-i',
    "nullsrc=s=36x64:r=60,format=gbrp,geq=r='16*N':g='128':b='255-12*N'",
    '-frames:v','16','-c:v','libx264rgb','-crf','0','-preset','ultrafast','-threads','1'];
  const video=join(dir,'native.mp4'),out=join(dir,'preview'),registerFile=join(dir,'visual-register.json'),timelineFile=join(dir,'timeline.json');
  execFileSync('ffmpeg',[...args,video],{stdio:['ignore','ignore','pipe']});
  writeFileSync(registerFile,JSON.stringify(register));writeFileSync(timelineFile,JSON.stringify(tl));
  const run=(target)=>spawnSync(process.execPath,['scripts/review-anatomy-beats.mjs','--video',video,
    '--out',target,'--register',registerFile,'--timeline',timelineFile],{encoding:'utf8'});
  const valid=run(out);
  assert.equal(valid.status,0,valid.stderr);
  const reportPath=join(out,'beat-frames.json'),original=readFileSync(reportPath),json=JSON.parse(original);
  assert.deepEqual(json.preview,{width:360,height:640});
  assert.equal(json.manualReviewStillRequired,true);
  assert.equal(json.source.decodedFrames,16);
  assert.equal(json.source.sha256,createHash('sha256').update(readFileSync(video)).digest('hex'));
  assert.deepEqual(json.frames.map(f=>f.frame),plan.selected);
  for(const entry of json.frames){
    const sample=join(out,entry.file);
    const png=readFileSync(sample);
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[360,640]);
    const pix=execFileSync('ffmpeg',['-v','error','-i',sample,'-vf','crop=1:1:120:200','-pix_fmt','rgb24',
      '-frames:v','1','-f','rawvideo','-'],{stdio:['ignore','pipe','pipe']});
    assert.deepEqual([...pix],[16*entry.frame,128,255-12*entry.frame],`wrong decoded input frame ${entry.frame}`);
  }
  assert.notEqual(run(out).status,0,'must not overwrite existing output directory');
  assert.deepEqual(readFileSync(reportPath),original);
  const longer={...tl,totalFrames:17,scenes:[tl.scenes[0],{...tl.scenes[1],durationInFrames:9}]};
  writeFileSync(timelineFile,JSON.stringify(longer));
  const rejected=join(dir,'not-materialized');
  const mismatch=run(rejected);
  assert.equal(mismatch.status,1);
  assert.match(mismatch.stderr,/decoded video has 16 frames; timeline requires 17/);
  assert.equal(existsSync(rejected),false);
}finally{rmSync(dir,{recursive:true,force:true});}
console.log('Beat preview: real 60 fps MP4, exact decoded pixel indices, scene bounds, 360×640 PNG, input SHA and safe output tested.');
