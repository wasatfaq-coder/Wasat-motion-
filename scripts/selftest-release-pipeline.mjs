import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {motionCounter,inspectExportMotion} from './lib/export-motion.mjs';
import {retentionBindingProblems} from './lib/retention-binding.mjs';
import {retentionProblems} from './lib/retention-plan.mjs';
import {releaseInputProblems} from './lib/release-inputs.mjs';
import {narrationHonorificProblems} from './lib/narration-honorifics.mjs';
import {fileSha256,videoHandoff} from './lib/release-handoff.mjs';
import {pascalOf} from './lib/topic.mjs';

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-release-'));
try {
  assert.equal(pascalOf('123-start'),'Topic123Start');
  const repeated=motionCounter();
  for(let i=0;i<120;i++) {
    const f=Buffer.alloc(90*160);
    f.fill(200,20*Math.floor(i/2),20*Math.floor(i/2)+20);
    repeated.add(f);
  }
  assert.match(repeated.finish().problem,/30→60/);
  const clip=(name,source)=>{
    const dest=path.join(tmp,name+'.mp4');
    execFileSync('ffmpeg',['-hide_banner','-v','error','-f','lavfi','-i',source,'-c:v','libx264','-preset','ultrafast','-threads','2','-pix_fmt','yuv420p',dest]);
    return dest;
  };
  const still=clip('still','color=c=white:size=1080x1920:rate=60:duration=1');
  const moving=clip('moving','testsrc2=size=1080x1920:rate=60:duration=1');
  const out=path.join(tmp,'out.preview.mp4');
  const pack=(input,args=['--candidate'],dest=out)=>spawnSync(process.execPath,['scripts/export-anatomy-short.mjs',...args,'--video',input,'--silent','--out',dest],{encoding:'utf8'});
  const bypass=pack(moving,[],path.join(tmp,'final.mp4'));
  assert.notEqual(bypass.status,0);
  assert.match(bypass.stderr,/draft packaging only/);
  assert.match(pack(moving,['--candidate'],path.join(tmp,'final.mp4')).stderr,/must end with .preview.mp4/);
  assert.ok(!fs.existsSync(path.join(tmp,'final.mp4')));
  const no=pack(still);
  assert.notEqual(no.status,0);
  assert.match(no.stderr,/no visible frame-to-frame change/);
  assert.ok(!fs.existsSync(out));
  const ok=pack(moving);
  assert.equal(ok.status,0,ok.stderr);
  assert.equal((await inspectExportMotion(out)).frames,60);
  assert.equal(JSON.parse(ok.stdout).visualReview,'not reviewed');
  assert.equal(JSON.parse(ok.stdout).disposition,'candidate-not-approved');
  const silentEffectTimeline={fps:60,totalFrames:180,scenes:[{id:'one',from:0,durationInFrames:90},{id:'two',from:90,durationInFrames:90}]};
  const reg={releasePolicyVersion:1,anatomyStyle:{required:true},eventDirection:{animatic:{required:true},scenes:{one:{events:[{id:'move',frame:14,resultFrame:50}]},two:{events:[{id:'open',frame:10,resultFrame:50}]}}},
    scenes:{two:{mechanism:'gate'}},mechanisms:{gate:{status:'approved'}}};
  const plan={duration:3,hook:{event:'h',technique:'question',promise:'Почему загорелась лампа?'},payoff:{event:'p',answer:'Деталь замкнула цепь.'},
    events:[{id:'h',kind:'hook',scene:'one',event:'move',phase:'action',at:14/60,subject:'лампа',action:'рычаг нажимают',result:'свет гаснет'},
    {id:'m',kind:'reveal',scene:'one',event:'move',phase:'result',at:50/60,subject:'контакт',action:'контакт открыт',result:'цепь разорвана'},
    {id:'p',kind:'payoff',scene:'two',event:'open',phase:'result',at:140/60,subject:'контакт',action:'пластина прижата',result:'лампа загорается'}],holds:[]};
  const bound=p=>retentionBindingProblems(p,reg,silentEffectTimeline);
  assert.deepEqual(retentionProblems(plan).errors,[]);
  assert.deepEqual(bound(plan),[]);
  assert.ok(bound({...plan,events:plan.events.map((e,i)=>i===2?{...e,at:1.75}:e)}).some(s=>s.includes('time must match')));
  assert.ok(bound({...plan,events:plan.events.filter(e=>e.id!=='m')}).some(s=>s.includes('one: show')));
  assert.ok(bound({...plan,payoff:{...plan.payoff,answer:plan.hook.promise}}).some(s=>s.includes('repeat')));
  const script={mainClaim:'C1',scenes:[{id:'one',noClaimReason:'показываем вопрос'},{id:'two',source:['C1']}]};
  const dossier={sources:[{id:'S1',title:'Circuit fixture report',url:'https://example.com/circuit',locator:'Fig. 2'}],
    verification:[{id:'C1',claim:'The contact closes the circuit.',source:'S1',status:'подтверждено',trust:'replicated'}]};
  assert.deepEqual(releaseInputProblems(reg,silentEffectTimeline,script,dossier),[]);
  assert.notEqual(releaseInputProblems(reg,silentEffectTimeline,script,null).length,0);
  assert.match(releaseInputProblems({...reg,mechanisms:{gate:{status:'proposed'}}},silentEffectTimeline,script,dossier).join(),/approve/);
  assert.match(releaseInputProblems(reg,silentEffectTimeline,script,{...dossier,verification:[{...dossier.verification[0],status:'needs checking'}]}).join(),/explicitly verified/);
  assert.match(releaseInputProblems(reg,silentEffectTimeline,script,{...dossier,sources:[dossier.sources[0],dossier.sources[0]]}).join(),/exact source/);
  // A source cited in one recap must not cover a different, unsupported recap.
  const recapReg=structuredClone(reg);
  recapReg.scenes.one={scopeRecaps:[{covers:['left']}]};
  recapReg.scenes.two.scopeRecaps=[{covers:['right']}];
  const recapDossier={sources:[...dossier.sources,{id:'S2',title:'Other circuit fixture',url:'https://example.com/right',locator:'Fig. 3'}],
    verification:[...dossier.verification,{id:'C2',claim:'The second circuit stays open.',source:'S2',status:'confirmed',trust:'replicated'}]};
  const recapScope={recapUnits:[{id:'left',sourceRefs:['S1']},{id:'right',sourceRefs:['S2']}]};
  assert.deepEqual(releaseInputProblems(recapReg,silentEffectTimeline,{...script,scenes:[{id:'one',source:['C1']},{id:'two',source:['C2']}]},recapDossier,{scope:recapScope}),[]);
  assert.match(releaseInputProblems(recapReg,silentEffectTimeline,{...script,scenes:[{id:'one',source:['C2']},{id:'two',source:['C1']}]},recapDossier,{scope:recapScope}).join(),/one\/left/);
  const honorificScript={audioMode:'voiced',topicCategory:'islamic',honorifics:{mentionsReviewed:true,
    prophets:[{aliases:['Мухаммад','пророк Мухаммад'],spoken:'да благословит его Аллах и приветствует'}]},
    scenes:[{id:'one',fragments:[{tts:'Пророк Мухаммад. Да благословит его Аллах и приветствует.'}]}]};
  assert.deepEqual(narrationHonorificProblems({},honorificScript),[]);
  const withoutFormula=structuredClone(honorificScript);
  withoutFormula.scenes[0].fragments[0].tts='Пророк Мухаммад ﷺ';
  assert.match(narrationHonorificProblems({},withoutFormula).join(),/speak the approved formula/);
  assert.match(narrationHonorificProblems({topicCategory:'islamic'},{...honorificScript,honorifics:{}}).join(),/independently check/);
  assert.deepEqual(narrationHonorificProblems({},withNoCategory(withoutFormula)),[]);
  function withNoCategory(script){const copy=structuredClone(script);delete copy.topicCategory;return copy;}
  const checks=Object.fromEntries([
    'release inputs','required editorial checks','whole script mapped to visual beats','topic audit',
    'early animatic','visible motion','video stream','frame rate','frame count','audio stream','streams',
    'faststart','motion','visual release','cover','unchanged export','promotion',
  ].map(k=>[k,{ok:true}]));
  const final=path.join(tmp,'final.mp4'),receipt=path.join(tmp,'master-report.json');
  fs.copyFileSync(moving,final);
  const sha256=await fileSha256(final),entry={sha256,bytes:fs.statSync(final).size};
  const closed={version:2,disposition:'passed',audioMode:'silent',hasAudio:false,checks,files:{candidate:entry,final:entry}};
  fs.writeFileSync(receipt,JSON.stringify({...closed,disposition:'candidate-not-approved'}));
  await assert.rejects(videoHandoff(final),/master has not passed/);
  fs.writeFileSync(receipt,JSON.stringify({...closed,checks:{...checks,'visual release':{ok:false}}}));
  await assert.rejects(videoHandoff(final),/failed check/);
  const newRelease={...closed,additionalRequiredChecks:['frame determinism','defect evidence']};
  fs.writeFileSync(receipt,JSON.stringify(newRelease));
  await assert.rejects(videoHandoff(final),/incomplete/);
  fs.writeFileSync(receipt,JSON.stringify({...newRelease,checks:{...closed.checks,
    'frame determinism':{ok:true},'defect evidence':{ok:true}}}));
  assert.equal((await videoHandoff(final)).sha256,sha256);
  fs.writeFileSync(receipt,JSON.stringify(closed));
  assert.equal((await videoHandoff(final)).sha256,sha256);
  assert.equal(spawnSync(process.execPath,['scripts/verify-handoff.mjs','--file',final],{encoding:'utf8'}).status,0);
  fs.copyFileSync(still,final);
  await assert.rejects(videoHandoff(final),/changed after/);
  console.log('Release pipeline: static and 30→60 duplicates, still holds through active motion, timed hooks/payoffs and confirmed editorial inputs checked.');
} finally {
  fs.rmSync(tmp,{recursive:true,force:true});
}
