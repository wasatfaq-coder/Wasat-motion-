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
  assert.equal(p.longerFormat.requiresNewPlatformScope,true);
  assert.ok(p.longerFormat.estimatedSeconds>180);
  assert.throws(()=>approveTopicScope(p,{option:'separate-long-form',witness:p.fingerprint,approvedBy:'Owner',now}),/available option/);
  const near=proposeTopicScope({topic,target:'both',analysis:{...analysis,units:[u('entire',{narratedSeconds:152})]},now});
  assert.equal(near.options[0].episodes[0].approvedLimitSeconds,175);
  assert.equal(near.longerFormat,null);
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
  const event=(id,frame=4,resultFrame=36)=>({id,kind:'change',frame,resultFrame,
    input:'Шкалы начинаются на равной высоте',action:'Левую шкалу растягивают вверх',result:'Первый столбец теперь выглядит выше'});
  const sceneMap={scenes:{'scene-01':{scopeResults:[{unit:'same-values',event:'demo',outcome:analysis.units[0].outcome}]}},
    eventDirection:{scenes:{'scene-01':{events:[event('demo')],referenceBeats:[{kind:'change',event:'demo'}]}}}};
  assert.deepEqual(scopeCoverageProblems(short,sceneMap,timeline(60)),[]);
  assert.match(scopeCoverageProblems(short,{},timeline(60)).join(),/no timed visual result/);
  const noChange=structuredClone(sceneMap);
  noChange.eventDirection.scenes['scene-01'].events[0].resultFrame=4;
  assert.match(scopeCoverageProblems(short,noChange,timeline(60)).join(),/needs its own timed/);
  const part2=releaseScope(makeScopeReceipt(a,{slug:'scales',index:2,now}),{slug:'scales-part-02',timeline:timeline(60),now});
  const standalone=structuredClone(sceneMap);
  standalone.scenes['scene-01'].scopeResults=[{unit:'axis',event:'demo',outcome:analysis.units[1].outcome}];
  assert.match(scopeCoverageProblems(part2,standalone,timeline(60)).join(),/no timely on-screen recap/);
  standalone.scenes['scene-01'].scopeRecaps=[{covers:['same-values'],event:'recap',recap:analysis.units[1].entryBridge.recap}];
  standalone.eventDirection.scenes['scene-01'].events.push(event('recap',1,3));
  standalone.eventDirection.scenes['scene-01'].referenceBeats.push({kind:'change',event:'recap'});
  assert.deepEqual(scopeCoverageProblems(part2,standalone,timeline(60)),[]);
  standalone.scenes['scene-01'].scopeRecaps[0].event='demo';
  assert.match(scopeCoverageProblems(part2,standalone,timeline(60)).join(),/no timely on-screen recap/);

  // Real CLI integrational fixture, with time fixed to the recorded snapshot only inside this test process.
  for(const file of ['scripts/topic-intake.mjs','scripts/new-topic.mjs','scripts/templates/ActionStudy.tsx.template','scripts/master.mjs','scripts/lib/topic.mjs','scripts/lib/topic-intake.mjs',
    'scripts/lib/topic-episode-planner.mjs','scripts/lib/short-platforms.mjs','scripts/lib/export-motion.mjs','scripts/lib/release-inputs.mjs',
    'scripts/check-reference-release.mjs','scripts/check-production-scenes.mjs','docs/short-platform-profiles.json','src/Root.tsx',
    'src/lib/blueprint-integrity.mjs']){
    fs.mkdirSync(path.dirname(path.join(tmp,file)),{recursive:true});fs.copyFileSync(file,path.join(tmp,file));
  }
  // Master imports through a broad read-only graph. The shared Blueprint module
  // above is a real runtime dependency of craft-gate, not a mocked gate.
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
    assert.equal(reg.explanationSelection.required,true);
    assert.equal(reg.eventDirection.animatic.firstLookRequired,true);
    assert.deepEqual(reg.phoneAudioReview,{required:true,version:1});
    const stageFile=path.join(dir,'production-scenes.json');
    assert.deepEqual(JSON.parse(fs.readFileSync(stageFile,'utf8')),{version:2,selection:2,scenes:[]});
    const unit=releaseScope(JSON.parse(fs.readFileSync(path.join(dir,'scope-approval.json'),'utf8')),{slug:result.topic,now}).episode.unitIds[0];
    const scene={id:'first',unit,hero:'scale',heroDescription:'Один и тот же столбец на шкале',
      before:'Обе шкалы одинаковые',action:{kind:'compare',what:'Ось слева начинают выше'},
      result:'Тот же столбец кажется больше',witness:'Цифра на столбце не изменилась'};
    const stage=manifest=>{
      fs.writeFileSync(stageFile,JSON.stringify(manifest));
      return cmd('scripts/check-production-scenes.mjs','--topic',result.topic);
    };
    assert.match(stage({version:1,scenes:[scene]}).stderr,/версии 2/);
    assert.match(stage({version:2,selection:2,scenes:[scene]}).stderr,/до постановки/);
    scene.explanation={question:'Как начало шкалы влияет на вид столбца?',
      choice:'literal',why:'Достаточно одного столбца без дополнительных правил.',
      options:{
        literal:{idea:'Показать тот же столбец на смещённой оси',verdict:'visible',action:scene.action.what,result:scene.result,newConcepts:[]},
        comparison:{idea:'Сопоставить два способа нарисовать те же данные',verdict:'visible',action:'Два графика кладут рядом на стол',result:'Одинаковое значение выглядит по-разному',newConcepts:[]},
        metaphor:{idea:'Поднять предмет в игрушечном лифте',verdict:'misleading',why:'Предмет действительно поднялся бы, а данные не менялись.'}
      }};
    assert.notEqual(stage({version:2,selection:2,scenes:[scene]}).status,0);
    scene.explanation.domain='visible';
    const {criteria}=await import('./lib/anatomy-explanation-choice.mjs');
    for(const kind of ['literal','comparison']){
      const opt=scene.explanation.options[kind];
      opt.marks=Object.fromEntries(criteria.map(k=>[k,k==='clarity'&&kind==='comparison'?1:2]));
      opt.evidence='Смотрим на начало оси и положение одного столбца';
    }
    scene.explanation.options.mechanism={idea:'Растянуть шток на величину сдвига',verdict:'misleading',why:'Шток изменит реальный размер'};
    scene.explanation.options.combined={idea:'Совместить шток и шкалу',verdict:'needs-narration',why:'Требуется оговорка о масштабе'};
    const stageResult=stage({version:2,selection:2,scenes:[scene]});
    assert.equal(stageResult.status,0,stageResult.stderr);
    fs.writeFileSync(stageFile,JSON.stringify({version:2,selection:2,scenes:[]}));

    assert.equal(reg.eventDirection.demonstrations.liveSectionContinuity,'return-v1');
    assert.equal(reg.series,'scales');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'scope-approval.json'),'utf8')).episodeIndex,index);
  }
  assert.notEqual(intake('prepare','--decision','decision.json','--slug','scales','--episode','1','--format','numbers').status,0);
  for(const override of [['--comp','UnrelatedMain'],['--timeline','alternate.json']]){
    const rejected=cmd('scripts/master.mjs','--topic','scales-part-01',...override);
    assert.notEqual(rejected.status,0);
    assert.match(rejected.stderr,/canonical topic composition, content and timeline/);
  }
  const rootBefore=fs.readFileSync(path.join(tmp,'src/Root.tsx'),'utf8');
  const collision=cmd('scripts/new-topic.mjs','scales-part01','Проверка','--format','how');
  assert.notEqual(collision.status,0);
  assert.match(collision.stderr,/ScalesPart01/);
  assert.equal(fs.readFileSync(path.join(tmp,'src/Root.tsx'),'utf8'),rootBefore);
  for(const base of ['projects','src/projects','public'])assert.ok(!fs.existsSync(path.join(tmp,base,'scales-part01')));
  assert.equal(cmd('scripts/new-topic.mjs','direct','Каркас без согласования','--format','how').status,0);
  const blocked=cmd('scripts/master.mjs','--topic','direct');
  assert.notEqual(blocked.status,0);
  assert.match(blocked.stderr,/no confirmed platform and duration plan/);
  assert.ok(!fs.existsSync(path.join(tmp,'out/direct')));
  console.log('Topic intake: asks platform first; plans 2–3 minutes or a legal series; confirms exact option; refuses pre-approval rendering, option changes, stale limits, overrun and overwrite.');
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
