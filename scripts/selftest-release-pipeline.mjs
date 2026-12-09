import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {motionCounter,inspectExportMotion} from './lib/export-motion.mjs';
import {retentionBindingProblems} from './lib/retention-binding.mjs';
import {retentionProblems} from './lib/retention-plan.mjs';
import {releaseInputProblems} from './lib/release-inputs.mjs';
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
  const dossier={verification:[{id:'C1',status:'подтверждено',trust:'replicated'}]};
  assert.deepEqual(releaseInputProblems(reg,silentEffectTimeline,script,dossier),[]);
  assert.notEqual(releaseInputProblems(reg,silentEffectTimeline,script,null).length,0);
  assert.match(releaseInputProblems({...reg,mechanisms:{gate:{status:'proposed'}}},silentEffectTimeline,script,dossier).join(),/approve/);
  console.log('Release pipeline: static and 30→60 duplicates, still holds through active motion, timed hooks/payoffs and confirmed editorial inputs checked.');
} finally {
  fs.rmSync(tmp,{recursive:true,force:true});
}
