import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkAnatomyStyle,checkAnatomyStyleReview,physicalBrandText} from './lib/anatomy-style.mjs';

const register={
  anatomyStyle:{required:true},objectBuild:{required:true},mechanismCraft:{required:true},codeOnlyVisuals:{required:true},referenceFidelity:{required:true,objects:[]},
  scenes:{
    'scene-01':{mode:'schematic',realObjects:[],objects:[{id:'display'}],visualLayers:[
      {id:'display',kind:'object'},{id:'raster',kind:'pixels',flatReason:'2D array, not the physical screen or chassis'}
    ]},
    'scene-02':{mode:'schematic',realObjects:[],objects:[],visualLayers:[
      {id:'speed',kind:'graph',flatReason:'time series'}
    ]},
    'scene-03':{mode:'mechanism',realObjects:[],mechanism:'bench',characters:['learner'],objects:[],visualLayers:[
      {id:'bench',kind:'mechanism'},{id:'learner',kind:'character'}
    ]}
  },
  mechanisms:{bench:{craft:{model:'Bench.parts.ts'}}}
};
const ids=Object.keys(register.scenes);
const issues=(r)=>{
  const out=[];checkAnatomyStyle(r,ids,(_,m)=>out.push(m));return out;
};
const alter=(fn)=>{const copy=structuredClone(register);fn(copy);return issues(copy).join('\n');};
assert.deepEqual(issues(register),[]);
assert.match(alter(x=>delete x.scenes['scene-02']),/scene-02 needs an inventory/);
assert.match(alter(x=>x.scenes['scene-01'].visualLayers.shift()),/display is missing/);
assert.match(alter(x=>x.scenes['scene-01'].visualLayers[0].kind='diagram'),/object and cannot be marked flat/);
assert.match(alter(x=>x.scenes['scene-03'].visualLayers[1].kind='ui'),/character and cannot be marked flat/);
assert.match(alter(x=>x.scenes['scene-03'].visualLayers[0].kind='graph'),/mechanism and cannot be marked flat/);
assert.match(alter(x=>delete x.mechanisms.bench.craft),/linked mechanism assembly/);
assert.match(alter(x=>x.objectBuild.required=false),/requires objectBuild/);
assert.match(alter(x=>delete x.scenes['scene-01'].visualLayers[1].flatReason),/intrinsically flat/);
assert.match(alter(x=>x.scenes['scene-01'].visualLayers[1].kind='flat'),/specific flat kind/);
assert.match(alter(x=>x.scenes['scene-02'].visualLayers[0].kind='object'),/registered object/);
assert.deepEqual(issues({}),[],'unmigrated archives remain intact');

const reference={maker:'Labgear',model:'D-14 Plus'};
assert.deepEqual(physicalBrandText('<text>PCIe</text><text>Labgearless</text>',reference),[]);
assert.deepEqual(physicalBrandText('<text fill="black">labgear</text><text><tspan>D-14</tspan> Plus</text>',reference),['Labgear','D-14 Plus']);

const timeline={scenes:ids.map((id,i)=>({id,from:i*60,durationInFrames:60}))};
const bytes='Fixture only; no real visual approval';
const sha=createHash('sha256').update(bytes).digest('hex');
const report={status:'pass',sha256:sha,reviewer:{kind:'model',name:'test-only reviewer',independent:true},scenes:timeline.scenes.map(({id,from})=>({
  id,volume:true,flatExceptions:true,construction:true,branding:true,colorHierarchy:true,phone:true,observation:'test fixture, no real footage',
  frames:[0,28,58].map(n=>({frame:from+n,evidence:'fixture frame '+(from+n)}))
}))};
function reviewIssues(change){
  const copy=structuredClone(report), out=[];
  change(copy);
  checkAnatomyStyleReview(register,timeline,copy,sha,(_,m)=>out.push(m));
  return out.join('\n');
}
assert.equal(reviewIssues(()=>{}),'');
assert.match(reviewIssues(x=>x.sha256='b'.repeat(64)),/exact MP4/);
assert.match(reviewIssues(x=>x.scenes.shift()),/scene-01 was not reviewed/);
assert.match(reviewIssues(x=>x.scenes[0].frames.pop()),/beginning, middle and end/);
assert.match(reviewIssues(x=>x.scenes[0].frames[2].frame=100),/inside its timeline range/);
assert.match(reviewIssues(x=>x.scenes[0].branding=false),/verification of branding/);
assert.match(reviewIssues(x=>x.scenes[0].colorHierarchy=false),/verification of colorHierarchy/);
assert.match(reviewIssues(x=>x.reviewer.independent=false),/separate named reviewer/);
const vreg={...register,eventDirection:{required:true,verticalStaging:true}};
const vissues=[];
checkAnatomyStyleReview(vreg,timeline,report,sha,(_,m)=>vissues.push(m));
assert.ok(vissues.some(m=>m.includes('verification of verticalReadThrough')));
const verified=structuredClone(report);
for(const view of verified.scenes){view.eventReadThrough=true;view.verticalReadThrough=true;}
const accepted=[];
checkAnatomyStyleReview(vreg,timeline,verified,sha,(_,m)=>accepted.push(m));
assert.deepEqual(accepted,[]);


const tmp=mkdtempSync(join(tmpdir(),'wasat-anatomy-style-'));
try{
  const reviewDir=join(tmp,'reviews');
  const movie=join(tmp,'fixture-output.mp4'), timelineFile=join(tmp,'timeline.json');
  mkdirSync(reviewDir);
  writeFileSync(join(tmp,'visual-register.json'),JSON.stringify(register));
  writeFileSync(timelineFile,JSON.stringify(timeline));
  writeFileSync(movie,bytes);
  const cli=()=>spawnSync(process.execPath,['scripts/check-reference-release.mjs','--diagnostic','--topic','test-style',
    '--content',tmp,'--timeline',timelineFile,'--file',movie],{encoding:'utf8'});
  const red=cli();
  assert.equal(red.status,1);
  assert.match(red.stderr,/anatomy style review/);
  writeFileSync(join(reviewDir,'anatomy-style.json'),JSON.stringify(report));
  const green=cli();
  assert.equal(green.status,0,green.stderr);
}finally{rmSync(tmp,{recursive:true,force:true});}
console.log('Anatomy style: flat exemptions, physical-layer linkage and exact-export review tested');
