import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {anatomyReleaseProofProblems as problems,anatomyReleaseSpeechProblems as speech,promoteReviewedExport} from './lib/anatomy-release-proof.mjs';
import {renderHash} from './check-reference-release.mjs';
import {checkNaturalMotion} from './lib/anatomy-natural-motion.mjs';

const required={required:true}, enabled={enabled:true}, record={one:{authored:true}};
const register={
  releasePolicyVersion:1,scopePolicyVersion:1,
  codeOnlyVisuals:required,screenCopy:{noMetaLabels:true},referenceFidelity:required,
  mechanismCraft:required,objectBuild:required,anatomyStyle:required,constructionDetail:required,facelessQA:required,
  poseContactQA:required,progression:required,scenes:record,
  eventDirection:{required:true,verticalStaging:true,directorCard:{required:true,finishRequired:true},
    demonstrations:enabled,trackSync:{enabled:true,mode:'voiced'},presentation:enabled,
    referenceGate:{enabled:true,mode:'voiced'},storySeries:enabled,animatic:required,
    questionChain:required,scenes:record},
};
const timeline={fps:60,totalFrames:60,scenes:[{id:'one',from:0,durationInFrames:60}],audioMode:'voiced',hasAudio:true};
assert.deepEqual(problems(register,timeline),[],'a voiced plan with mandatory gates passes preflight only');
const disabled=(patch)=>({...register,eventDirection:{...register.eventDirection,...patch}});
assert.match(problems({...register,anatomyStyle:{required:false}},timeline).join(),/anatomyStyle.required/);
assert.match(problems({...register,constructionDetail:{required:false}},timeline).join(),/constructionDetail.required/);
assert.match(problems(disabled({referenceGate:{enabled:false,mode:'voiced'}}),timeline).join(),/referenceGate.enabled/);
assert.match(problems(disabled({directorCard:{required:true,finishRequired:false}}),timeline).join(),/directorCard.finishRequired/);
assert.match(problems(disabled({scenes:{}}),timeline).join(),/one: fill the scene/);
assert.match(problems(register,{...timeline,hasAudio:false}).join(),/voiced timelines need an audio track/);
assert.match(problems(register,{...timeline,audioMode:'silent'}).join(),/mode must agree/);
assert.match(problems(register,{...timeline,scenes:[],totalFrames:0}).join(),/nonempty/);
const silent=disabled({trackSync:{enabled:true,mode:'silent'},referenceGate:{enabled:true,mode:'silent'}});
for(const hasAudio of [false,true]) assert.deepEqual(problems(silent,{...timeline,audioMode:'silent',hasAudio}),[],'sound effects do not imply narration');
const script={audioMode:'voiced',scenes:[{id:'one',fragments:[{tts:'[curious] Шкала показывает 21. Рычаг поднимается.'}]}]};
const speechPlan=(...clauses)=>disabled({scenes:{one:{referenceBeats:clauses.map(clause=>({clause}))}}});
const compare=(...clauses)=>speech(speechPlan(...clauses),timeline,script,{'21':'двадцать один'});
assert.deepEqual(compare('Шкала показывает двадцать один.','Рычаг поднимается.'),[]);
assert.match(compare('Шкала показывает 21.').join(),/whole spoken script/);
assert.match(compare('Рычаг поднимается.','Шкала показывает 21.').join(),/missing, moved or invented/);
assert.match(compare('Шкала показывает 22.','Рычаг поднимается.').join(),/whole spoken script/);
assert.deepEqual(speech(silent,{...timeline,audioMode:'silent'},{audioMode:'silent',scenes:[{id:'one',fragments:[{display:'Без нарратора'}]}]}),[]);

const actor={id:'worker',mode:'contact',action:{event:'lift',before:9,contact:14,result:28},
  naturalMotion:{pattern:'load',prepare:6,effort:16,settle:36,supportCue:'Вес переносится на ближнюю стопу',followCue:'Кисть доворачивается после движения плеча'}};
const motionPlan={scenes:{one:{facelessActors:[actor]}},eventDirection:{scenes:{one:{events:[{id:'lift',frame:10}]}}}};
const motionTime={scenes:[{id:'one',from:60,durationInFrames:60}]};
const motionReview={scenes:[{id:'one',facelessActors:[{id:'worker',naturalMotion:{realTime:true,from:60,through:110,
  supportObserved:'Пятка левой ноги удерживает вес',followObserved:'Кисть доворачивается после раскрытия локтя',
  jerks:false,footSlide:false,rigidSwing:false,
  surfaceContinuity:{phone:{width:360,height:640},shoulderSeparation:false,depthLayerPop:false,brokenGarment:false,falseJointBend:false,
   lostPropContact:false,gripObserved:'Пальцы не отходят от рычага',samples:[['prepare',66],['effort',76],['settle',96]].map(([phase,frame])=>({
    phase,frame,shoulderSleeve:'Плечо и рукав соединены',elbowWrist:'Манжета остаётся вокруг кисти',
    hipKneeFoot:'Стопа упирается в пол',
   }))},prepare:{frame:66,observed:'Вначале колено слегка подаётся вперёд'},
  effort:{frame:76,observed:'Предмет поднимается после реального контакта'},
  settle:{frame:96,observed:'Корпус останавливается после переноса веса'}}}]}]};
