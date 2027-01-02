import {releaseSourceProblems} from './lib/release-inputs.mjs';
import {inspectCraftTrajectory} from './lib/craft-trajectory.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {operations, invent, inferOperations} from './lib/mechanism-inventor.mjs';
import {assessment,rejectOption} from './fixtures/explanation-v3.mjs';
import {productionStagingProblems} from './lib/production-staging.mjs';
import {craftProblems, craftGeometryProblems} from './lib/mechanism-craft.mjs';
import {mechanicalProblems} from './lib/mechanical-joints.mjs';
import {mechanismInventionProblems} from './lib/mechanism-invention.mjs';
import {mechanismInventorRequest,runMechanismInventor,recordMechanismInventor} from './lib/mechanism-invention-role.mjs';
import {makeInvention, checkEnvelopes, contactPort} from '../src/lib/invented-assembly.ts';
import {verifyBlueprintContactTrajectory} from '../src/lib/blueprint-contact-trajectory.ts';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// Synthetic fixture only: the author/receipt contract and geometry are tested,
// not the artistic value of this specific metaphor or a real model approval.
const input='Число голосов достигает порога',output='Каретка проходит к конечному упору',
 question='Почему собрание может начать работу?',limit='Кворум не означает принятия решения',
 action='Запорный мост поднимается перед кареткой',condition='Голоса поступают последовательно до порога';
const task={input,condition,question,output,limit,steps:[{op:'unlock',action}]};
const preview=makeInvention('lock',invent(task)[0].cells,limit);
const part=(id,mount,purpose,connection,meaning,witnessStep)=>({id,mount,purpose,connection,...(meaning?{role:'semantic',meaning,claim:'minutes',...(witnessStep?{witnessStep}:{})}:{role:'structure'})});
const sequence=(id,part,verb,cause,action,before,after,transfer)=>({id,part,verb,cause,action,before,after,transfer});
const lock={id:'lock',title:'Пороговый мост доступа к выходу',principle:'Последовательные контакты разрешают подъём запорной рамы и проход по направляющей',
 strategy:{driver:'linear-contact',transmission:'raised-bridge',control:'threshold-latch'},verdict:'plausible',verdictReason:'Подъём рамы до движения каретки показывает отдельное условие допуска',input,process:'После набора входных контактов запор освобождает ход башмака',output,limit,
 misread:'Зритель может принять допуск за само решение собрания',guard:'Показываем только открытый ход перед началом принятия решения',physicalCheck:'Проверяем ход запорной рамы, реальные направляющие и отсутствие столкновений',motionSource:'Внешний условный импульс запускает опорные линейные приводы',proportions:'Рабочая кассета закреплена на широком основании, запор перекрывает путь',conditions:[condition],dimensions:preview.dimensions,
 parts:[part('bed','ground','Несёт устойчивое соединение всех узлов','Широкая плоскость опирается на основание пола'),
  part('c0-rail','bed','Ограничивает ось движения башмака','Направляющая закреплена через кассету на станине'),
  part('c0-lock','bed','Блокирует путь до разрешённого состояния','Запор перемещается на закреплённых стойках','Порог числа участников открывает условный доступ'),
  part('c0-shoe','c0-rail','Достигает видимой границы рабочего хода','Башмак скользит вдоль опорной направляющей','Появляется только возможность начать работу собрания')],
 steps:[sequence('unlock','c0-lock','unlock','input',action,'Рама закрывает проход перед башмаком','Запорная рама выходит из рабочей зоны','Контакты разрешают вертикальный подъём запорного моста'),sequence('advance','c0-shoe','translate','unlock','Башмак перемещается после поднятия рамы','Каретка стоит до освобождённого прохода',output,'Освобождённая направляющая допускает линейный ход башмака')],outputWitness:'advance',builder:{version:1,task,signature:'gate'}};
const alternative=(id,title,principle,strategy,stem,indicator,action1,action2,result1,result2,transfer1,transfer2,why)=>({id,title,principle,strategy,verdict:'rejected',verdictReason:why,input,
 process:'Первое состояние управляющего элемента меняет вторую рабочую деталь после порога',output:result2,limit,misread:'Дополнительный образ может быть принят за подлинные правила голосования',guard:'Выделяем отдельно условный допускающий эффект и не изображаем выбор решения',physicalCheck:'До построения проверить конструктивный крепёж осей, весь диапазон перемещения и ограничитель',motionSource:'Входные условные сигналы управляют соответствующими физическими приводами',proportions:'Широкая основа, компактный управляющий узел и отдельный рабочий указатель',conditions:[condition],dimensions:{width:80,depth:40,height:30,unit:'kit-unit'},
 parts:[part('base','ground','Несёт обе рабочие детали и их крепления','Основание лежит на неподвижной плоскости'),part(stem,'base','Перемещает условный управляющий элемент','Ось установлена в отдельной опорной скобе','Общее число участников достигает условия допуска'),part(indicator,stem,'Показывает новое состояние допустимого действия','Передающая деталь сидит на управляющем элементе','Порог даёт право начать обсуждение, а не утверждает результат')],
 steps:[sequence('first',stem,'actuate','input',action1,'Контрольный элемент находится в исходной позиции',result1,transfer1),sequence('second',indicator,'select','first',action2,'Указатель остаётся в исходном удерживаемом состоянии',result2,transfer2)],outputWitness:'second'});
