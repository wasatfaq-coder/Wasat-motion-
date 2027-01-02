#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {releaseScope} from './lib/topic-intake.mjs';
import {requireTopic} from './lib/topic.mjs';
import {productionStagingProblems} from './lib/production-staging.mjs';
import {explanationChoiceProblems,EXPLANATION_CRITERIA} from './lib/anatomy-explanation-choice.mjs';
import {sceneSourceId} from './lib/scene-source.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
if(process.argv.includes('--selftest')){
 const {assessment,physicalExplanation}=await import('./fixtures/explanation-v3.mjs');
 assert.equal(sceneSourceId('Scene01Face.tsx'),'scene-01');
 assert.equal(sceneSourceId('Scene-shared-error.tsx'),'shared-error');
 assert.equal(sceneSourceId('Scene-shared-error.bak.tsx'),null);
 assert.equal(sceneSourceId('../Scene-monocle.tsx'),null);
 const a={id:'open',unit:'first',hero:'shutter',heroDescription:'Заслонка закрывает рабочее окно',before:'Глаз скрыт за створкой',action:{kind:'reveal',what:'Заслонка сдвигается вниз'},result:'Глаз становится виден',witness:'Кромка створки и открытый глаз'};
 const b={id:'test',unit:'second',hero:'press',heroDescription:'Рычажный печатный пресс выдаёт жетоны',before:'Выходная направляющая пуста',action:{kind:'transfer',what:'Пресс выталкивает три жетона'},result:'Три слова стоят вместе вне пресса',witness:'Три жетона на направляющей',handoff:{from:'open',connects:'Проверяем похожую ошибку на словах'}};
 const trial={version:1,scenes:[a,b]};
 const opts={scope:{episode:{unitIds:['first','second']}},timeline:{scenes:[{id:'open'},{id:'test'}]}};
 const bad=(patch,re)=>assert.match(productionStagingProblems({version:1,scenes:[a,{...b,...patch}]},opts).join('; '),re);
 assert.deepEqual(productionStagingProblems(trial,opts),[]);
 assert.match(productionStagingProblems(null,opts).join(),/пустой/);
 bad({hero:a.hero},/повтор предмета/);
 bad({action:{kind:'compare',what:'Камера приближает тот же предмет'}},/смена ракурса/);
 bad({result:a.result},/план-дубль/);
 bad({result:b.before},/до и после/);
 bad({witness:''},/без озвучки/);
 bad({handoff:{from:'somewhere',connects:'Соединяем предметы'}},/предыдущей/);
 bad({unit:'first'},/нет отдельной сцены для шага second/);
 assert.match(productionStagingProblems({...trial,scenes:[a]},opts).join(),/не все сцены/);
 const kept={...b,hero:a.hero,reuse:{from:'open',kind:'verification',shows:'Створка возвращается для сверки с исходным видом'}};
 assert.deepEqual(productionStagingProblems({version:1,scenes:[a,kept]},opts),[]);
 assert.match(productionStagingProblems(trial,{...opts,explanationSelectionRequired:true}).join(),/версии 2/);
 const choice={
  question:'Почему глаз сначала не виден?',
  why:'Положение одной створки даёт ответ без новых правил.',
  choice:'literal',
  options:{
   literal:{idea:'Сдвинуть настоящую створку',verdict:'visible',action:a.action.what,result:a.result,newConcepts:[]},
   comparison:{idea:'Поставить два вида окна рядом',verdict:'visible',action:'Сопоставить открытое и закрытое окно',result:'Глаз виден только в открытом окне',newConcepts:[]},
   metaphor:{idea:'Заменить створку откидной крышкой',verdict:'visible',action:'Крышка коробки поворачивается',result:'Внутри коробки обнаруживается глаз',newConcepts:['петля коробки'],
    mapping:[{image:'Крышка от коробки',meaning:'Перекрывающая окно створка'}],limit:'Форма и ось коробки не объясняют устройство настоящей створки.'},
  },
 };
 const judge=({edit=()=>{},scene=a}={})=>{
  const explanation=structuredClone(choice);edit(explanation);
  return productionStagingProblems({version:2,scenes:[{...scene,explanation}]},{explanationSelectionRequired:true}).join('; ');
 };
 assert.equal(judge(),'');
 assert.match(judge({edit:p=>{delete p.options.comparison;}}),/сравнение/);
 assert.match(judge({edit:p=>{p.options.metaphor.idea=p.options.literal.idea;}}),/повторяет/);
 assert.match(judge({edit:p=>{delete p.options.metaphor.limit;}}),/аналогия перестаёт/);
 assert.match(judge({edit:p=>{p.options.metaphor.mapping.push({...p.options.metaphor.mapping[0]});}}),/деталь что означает/);
 assert.match(judge({edit:p=>{p.options.literal={...p.options.literal,verdict:'needs-narration',why:'Причину может сообщить только диктор.'};}}),/не объясняет.*без озвучки/);
 assert.match(judge({edit:p=>{p.choice='metaphor';}}),/совпасть с постановочной/);
 assert.match(judge({edit:p=>{p.choice='comparison';}}),/совпасть с постановочной/);
 assert.match(judge({scene:{...a,result:'Окно остаётся полностью закрытым'}}),/совпасть с постановочной/);
 assert.match(judge({edit:p=>{p.options.literal.verdict='misleading';}}),/почему вариант не подходит/);
 const m=choice.options.metaphor;
 const oldMetaphorScene={...a,action:{...a.action,what:m.action},result:m.result};
 const c=choice.options.comparison;
 // A previously authored metaphor with extra concepts or a comparison at equal
 // load is valid even while the direct demonstration is also viable.
 assert.equal(judge({scene:oldMetaphorScene,edit:p=>{p.choice='metaphor';p.options.metaphor.newConcepts.push('шарнир','рычаг');}}),'');
 assert.equal(judge({scene:{...a,action:{...a.action,what:c.action},result:c.result},edit:p=>{p.choice='comparison';}}),'');
 assert.equal(judge({scene:oldMetaphorScene,edit:p=>{
  p.choice='metaphor';
  p.options.literal={idea:'Показать невидимый объект напрямую',verdict:'not-applicable',why:'Настоящий процесс нельзя увидеть в этом масштабе.'};
  p.options.comparison={idea:'Сопоставить два одинаковых вида',verdict:'needs-narration',why:'Разница существует только в словах.'};
 }}),'');

 // New plans must prove a richer mechanism wins on observable explanatory
 // merit, rather than count unfamiliar concepts; legacy cards retain authored choice.
 const richer={idea:'Показать порог через поршень и заслонку',verdict:'visible',
  action:'Поршень передаёт накопленное усилие',result:'Через заслонку освобождается жетон',
  newConcepts:['поршень','заслонка','жетон'],assessment:assessment(4),
  mapping:[{image:'Заслонка станка',meaning:'Условие достижения порога'}],limit:'В исходном процессе физического поршня и заслонки нет.',inventionId:'threshold-valve'};
 const comparisonCard={...a,action:{kind:'actuate',what:richer.action},result:richer.result};
 const modern=physicalExplanation(a).explanation;
 modern.domain='abstract';modern.choice='mechanism';modern.why='Механизм показывает причину, появление порога и момент срабатывания.';
 modern.options.literal.assessment=assessment(3);
 modern.options.mechanism=richer;
 const choiceCheck=(edit=()=>{})=>{
  const explanation=structuredClone(modern);edit(explanation);
  return explanationChoiceProblems({...comparisonCard,explanation},{version:3}).join('; ');
 };
 assert.equal(Object.keys(EXPLANATION_CRITERIA).length,11);
 assert.equal(choiceCheck(),'');
 assert.match(choiceCheck(p=>{delete p.options.combined;}),/пять подходов/);
 assert.match(choiceCheck(p=>{delete p.options.mechanism.assessment.causality;}),/одиннадцать/);
 assert.match(choiceCheck(p=>{p.options.mechanism.assessment.causality.score=99;}),/0–4/);
 assert.match(choiceCheck(p=>{p.options.mechanism.assessment.factualAccuracy.score=2;}),/необходимая.*достоверность/);
 assert.match(choiceCheck(p=>{p.options.mechanism.assessment.phoneReadability.score=1;}),/phoneReadability/);
 assert.match(choiceCheck(p=>{p.options.mechanism.assessment.causality.reason=p.options.mechanism.assessment.clarity.reason;}),/формальное обоснование/);
 assert.match(choiceCheck(p=>{p.options.mechanism.assessment.causality.reason='TODO please fill the reason later';}),/отдельное обоснование/);
 assert.match(choiceCheck(p=>{p.options.metaphor.assessment.factualAccuracy.score=4;}),/искажением фактов/);
 assert.match(choiceCheck(p=>{p.options.mechanism.action='Камера просто приближает цилиндр';}),/камера и титр/);
 assert.match(choiceCheck(p=>{delete p.options.mechanism.inventionId;}),/inventionId/);
 assert.match(choiceCheck(p=>{delete p.options.mechanism.limit;}),/аналогия перестаёт/);
 assert.match(choiceCheck(p=>{p.choice='literal';}),/уступает по обоснованной сумме/);
 assert.equal(choiceCheck(p=>{p.options.literal.assessment=assessment(4);}), ''); // no direct-first tie
 assert.equal(choiceCheck(p=>{p.options.mechanism.newConcepts.push('рабочий порог','опора штока','крепление заслонки');}), '');
 assert.equal(choiceCheck(p=>{p.choice='combined';p.options.combined={...structuredClone(richer),idea:'Показать физический порог и исходное численное свидетельство рядом',approaches:['literal','mechanism']};}), '');
 assert.match(choiceCheck(p=>{p.choice='combined';p.options.combined={...structuredClone(richer),idea:'Показать старый механизм под другим углом',approaches:['mechanism','mechanism']};}),/двух или более разных/);
 assert.match(choiceCheck(p=>{p.domain='guess';}),/область объяснения/);
 const fresh={version:3,scenes:[{...a,...physicalExplanation(a)}]};
 const currentRegister={productionFlowVersion:1,explanationSelection:{required:true,version:3},mechanismInvention:{required:true,version:1}};
 const freshOpts={slug:'new-visible-topic',register:currentRegister};
 assert.deepEqual(productionStagingProblems(fresh,freshOpts),[]);
 assert.match(productionStagingProblems({...fresh,version:2},freshOpts).join(),/версии 3/);
 assert.match(productionStagingProblems({...fresh,version:2},{...freshOpts,register:{}}).join(),/понижение версии/);
 assert.match(productionStagingProblems({...fresh,version:2},{...freshOpts,register:{explanationSelection:{required:true,version:2}}}).join(),/понижение версии/);
 assert.match(productionStagingProblems(fresh,{...freshOpts,register:{...currentRegister,productionFlowVersion:undefined}}).join(),/productionFlowVersion/);
 // The baseline active topic keeps legacy v2 validation, not a bypass for new topics.
 assert.deepEqual(productionStagingProblems({version:2,scenes:[{...a,explanation:choice}]},{slug:'claude-how',register:{explanationSelection:{required:true}},explanationSelectionRequired:true}),[]);
 console.log('Production scenes: legacy cards, mandatory five-way rubric, original/combined mechanisms, safety gates, duplicate/placeholder and downgrade regressions pass.');
}else{
 const t=requireTopic('stage:check');
 const load=p=>fs.existsSync(p)?read(p):null;
 const scope=releaseScope(load(path.join(t.content,'scope-approval.json')),{slug:t.slug});
 const timeline=process.argv.includes('--timeline-check')?read(t.timeline):undefined;
 const register=load(path.join(t.content,'visual-register.json'));
 const manifest=load(path.join(t.content,'production-scenes.json'));
 const result=productionStagingProblems(manifest,{
  scope,timeline,register,slug:t.slug,script:load(path.join(t.content,'script.json')),explanationSelectionRequired:register?.explanationSelection?.required===true});
 if(!result.length){
  const {verifyMechanismInventionStage,verifyInventionCraftBindings}=await import('./lib/mechanism-invention-role.mjs');
  try{
   verifyMechanismInventionStage(process.cwd(),t.slug,register,manifest);
   if(timeline)verifyInventionCraftBindings(process.cwd(),t.slug,register,manifest);
  }
  catch(e){result.push('Mechanism Inventor: '+e.message);}
 }
 if(register?.modelingStack!==undefined){
  const {modelingEvidenceProblems}=await import('./lib/modeling-evidence.mjs');
  result.push(...await modelingEvidenceProblems({register,timeline,manifest:load(path.join(t.content,'production-scenes.json')),slug:t.slug}));
 }
 if(timeline && (register?.productionFlowVersion!==undefined || register?.kinematics?.required===true)){
  const {mechanicalProblems}=await import('./lib/mechanical-joints.mjs');
  result.push(...await mechanicalProblems({register,timeline,slug:t.slug,manifest:load(path.join(t.content,'production-scenes.json'))}));
 }
 {
  const {validateSchematicHonesty}=await import('./lib/craft-gate.mjs');
  // During staging the model can still be planned. The timed check needs its file.
  const modelExists = file => {
   try {
    const dir=fs.realpathSync(path.resolve('src','projects',t.slug));
    const model=fs.realpathSync(path.resolve(dir,file));
    return model.startsWith(dir+path.sep) && fs.statSync(model).isFile();
   } catch { return false; }
  };
  result.push(...validateSchematicHonesty(register,{manifest:load(path.join(t.content,'production-scenes.json')),
    modelExists:timeline && register?.productionFlowVersion!==undefined ? modelExists : null}));
 }
 if(timeline && register?.extendedQA?.required===true){
  try{
   const {checkEventTargets,checkInventory}=await import('./lib/event-board.mjs');
   const {readSceneReferences}=await import('./lib/review-pack.mjs');
   checkInventory(timeline,read(path.join(t.content,'script.json')));
   checkEventTargets(timeline,read(path.join(t.content,'directing-plan.json')),register,
     readSceneReferences(t.content,timeline,path.resolve('styles/anatomy/refs')));
  }catch(e){result.push('event coverage: '+e.message);}
 }
 if(result.length){console.error(result.join('\n'));process.exit(1);}
 console.log('Production scene plan passed its structural checks. Pixels, narration and independent visual approval are separate.');
}
