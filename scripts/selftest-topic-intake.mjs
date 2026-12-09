import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {startTopicIntake,proposeTopicScope,approveTopicScope,makeScopeReceipt,releaseScope,scopeCoverageProblems} from './lib/topic-intake.mjs';

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-intake-'));
const profile=JSON.parse(fs.readFileSync('docs/short-platform-profiles.json','utf8'));
const now=profile.checkedOn;
const topic='Почему одинаковые столбцы могут выглядеть разными';
const u=(id,extras={})=>({id,question:`Вопрос: ${id}?`,outcome:`Видимый ответ: ${id}.`,sourceRefs:[`S-${id}`],
  narratedSeconds:16,visualSeconds:17,readHoldSeconds:3,dependsOn:[],...extras});
const analysis={audience:'зритель без подготовки',question:'Почему шкала меняет впечатление?',
  answer:'Сравнение сохраняет смысл, если начало и единицы шкалы честно показаны.',
  units:[u('same-values',{narratedSeconds:83,breakAfter:true}),
    u('axis',{narratedSeconds:85,dependsOn:['same-values'],entryBridge:{question:'Где начинается шкала?',seconds:4,
      recap:'Те же значения показаны на одинаковой сетке.',covers:['same-values']}})]};
try {
  assert.deepEqual(startTopicIntake(topic).options.map(x=>x.id),['youtube-shorts','instagram-reels','both']);
  assert.equal(startTopicIntake(topic,'both').status,'research');
  const p=proposeTopicScope({topic,target:'both',analysis,now});
  assert.equal(p.recommendation,'series');
  assert.equal(p.maxSeconds,180);
  assert.throws(()=>proposeTopicScope({topic,target:'both',analysis,maxSeconds:181,now}),/platform production cap/);
  assert.throws(()=>approveTopicScope({...p,audience:'changed'},{option:'series',witness:p.fingerprint,approvedBy:'Owner',now}),/has changed/);
  assert.throws(()=>approveTopicScope(p,{option:'single',witness:p.fingerprint,approvedBy:'Owner',now}),/available option/);
  assert.throws(()=>approveTopicScope(p,{option:'series',witness:'wrong',approvedBy:'Owner',now}),/explicit user choice/);
  const a=approveTopicScope(p,{option:'series',witness:p.fingerprint,approvedBy:'Owner',now});
  assert.throws(()=>makeScopeReceipt({...a,option:'single'},{slug:'scales',index:1,now}),/changed/);
  const receipt=makeScopeReceipt(a,{slug:'scales',index:1,now});
  const timeline=frames=>({fps:60,totalFrames:frames,scenes:[{id:'scene-01',from:0,durationInFrames:frames}]});
  const short=releaseScope(receipt,{slug:'scales-part-01',timeline:timeline(60),now});
  const max=short.episode.approvedLimitSeconds;
  assert.throws(()=>releaseScope(receipt,{slug:'scales-part-02',now}),/no confirmed/);
  assert.throws(()=>releaseScope(receipt,{slug:'scales-part-01',timeline:timeline(max*60+1),now}),/exceeds/);
  assert.throws(()=>releaseScope(null,{slug:'before-approval',now}),/no confirmed/);
  assert.throws(()=>releaseScope(receipt,{slug:'scales-part-01',timeline:{...timeline(max*60+1),totalFrames:60},now}),/sum/);
  const sceneMap={scenes:{'scene-01':{scopeResults:[{unit:'same-values',event:'demo'}]}},
    eventDirection:{scenes:{'scene-01':{events:[{id:'demo',frame:4,resultFrame:36,result:'Шкала изменила впечатление'}]}}}};
  assert.deepEqual(scopeCoverageProblems(short,sceneMap,timeline(60)),[]);
  assert.match(scopeCoverageProblems(short,{},timeline(60)).join(),/no timed visual result/);

  // Real CLI integrational fixture, with time fixed to the recorded snapshot only inside this test process.
  for(const file of ['scripts/topic-intake.mjs','scripts/new-topic.mjs','scripts/master.mjs','scripts/lib/topic.mjs','scripts/lib/topic-intake.mjs',
    'scripts/lib/topic-episode-planner.mjs','scripts/lib/short-platforms.mjs','scripts/lib/export-motion.mjs','scripts/lib/release-inputs.mjs',
    'scripts/check-reference-release.mjs','docs/short-platform-profiles.json','src/Root.tsx']){
    fs.mkdirSync(path.dirname(path.join(tmp,file)),{recursive:true});fs.copyFileSync(file,path.join(tmp,file));
  }
  // Master imports through a broad read-only graph.
  for(const f of fs.readdirSync('scripts/lib')) if(f.endsWith('.mjs'))fs.copyFileSync(path.join('scripts/lib',f),path.join(tmp,'scripts/lib',f));
  fs.writeFileSync(path.join(tmp,'clock.mjs'),`const Native=Date; const ts=Native.parse(${JSON.stringify(now)}); globalThis.Date=class extends Native {constructor(...a){super(...(a.length?a:[ts]));} static now(){return ts;}};\n`);
  fs.writeFileSync(path.join(tmp,'analysis.json'),JSON.stringify(analysis));
  const cmd=(...args)=>spawnSync(process.execPath,['--import','./clock.mjs',...args],{cwd:tmp,encoding:'utf8'});
  const intake=(...args)=>cmd('scripts/topic-intake.mjs',...args);
  const ok=r=>{assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);};
  assert.equal(ok(intake('start','--topic',topic)).status,'choose-platform');
  const pp=ok(intake('plan','--topic',topic,'--target','both','--analysis','analysis.json','--out','proposal.json'));
  assert.ok(!fs.existsSync(path.join(tmp,'projects')));
  assert.notEqual(intake('prepare','--decision','proposal.json','--slug','scales','--episode','1','--format','numbers').status,0);
  assert.ok(!fs.existsSync(path.join(tmp,'projects')));
  ok(intake('approve','--proposal','proposal.json','--option','series','--fingerprint',pp.fingerprint,'--approved-by','Owner','--out','decision.json'));
  for(const index of [1,2]){
    const result=ok(intake('prepare','--decision','decision.json','--slug','scales','--episode',String(index),'--format','numbers'));
    assert.equal(result.status,'ready-for-authored-production');
    const dir=path.join(tmp,'projects',result.topic,'content');
    assert.match(fs.readFileSync(path.join(dir,'brief.yaml'),'utf8'),/platform_target: both/);
    const reg=JSON.parse(fs.readFileSync(path.join(dir,'visual-register.json'),'utf8'));
    assert.equal(reg.scopePolicyVersion,1);
    assert.equal(reg.series,'scales');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'scope-approval.json'),'utf8')).episodeIndex,index);
  }
  assert.notEqual(intake('prepare','--decision','decision.json','--slug','scales','--episode','1','--format','numbers').status,0);
  for(const override of [['--comp','UnrelatedMain'],['--timeline','alternate.json']]){
    const rejected=cmd('scripts/master.mjs','--topic','scales-part-01',...override);
    assert.notEqual(rejected.status,0);
    assert.match(rejected.stderr,/canonical topic composition, content and timeline/);
  }
  assert.equal(cmd('scripts/new-topic.mjs','direct','Каркас без согласования','--format','how').status,0);
  const blocked=cmd('scripts/master.mjs','--topic','direct');
  assert.notEqual(blocked.status,0);
  assert.match(blocked.stderr,/no confirmed platform and duration plan/);
  assert.ok(!fs.existsSync(path.join(tmp,'out/direct')));
  console.log('Topic intake: asks platform first; plans 2–3 minutes or a legal series; confirms exact option; refuses pre-approval rendering, option changes, stale limits, overrun and overwrite.');
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