const candidates=[lock,
 alternative('weighted-latch','Весовой рычаг освобождает створку','Вес приводит в движение рычаг, который выпускает защёлку',{driver:'gravity',transmission:'lever',control:'weighted-release'},'weight-arm','latch-head','Груз опускает рычаг после накопления входов','Защёлка освобождает удерживаемый флажок','Рабочее плечо рычага опускается под весом','Появляется видимый флажок разрешения','Момент веса поворачивает плечо вокруг опоры','Рычаг через соединительный палец выводит защёлку из удержания','Весовой образ добавляет понятие массы без необходимости для кворума'),
 alternative('float-indicator','Уровень жидкости выводит индикатор','Поднятие поплавка перемещает механический шток метки',{driver:'buoyancy',transmission:'float-stem',control:'level-mark'},'guided-float','indicating-stem','Поплавок движется вверх по вертикальной опоре','Рабочий шток пересекает контрольную отметку','Уровень удерживаемого поплавка заметно повышается','Шток выходит выше пороговой маркировки','Выталкивающая сила поднимает поплавок вдоль опоры','Жёсткая связь передаёт перемещение поплавка штоку','Жидкость добавляет ложное непрерывное содержание вместо дискретного порога')];
const card={idea:question,simplifies:limit,misread:lock.misread,status:'approved',craft:{model:'lock.parts.ts'},parts:lock.parts.filter(p=>p.role==='semantic').map(p=>({part:p.id,claim:p.meaning,source:p.claim}))};
const register={productionFlowVersion:1,explanationSelection:{required:true,version:3},mechanismInvention:{required:true,version:1},scenes:{vote:{mode:'mechanism',mechanism:'lock'}},mechanisms:{lock:card}};
const scene={id:'vote',hero:'lock',heroDescription:'Каретка с запорным мостом',unit:'first',before:'Шлагбаум опущен до начала голосования',action:{kind:'actuate',what:action},result:output,witness:'Каретка доходит до конечного упора',
 explanation:{question,domain:'social',choice:'mechanism',why:'Порог виден по моменту освобождения рамы без голосовой подсказки',options:{
  literal:{idea:'Показать зал с участниками',action:'Последний участник занимает место',result:'Присутствуют все три участника',verdict:'visible',newConcepts:[],assessment:assessment(3)},
  comparison:rejectOption('Два собрания разной численности','needs-narration','В кадре не видно условия допуска к работе'),
  metaphor:rejectOption('Сравнить собрание и школьный класс','misleading','Смена устройства подменяет право присутствием без доказательства'),
  mechanism:{idea:'Собрать пороговый затвор',verdict:'visible',assessment:assessment(4),action,result:output,newConcepts:['каретка','упор'],limit,inventionId:'lock',mapping:lock.parts.filter(p=>p.role==='semantic').map(p=>({partId:p.id,image:p.id+' рабочая деталь',meaning:p.meaning}))},
  combined:rejectOption('Совместипоказ зал и индикаторы','needs-narration','Неясно откуда поступают сигналы и что они меняют')}},
 invention:{version:1,question,applicability:'required',reason:'Условие допуска собрания само по себе физически не наблюдается',candidates,selectedCandidateId:'lock',selectionReason:'Рама освобождает путь и не подменяет принятие решения результатом работы машины'}};
