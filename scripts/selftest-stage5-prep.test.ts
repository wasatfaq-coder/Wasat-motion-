import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {applyVoicedMode, estimateCaptionLines, validateVoiceoverManifest} from './voice-sync-pack.mjs';
import {createProbe, shots} from './fixtures/kit-probe.mjs';
import {forkGateState} from '../src/samples/kit-probe/lib/forkGateMechanism';
import {productionStagingProblems} from './lib/production-staging.mjs';
import {validateSchematicHonesty} from './lib/craft-gate.mjs';
import {actionEvidence} from './lib/action-evidence.mjs';
import {readReviewPack} from './lib/review-pack.mjs';
import {sceneAnatomyRefFor} from '../src/lib/anatomy-choreography';
import {releaseScope} from './lib/topic-intake.mjs';

test('estimateCaptionLines flags 3-line overflow and accepts 2-line Russian phrases', () => {
  assert.equal(estimateCaptionLines('Группа служит подсказкой.'), 2);
  assert.equal(estimateCaptionLines('Новые события держат ширину.'), 2);
  assert.ok(estimateCaptionLines('Выбор группы становится очень длинной подсказкой на экране.') > 2);
});

test('probe: silent pages, local SFX and voice plan never constitute approved media', t => {
  const {root,slug,content,timelineFile,timeline,cleanup}=createProbe();
  t.after(cleanup);
  const check=()=>validateVoiceoverManifest(root,slug);
  const res=check();
  assert.deepEqual(res.problems,[]);
  assert.equal(res.currentAudioMode,'silent');
  assert.equal(res.audioReadyForVoicedSwitch,false);
  assert.equal(res.scenes.length,5);
  for (const sc of res.scenes) {
    assert.equal(sc.silentCaptionPages,3);
    assert.ok(sc.wpm<=185);
  }
  execFileSync(process.execPath,['scripts/check-text.mjs','--timeline',timelineFile]);
  assert.throws(()=>applyVoicedMode(root,slug),/without real playable narrator audio/);
  assert.throws(()=>releaseScope(null,{slug,timeline}),/no confirmed/);
  assert.ok(!fs.existsSync(path.join(content,'reviews')));
  assert.ok(!fs.existsSync(path.join(root,'out')));
  fs.writeFileSync(timelineFile,JSON.stringify({...timeline,scenes:timeline.scenes.slice(1)}));
  assert.equal(check().ok,false);
  fs.unlinkSync(timelineFile);
  assert.equal(check().ok,false);
});

test('probe: gate state controls five stable result patches, an unrelated footer cannot pass',t=>{
  const {manifest,script,register,timeline,cleanup}=createProbe();
  t.after(cleanup);
  const problems=()=>productionStagingProblems(manifest,{script,register,timeline,explanationSelectionRequired:true});
  assert.deepEqual(problems(),[]);
  assert.deepEqual(validateSchematicHonesty(register,{manifest}),[]);
  const states=[
    s=>s.handContactGap===0,
    s=>s.leverProgress>=0.9,
    s=>!s.latchLocked,
    s=>s.gateOpen>=0.85,
    s=>s.heroPathProgress===1
  ];
  for (const [i,scene] of timeline.scenes.entries()){
    const dir=register.eventDirection.scenes[scene.id],event=dir.events[0];
    const shot=shots[i], [before,after]=shot.model;
    const ready=f=>states[i](forkGateState('independent-release',f));
    assert.equal(ready(before),false,shot.part);
    assert.equal(ready(after),true,shot.part);
    // Diagnostic luma buffers only. No synthetic evidence is saved or offered to release.
    const run=(mode:string)=>{
      const detector=actionEvidence(scene,dir,true);
      for(let f=event.frame-1;f<=event.resultFrame+12;f++){
        const buf=Buffer.alloc(90*160,255);
        const arrived=f>=event.resultFrame;
        if(mode==='footer') buf.fill(0,125*90,138*90);
        else if((mode==='early'&&f===event.frame) || (arrived && ready(after+f-event.resultFrame) && (mode!=='flash'||f===event.resultFrame))){
          for(let y=70;y<80;y++) buf.fill(0,y*90+shot.x/12,y*90+shot.x/12+10);
        }
        detector.add(f,buf);
      }
      assert.equal(detector.results.length,1);
      return detector.results[0].problem;
    };
    assert.equal(run('normal'),null);
    assert.match(run('footer'),/persistent/);
    assert.match(run('flash'),/persistent/);
    assert.match(run('early'),/before declared arrival/);
    event.resultWitness.part='footer';
    assert.ok(problems().some(p=>p.includes('resultWitness must identify')));
    event.resultWitness.part=shot.part;
  }
});

test('the receiver cannot change before the lever commits and the traveller cannot pass a closed gate',()=>{
  for(let f=0;f<540;f++){
    const s=forkGateState('independent-release',f);
    if (s.signalProgress>0) assert.ok(s.leverProgress>=0.9);
    if (!s.latchLocked) assert.equal(s.signalProgress,1);
    if (s.gateOpen>0) assert.ok(!s.latchLocked);
    if(s.heroPathProgress>0) assert.ok(s.gateOpen>=0.85);
  }
});

test('probe: production-specific reference inventory refuses missing plates and fallback approvals', t=>{
  const {root,slug,content,timeline,cleanup}=createProbe();
  t.after(cleanup);
  const dir=path.join(root,'styles/anatomy/refs');
  fs.mkdirSync(dir,{recursive:true});
  const sceneReferences = Object.fromEntries(timeline.scenes.map(({id})=>{
    const ref=sceneAnatomyRefFor(slug,id);
    fs.copyFileSync(path.join('styles/anatomy/refs',ref.ref),path.join(dir,ref.ref));
    return [id,{...ref,isFallback:false}];
  }));
  const probe=()=>{
    fs.writeFileSync(path.join(content,'review-pack.json'),JSON.stringify({
      pilotScene:'scene-02',styleReference:'AnatomyUniversal-2.png',profile:'technical',sceneReferences}));
    return readReviewPack(root,slug);
  };
  assert.deepEqual(probe().sceneReferences,sceneReferences);
  sceneReferences['scene-01'].isFallback=true;
  assert.throws(probe,/specific reference/);
  sceneReferences['scene-01'].isFallback=false;
  fs.unlinkSync(path.join(dir,sceneReferences['scene-05'].ref));
  assert.throws(probe,/specific reference/);
  delete sceneReferences['scene-05'];
  assert.throws(probe,/specific reference/);
});
