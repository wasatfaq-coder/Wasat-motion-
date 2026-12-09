import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SCHEMA,validatePreproductionManifest,buildPreproductionPage} from './review-anatomy-preproduction.mjs';

const check=(kind,inspect,target,detail)=>({kind,inspect,target,detail});
const scene = {id:'gate',from:0,durationInFrames:120,actors:[
  {id:'operator',silhouette:'broad shoulders and bent stance',contact:true,contactWith:'pinned handle'},
  {id:'watcher',silhouette:'tall narrow torso and upright stance',contact:false},
],subjects:[{id:'gate',details:[{id:'pin',feature:'hinge pin joint'},{id:'stop',feature:'separate end stop'}]}],
zooms:[{id:'section',reveals:'hinge-to-stop interaction inside the sculpted case'}],frames:[
  {frame:0,checks:[check('key','Full opening composition <script>'),check('full-actor','Read the operator stance','operator'),
    check('full-actor','Read the watcher and contrast both silhouettes','watcher'),
    check('contact-before','Open palm approaching the handle','operator'),
    check('camera-before','Complete gate and surroundings','section')]},
  {frame:42,checks:[check('contact-loaded','Finger wrap, front/rear and no penetration','operator'),
    check('detail','Pin and actual locating bracket','gate','pin')]},
  {frame:65,checks:[check('contact-result','Hand leaves while gate stays shut','operator'),
    check('detail','Stop makes the new limit visible','gate','stop'),
    check('camera-after','The gate plate moves against the separate end stop','section')]},
]};
const manifest = {schema:SCHEMA,title:'Проверка <script>alert("bad")</script>',composition:'DraftGate',scenes:[scene]};
const comp = {id:'DraftGate',durationInFrames:120,width:1080,height:1920,fps:60};
const picks=validatePreproductionManifest(manifest,comp);
assert.deepEqual(picks.map(x=>x.frame),[0,42,65]);
const mutate = fn => {const draft=structuredClone(manifest);fn(draft.scenes[0]);return draft;};
assert.throws(()=>validatePreproductionManifest({...manifest,scenes:[]}),/at least one scene/);
assert.throws(()=>validatePreproductionManifest(manifest,{...comp,durationInFrames:119}),/beyond the composition/);
assert.throws(()=>validatePreproductionManifest(manifest,{...comp,height:1080}),/9:16/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.frames[2].frame=120)),/inside the scene/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.frames[2].frame=42)),/distinct absolute frames/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.frames[0].checks=s.frames[0].checks.filter(c=>c.kind!=='key'))),/key composition frame/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.frames[0].checks=s.frames[0].checks.filter(c=>c.target!=='watcher'))),/full silhouette/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.actors[1].silhouette=s.actors[0].silhouette)),/distinguishable/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>delete s.actors[0].contactWith)),/complete records/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.frames[1].checks.shift())),/ordered approach/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.frames[1].frame=80)),/ordered approach/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.frames[1].checks.pop())),/frame for gate\/pin/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.subjects[0].details[1].feature='  Hinge PIN, joint!  ')),/distinct construction\/working details/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.frames[2].checks.pop())),/before\/after frames/);
assert.throws(()=>validatePreproductionManifest(mutate(s=>s.frames[2].checks[2].inspect='Complete gate and surroundings')),/reveals/);

const report={composition:comp,frames:picks.map(row=>({...row,timeSeconds:row.frame/60,
  native:{file:'stills/one-native.png'},phone:{file:'stills/one-phone.png'}}))};
const html=buildPreproductionPage(manifest,report);
assert.ok(!html.includes('<script>') && html.includes('&lt;script&gt;'));
assert.match(html,/360×640/);
assert.match(html,/открывает/);
assert.match(html,/pinned handle/);
assert.match(html,/width="360" height="640"/);
const dir=mkdtempSync(join(tmpdir(),'wasat-anatomy-preproduction-'));
try {
  const valid=join(dir,'valid.json');
  writeFileSync(valid,JSON.stringify(manifest));
  const result=spawnSync(process.execPath,['scripts/review-anatomy-preproduction.mjs','--manifest',valid,'--validate'],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/3 selected stills/);
  const invalid=join(dir,'invalid.json');
  writeFileSync(invalid,JSON.stringify({...manifest,scenes:[]}));
  const failed=spawnSync(process.execPath,['scripts/review-anatomy-preproduction.mjs','--manifest',invalid,'--validate'],{encoding:'utf8'});
  assert.equal(failed.status,1);
  assert.match(failed.stderr,/at least one scene/);
} finally {rmSync(dir,{recursive:true,force:true});}
console.log('Anatomy preproduction: exact frame scope, contact/silhouette/detail/zoom coverage, safe HTML and validation CLI passed.');