const script={mainClaim:'minutes',scenes:[{id:'vote',unit:'first',source:['minutes'],fragments:[]}]};
const check=(edit=()=>{})=>{
 const copy=structuredClone(scene),reg=structuredClone(register),manifest={version:3,scenes:[copy]};
 edit(copy,reg,manifest);
 return productionStagingProblems(manifest,{register:reg,slug:'probe',script,explanationSelectionRequired:true}).join('; ');
};
test('one v3 route requires authored alternative principles and binds generated recipe to source and selected meaning',()=>{
 assert.equal(check(),'');
 assert.match(check((s)=>delete s.invention),/record applicability/);
 assert.match(check((s)=>s.invention.candidates[0].builder.task.limit='Подменённая граница механического образа'),/changed analogy limit/);
 assert.match(check((s)=>s.invention.candidates[0].builder.task.steps[0].action='Крутится чужая ручка'),/authored causal action/);
 assert.match(check((s)=>s.invention.candidates[0].builder.signature='nonexistent'),/unknown generated physical principle/);
 assert.match(check((s)=>s.explanation.options.mechanism.mapping=[]),/mapping|деталь/);
 assert.match(check((s)=>s.explanation.options.mechanism.result='Изменённый выход этого устройства'),/result|результат/);
 assert.match(check((s)=>s.invention.candidates[1].strategy=s.invention.candidates[0].strategy),/cosmetic variants/);
 assert.match(check((s,r)=>r.mechanisms.lock.simplifies='Неверная граница модели'),/analogy limit/);
 assert.match(check((s,r)=>r.explanationSelection.version=2),/понижение версии/);
 assert.deepEqual(mechanismInventionProblems(scene,{register,scriptScene:script.scenes[0]}),[]);
});
test('four physically distinct choices, extendable operations, no topic lookup', () => {
  assert.equal(operations.length, 26);
  assert.deepEqual(inferOperations('сравнить сигналы и разблокировать'), ['compare', 'unlock']);
  for (const op of operations)
    assert.equal(new Set(invent({...task, steps: [{op, action}]}).map((d) => d.signature)).size, 4);
  assert.throws(() => invent({...task, steps: [{op: 'nonsense', action}]}));
  const novel = {
    op: 'quench',
    analogue: 'reveal',
    law: 'Заслонки расходятся при падении давления',
    action: 'Становится видна рабочая поверхность',
  };
  const chain = invent({...task, steps: [...task.steps, novel]})[0];
  assert.equal(chain.signature, 'gate/reveal');
  const model = makeInvention('linked', chain.cells, limit);
  assert.equal(model.shares(0.49)['c1-left'], 0);
  assert.equal(model.shares(1, [2])['c0-lift'], 0);
  assert.equal(model.shares(1, [2])['c0-feed'], 0);
  assert.equal(model.shares(1, [2])['c1-left'], 0);
  assert.equal(model.shares(1, [3])['c1-left'], 1);
  assert.throws(() => invent({...task, steps: [{action, law: question, analogue: 'gate'}]}));
  const compare = (levels) => invent({...task, steps: [{op: 'compare', action, levels}]})[0];
  assert.throws(() => compare([1, 0, 2]));
  const calibrated = makeInvention('meter', compare([1, 0.5, 0.75]).cells, limit);
  assert.deepEqual(
    calibrated.craft.motion.map((d) => d.vector[2]),
    [44, 22, 33],
  );
  assert.match(
    releaseSourceProblems(register, ['vote'], {scenes: [{id: 'vote', source: ['fake']}]}, {}).join(' '),
    /semantic part/,
  );
  assert.equal(model.shares(0.49)['c0-feed'], 1);
  assert.ok(model.shares(0.85)['c1-left'] > 0);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'invent-'));
  try {
    const f = path.join(d, 'brief.json');
    fs.writeFileSync(f, JSON.stringify(task));
    const result = JSON.parse(
      execFileSync(process.execPath, ['--import', 'tsx', 'scripts/invent.mjs', '--task', f]),
    );
    assert.equal(result.variants.length, 4);
    assert.equal(result.engineeringSuggestions, 'gate');
    assert.equal(result.variants[0].builder.version,1);
    assert.deepEqual(result.variants[0].dimensions,preview.dimensions);
    assert.ok(result.variants[0].partInventory.length>=30);
    assert.match(result.approval,/geometry preview only/);
  } finally {
    fs.rmSync(d, {recursive: true, force: true});
  }
});
test('actual driven solids, blocked interpenetration, full contact sweep and false motion', async () => {
  for (const d of invent(task)) {
    const model = makeInvention('lock', d.cells, limit);
    const {craft, MECHANISM, stateSweep, contactTrajectory, mounts} = model;
    assert.ok(MECHANISM.parts >= 30);
    assert.deepEqual(MECHANISM.lint(), []);
    assert.deepEqual(craftGeometryProblems(craft, MECHANISM, stateSweep), []);
    assert.deepEqual(
      craftProblems(
        craft,
        craft.parts.map((p) => ({part: p.claim, claim: input, source: 'test'})),
      ),
      [],
    );
    assert.deepEqual(craftGeometryProblems(craft, MECHANISM, {}), [
      'export stateSweep to validate actual initial, intermediate and final geometry',
    ]);
    const verify = (fn) => verifyBlueprintContactTrajectory(contactTrajectory.work, 12, fn, craft.motion);
    assert.deepEqual(verify(model.pose).issues, []);
    const spec = model.motionSpec('vote', 12);
    const errors = await mechanicalProblems({
      register: {scenes: {vote: {mode: 'mechanism', constructionDetail: {parts: mounts}}}},
      timeline: {fps: 60, scenes: [{id: 'vote', from: 0, durationInFrames: 12}]},
      load: async () => [spec],
    });
    assert.deepEqual(errors, []);
    if (d.signature === 'gate') {
      assert.ok(verify(() => model.pose(0)).issues.length);
      assert.throws(() => model.check({...model.shares(0), 'c0-feed': 0.5}), /interference/);
      assert.equal(model.shares(0.3)['c0-feed'], 0);
      assert.equal(model.shares(0.6)['c0-lift'], 1);
    }
    if (d.signature === 'compact')
      assert.throws(() => model.check({...model.shares(0), 'c0-push-0': 0.03}), /unpowered/);
  }
  const cube = {id: 'base', at: [0, 0, 0], size: [1, 1, 1]};
  assert.throws(() => contactPort(cube, {...cube, at: [0, 0, 1.001]}), /contact/);
  assert.throws(() => checkEnvelopes([cube, {...cube, id: 'wrong', at: [0, 0, 0.99]}]), /interference/);
});