const motion=(edit=()=>{})=>{
  const p=structuredClone(motionPlan),r=structuredClone(motionReview),errors=[];
  edit(p,r,r.scenes[0].facelessActors[0].naturalMotion);
  checkNaturalMotion(p,motionTime,r,(_,m)=>errors.push(m));
  return errors.join('\n');
};
assert.equal(motion(),'');
assert.match(motion((_,__,r)=>{delete r.surfaceContinuity;}),/inspect shoulder-to-sleeve/);
assert.match(motion((_,__,r)=>{r.surfaceContinuity.shoulderSeparation=true;}),/inspect shoulder-to-sleeve/);
assert.match(motion((_,__,r)=>{r.surfaceContinuity.samples[1].frame=75;}),/at each pose/);
assert.match(motion(p=>{p.scenes.one.facelessActors[0].naturalMotion.pattern='walk';}),/forward and backward arm swing/);
assert.equal(motion((p,_,r)=>{
  p.scenes.one.facelessActors[0].naturalMotion.pattern='walk';
  r.surfaceContinuity.armSwing=Object.fromEntries(['L','R'].map(side=>[side,{
    forward:{frames:[68,69,70],visibility:'visible',observed:'Передний рукав отходит от куртки'},
    back:{frames:[83,84,85],visibility:'visible',observed:'Задний локоть остаётся связан с плечом'},
  }]));
}),'');
const waist=(writeProof)=>motion((p,_,r)=>{
  Object.assign(p.scenes.one.facelessActors[0].naturalMotion,{framing:'waist-up',framingReason:'Крупно видны рука и поднос'});
  for(const q of r.surfaceContinuity.samples){delete q.hipKneeFoot;q.torsoSupport='Корпус не проваливается за прилавком';}
  if(writeProof)Object.assign(r.surfaceContinuity,{offscreenSupport:'Ступни остаются на опоре в риге',supportCheckedOnRig:true,intentionalLowerCrop:true});
});
assert.match(waist(false),/verify hidden support/);
assert.equal(waist(true),'');

assert.match(motion((p)=>{p.scenes.one.facelessActors[0].naturalMotion.effort=12;}),/plan preparation/);
assert.match(motion((_,__,r)=>{r.footSlide=true;}),/fix sliding/);
assert.match(motion((_,__,r)=>{r.through=90;}),/play the whole action/);
assert.match(motion((_,__,r)=>{r.prepare.frame=6;}),/timecode actual support/);
assert.match(motion((p)=>{p.scenes.one.facelessActors[0].mode='still';}),/intentional still/);

const tmp=mkdtempSync(join(tmpdir(),'wasat-anatomy-strict-'));
try {
  const content=join(tmp,'content');
  const out=join(tmp,'out');
  const tl=join(tmp,'timeline.json');
  const file=join(tmp,'candidate.mp4');
  mkdirSync(content);
  writeFileSync(join(content,'visual-register.json'),JSON.stringify({anatomyStyle:{required:false}}));
  writeFileSync(tl,JSON.stringify(timeline));
  // Fail for missing editorial evidence before inspecting any media.
  writeFileSync(file,'placeholder candidate for fail-before-media test');
  const args=['--topic','release-test','--content',content,'--timeline',tl,'--file',file];
  const checker=resolve('scripts/check-reference-release.mjs');
  const visual=spawnSync(process.execPath,[checker,...args],{encoding:'utf8'});
  assert.notEqual(visual.status,0);
  assert.match(visual.stderr,/publication requires anatomyStyle.required/);
  assert.match(visual.stderr,/construction detail: export/);
  const diagnostic=spawnSync(process.execPath,[checker,'--diagnostic',...args],{encoding:'utf8'});
  assert.equal(diagnostic.status,0,diagnostic.stderr);
  assert.match(diagnostic.stdout,/diagnostic only/);
  const final=spawnSync(process.execPath,[resolve('scripts/master.mjs'),'--verify-existing',...args,'--out',out],{encoding:'utf8'});
  assert.notEqual(final.status,0);
  assert.match(final.stdout,/FAIL required editorial checks/);
  assert.match(final.stdout,/FAIL scene construction detail/);
  const finalFile=join(out,'final.mp4');
  assert.ok(!existsSync(finalFile));
  const receipt=join(out,'master-report.json');
  const before='{"disposition":"passed","preserve":"existing approved exact receipt"}';
  writeFileSync(receipt,before);
  assert.equal(spawnSync(process.execPath,[resolve('scripts/master.mjs'),'--verify-existing',...args,'--out',out],{encoding:'utf8'}).status,1);
  assert.equal(readFileSync(receipt,'utf8'),before,'a failed subsequent attempt must not invalidate an earlier approved final');
  assert.equal(JSON.parse(readFileSync(join(out,'candidate-report.json'),'utf8')).disposition,'candidate-not-approved');
  const reviewed=await renderHash(file);
  await promoteReviewedExport(file,finalFile,reviewed,renderHash);
  assert.equal(await renderHash(finalFile),reviewed);
  await promoteReviewedExport(file,finalFile,reviewed,renderHash);
  writeFileSync(file,'edited candidate after review');
  await assert.rejects(promoteReviewedExport(file,finalFile,reviewed,renderHash),/export changed/);
  await assert.rejects(promoteReviewedExport(file,finalFile,await renderHash(file),renderHash),/different final/);
  assert.equal(await renderHash(finalFile),reviewed,'failed promotion preserves existing reviewed bytes');
} finally { rmSync(tmp,{recursive:true,force:true}); }
console.log('Anatomy publication preflight: no missing flags, empty scaffold or ambiguous narration.');
