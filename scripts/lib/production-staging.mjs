import {actionPlanProblems} from './action-evidence.mjs';
import {explanationChoiceProblems} from './anatomy-explanation-choice.mjs';
import {mechanismInventionProblems,mechanismInventionDiversityProblems} from './mechanism-invention.mjs';
import {mechanismEvidenceProblems} from './mechanism-evidence.mjs';

const key=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]*$/.test(x);
const text=x=>typeof x==='string'&&x.trim().length>=8;
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const kinds=new Set(['reveal','assemble','transfer','transform','measure','actuate','compare']);
const reuseKinds=new Set(['carry','before-after','verification']);
const isCamera=a=>/^(?:only camera|camera|zoom|pan |crop |ракурс|зум|камера|сдвиг камеры|смена крупности|титр)/iu.test(a.trim());

// The only active pre-v3 topic in main may finish its already-reviewed plan.
// A new canonical topic cannot turn off the five-way gate by deleting markers
// or providing a lower-version manifest. Migrating claude-how opts it into v3.
const legacyActiveTopics=new Set(['claude-how']);
export const newExplanationTopic=slug=>typeof slug==='string'&&slug.length>0&&!legacyActiveTopics.has(slug);
export function productionStagingProblems(manifest,{scope,timeline,register,script,slug,explanationSelectionRequired=false}={}){
 const policy=register?.explanationSelection;
 const canonical=typeof slug==='string'&&slug.length>0;
 const requiresV3=policy?.version===3||manifest?.version===3||newExplanationTopic(slug);
 if(requiresV3&&canonical&&(policy?.required!==true||policy.version!==3))
  return ['новая тема требует explanationSelection.required = true и version = 3; отключение или понижение версии недопустимо'];
 if(requiresV3&&canonical&&register?.productionFlowVersion!==1)
  return ['новая тема требует сохранения обязательного productionFlowVersion = 1'];
 if(![1,2,3].includes(manifest?.version)||!Array.isArray(manifest.scenes)||!manifest.scenes.length)
  return ['пустой постановочный план: добавьте отдельные сцены в production-scenes.json'];
 if(requiresV3&&manifest.version!==3)
  return ['новая тема требует production-scenes.json версии 3 с отбором пяти подходов'];
 if(!requiresV3&&explanationSelectionRequired&&manifest.version!==2)
  return ['тема прежнего формата требует production-scenes.json версии 2 с отбором вариантов объяснения'];
 const issues=[],seen=new Set(),results=new Set(),firstUse=new Map(),approvedUnits=new Set(scope?.episode?.unitIds??[]),used=new Set();
 const actual=timeline?.scenes?.map(x=>x.id);
 const mappings=new Map(), actions=new Map();
 let last=null;
 for(const [index,c] of manifest.scenes.entries()){
  const id=c?.id??'сцена '+(index+1);
  const issue=msg=>issues.push(id+': '+msg);
  if(!key(c?.id)||seen.has(c.id))issue('нужен уникальный идентификатор сцены');
  if(actual&&actual[index]!==c?.id)issue('порядок и идентификаторы должны совпадать с таймлайном');
  if(!key(c?.unit)||(approvedUnits.size&&!approvedUnits.has(c.unit)))issue('привяжите сцену к согласованному смысловому шагу');
  else used.add(c.unit);
  if(!key(c?.hero)||!text(c?.heroDescription))issue('укажите главный предмет и его роль в объяснении');
  if(timeline&&register?.productionFlowVersion!==undefined&&c){
   const lines=Array.isArray(script?.scenes)?script.scenes.filter(s=>s?.id===id):[];
   if(lines.length!==1||lines[0].unit!==c.unit)
    issue('script.json must bind this scene to unit '+c.unit);
   const direction=register.eventDirection?.scenes?.[id];
   // The authored choice is not a traceable route if timing substitutes a
   // different format or a different invention behind the selected approach.
   if(manifest.version===3&&['mechanism','combined'].includes(c.explanation?.choice)){
    const selected=c.explanation.options?.[c.explanation.choice],show=direction?.presentation;
    if(show?.kind!==c.explanation.choice)issue('timed presentation must apply the selected mechanism or combined route');
    if(c.explanation.choice==='combined'&&(!Array.isArray(show?.approaches)||!Array.isArray(selected?.approaches)||
      JSON.stringify([...show.approaches].sort())!==JSON.stringify([...selected.approaches].sort())))
     issue('timed combined presentation must retain its selected constituent approaches');
    if(selected?.inventionId!=null&&show?.inventionId!==selected.inventionId)
     issue('timed presentation must retain the selected inventionId');
   }
   const events=Array.isArray(direction?.events)?direction.events:[];
   const beats=Array.isArray(direction?.referenceBeats)?direction.referenceBeats:[];
   const matching=events.filter(e=>e?.id&&norm(e.action)===norm(c.action?.what)&&norm(e.result)===norm(c.result)&&
    beats.some(b=>b?.kind==='change'&&b.event===e.id));
   if(matching.length!==1)issue('bind the staged action and result to one timed change event');
   const links=register.scenes?.[id]?.scopeResults??[];
   if(!Array.isArray(links)||links.some(link=>link?.unit!==c.unit||link?.event!==matching[0]?.id))
    issue('scopeResults must use the staged unit and its change event');
   const shot=timeline.scenes?.[index];
   if(shot)for(const message of actionPlanProblems(shot,direction))issue(message);
  }
  const prior=firstUse.get(c?.hero);
  if(prior&&(!c.reuse||c.reuse.from!==prior.id||!reuseKinds.has(c.reuse.kind)||!text(c.reuse.shows)))
   issue('повтор предмета «'+c.hero+'» требует явной связи с '+prior.id+' и нового видимого результата');
  if(!prior&&key(c?.hero))firstUse.set(c.hero,c);
  if(!text(c?.before)||!text(c?.action?.what)||!text(c?.result)||!kinds.has(c?.action?.kind)||
    (text(c?.action?.what)&&isCamera(c.action.what))||norm(c?.before)===norm(c?.result)||norm(c?.action?.what)===norm(c?.result))
   issue('опишите разные видимые состояния до и после и действие; смена ракурса или титра не считается');
  if(manifest.version>=2)for(const message of explanationChoiceProblems(c,{version:manifest.version}))issue(message);
  if(manifest.version===3)for(const message of mechanismInventionProblems(c,{register,scriptScene:Array.isArray(script?.scenes)?script.scenes.find(s=>s?.id===id):null}))issue(message);
  const sceneRecord=register?.scenes?.[id];
  if(sceneRecord)for(const message of mechanismEvidenceProblems(sceneRecord,c,{version:manifest.version,selectionVersion:policy?.version}))issue(message);
  // Detect copied staging even when the title, hero id and result were renamed.
  const signature=[c?.before,c?.action?.what,c?.witness].map(norm).join('|');
  if(actions.has(signature)&&!(prior&&c?.reuse))
   issue('повтор действия, начального состояния и контрольной детали из '+actions.get(signature)+'; укажите новое действие или явный возврат к предмету');
  else actions.set(signature,id);
  // Only an explicitly recurring metaphor shares a vocabulary, never unrelated images.
  const explanation=c?.explanation;
  const pairs=explanation?.options?.[explanation.choice]?.mapping;
  if(manifest.version>=2&&['metaphor','mechanism','combined'].includes(explanation?.choice)&&Array.isArray(pairs)&&key(c?.hero)){
   const terms=mappings.get(c.hero)??new Map();
   for(const pair of pairs){
    if(!text(pair?.image)||!text(pair?.meaning))continue;
    const image=norm(pair.image),meaning=norm(pair.meaning),previous=terms.get(image);
    if(previous&&previous.meaning!==meaning)
     issue('изменён смысл детали «'+pair.image+'» той же метафоры из '+previous.id+'; сохраните соответствие или разделите образы');
    else if(!previous)terms.set(image,{meaning,id});
   }
   mappings.set(c.hero,terms);
  }
  if(!text(c?.witness))issue('укажите деталь, по которой результат виден без озвучки');
  if(results.has(norm(c?.result))&&text(c?.result))issue('тот же результат уже показан: план-дубль не считается сценой');
  if(text(c?.result))results.add(norm(c.result));
  if(last&&(c?.handoff?.from!==last.id||!text(c?.handoff?.connects)))issue('укажите, что передаётся от предыдущей сцены');
  if(!last&&c?.handoff)issue('вход первой сцены не ссылается на будущий кадр');
  if(key(c?.id)){seen.add(c.id);last=c;}
 }
 if(manifest.version===3)issues.push(...mechanismInventionDiversityProblems(manifest.scenes));
 if(actual&&actual.length!==manifest.scenes.length)issues.push('не все сцены таймлайна имеют постановочную карточку');
 for(const id of approvedUnits)if(!used.has(id))issues.push('нет отдельной сцены для шага '+id);
 return issues;
}