test('topic command requires a current inventor execution, creates loadable exact v3 model, rejects stale bindings and recipe', async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'invent-topic-'));
 try{
  const src=path.join(root,'src','projects','probe'),dst=path.join(root,'projects','probe','content');
  for(const dir of [src,dst,path.join(root,'.claude','agents')])fs.mkdirSync(dir,{recursive:true});
  fs.symlinkSync(path.resolve('src/lib'),path.join(root,'src','lib'),'dir');
  fs.copyFileSync('.claude/agents/mechanism-inventor.md',path.join(root,'.claude','agents','mechanism-inventor.md'));
  const write=(name,data)=>fs.writeFileSync(path.join(dst,name+'.json'),JSON.stringify(data));
  write('visual-register',register);write('production-scenes',{version:3,scenes:[scene]});write('script',script);
  write('scope-approval',{fixture:true});write('dossier',{verification:[{id:'minutes'}]});
  write('review-authors',{version:1,stages:{staging:['Synthetic test inventor']}});
  const run=()=>execFileSync(process.execPath,['--import',import.meta.resolve('tsx'),path.resolve('scripts/invent.mjs'),'--topic','probe','--scene','vote','--frames','12'],{cwd:root,stdio:'pipe'});
  assert.throws(run,/mechanism-invention.json/);
  const request=mechanismInventorRequest(root,'probe');
  const response={version:1,role:'mechanism-inventor',requestSha256:request.requestSha256,executionId:'fixture-run-v3',author:{id:'Synthetic test inventor',kind:'model',host:'test only'},status:'completed',blockers:[],scenes:[{id:scene.id,domain:scene.explanation.domain,invention:scene.invention}]};
  const adapter=path.join(root,'fixture-adapter.mjs');fs.writeFileSync(adapter,`import fs from 'node:fs';const r=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify({...${JSON.stringify(response)},requestSha256:r.requestSha256}));`);
  runMechanismInventor(root,'probe',process.execPath,[adapter]);
  const result=JSON.parse(run());assert.equal(result.frames,12);assert.equal(result.invention.signature,'gate');
  const inspect=()=>inspectCraftTrajectory(root,'probe',register,{scenes:[{id:'vote',durationInFrames:12}]});
  assert.deepEqual((await inspect()).issues,[]);
  assert.throws(run,/refusing to overwrite/);
  const plan=path.join(dst,'mechanisms','lock.craft.json');const planBytes=fs.readFileSync(plan),planJson=JSON.parse(planBytes);
  fs.writeFileSync(plan,JSON.stringify({...planJson,invention:{...planJson.invention,candidateSha256:'0'.repeat(64)}}));
  assert.match((await inspect()).issues.join(' '),/differs from the selected author recipe/);fs.writeFileSync(plan,planBytes);
  const copy=structuredClone(scene);copy.invention.candidates[0].builder.signature='reveal';write('production-scenes',{version:3,scenes:[copy]});
  assert.match((await inspect()).issues.join(' '),/differ from the actual author execution/);
  recordMechanismInventor(root,'probe',{...response,scenes:[{id:scene.id,domain:scene.explanation.domain,invention:copy.invention}]});
  assert.match((await inspect()).issues.join(' '),/differs from the selected author recipe/);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
