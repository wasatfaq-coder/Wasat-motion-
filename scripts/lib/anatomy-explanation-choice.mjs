const text=x=>typeof x==='string'&&x.trim().length>=8;
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const order=['literal','comparison','metaphor'];
const label={literal:'прямой показ',comparison:'сравнение',metaphor:'метафора'};
const decisions=new Set(['visible','misleading','needs-narration','not-applicable']);

function legacyExplanationChoiceProblems(scene){
 const plan=scene?.explanation;
 if(!text(plan?.question)||!text(plan?.why)||!order.includes(plan?.choice)||!plan.options||
    typeof plan.options!=='object'||Array.isArray(plan.options))
  return ['до постановки заполните вопрос, три варианта, выбор и его причину (explanation)'];
 const issues=[], seen=new Set(), viable=[];
 if(Object.keys(plan.options).some(k=>!order.includes(k)))issues.push('укажите ровно три подхода: literal, comparison, metaphor');
 for(const kind of order){
  const option=plan.options[kind];
  const fail=note=>issues.push(label[kind]+': '+note);
  if(!option||!text(option.idea)||!decisions.has(option.verdict)){
   fail('укажите отдельную идею и решение: видно без звука, вводит в заблуждение, нужна речь или подход неприменим');
   continue;
  }
  const signature=norm(option.idea);
  if(seen.has(signature))fail('этот вариант повторяет другую идею');
  seen.add(signature);
  if(option.verdict!=='visible'){
   if(!text(option.why))fail('объясните, почему вариант не подходит');
   continue;
  }
  const {action,result,newConcepts}=option;
  const distinct=Array.isArray(newConcepts)&&newConcepts.every(x=>typeof x==='string'&&norm(x))&&
    new Set(newConcepts.map(norm)).size===newConcepts.length;
  if(!text(action)||!text(result)||norm(action)===norm(result)||!distinct){
   fail('нужны видимое действие, отличный от него результат и список дополнительных понятий');
   continue;
  }
  if(kind==='metaphor'){
   const {mapping,limit}=option;
   if(!text(limit)||!Array.isArray(mapping)||!mapping.length||
     mapping.some(pair=>!text(pair?.image)||!text(pair?.meaning)||norm(pair.image)===norm(pair.meaning))||
     new Set(mapping.map(pair=>norm(pair.image))).size!==mapping.length){
    fail('укажите, какая деталь что означает и где аналогия перестаёт работать');
    continue;
   }
  }
  viable.push({kind,load:newConcepts.length,action,result});
 }
 const selected=viable.find(v=>v.kind===plan.choice);
 if(!selected){
  issues.push('выбранный вариант не объясняет действие и результат без озвучки');
  return issues;
 }
 // For the same question, prefer fewer invented or unfamiliar rules/objects.
 // Stable order breaks ties in favour of direct evidence.
 const winner=viable.reduce((best,v)=>v.load<best.load?v:best,viable[0]);
 if(winner.kind!==selected.kind)issues.push('выберите самый простой вариант без озвучки: '+label[winner.kind]);
 if(norm(selected.action)!==norm(scene?.action?.what)||norm(selected.result)!==norm(scene?.result))
  issues.push('видимые действие и результат выбранного варианта должны совпасть с постановочной карточкой');
 return issues;
}


// v3 is a planning rubric, not a measured artistic score or publication receipt.
// Safety gates cannot be outvoted by novelty; concept count is diagnostic only.
export const EXPLANATION_APPROACHES=Object.freeze(['literal','comparison','metaphor','mechanism','combined']);
export const EXPLANATION_DOMAINS=Object.freeze(['physical','visible','invisible','digital','abstract','psychological','social']);
export const EXPLANATION_CRITERIA=Object.freeze({
 clarity:3,factualAccuracy:4,causality:4,actionExpressiveness:2,originality:1,visualAppeal:1,
 animationPotential:2,attention:1,phoneReadability:3,anatomyStyle:2,cognitiveLoad:2,
});
const labelsV3={...label,mechanism:'вымышленный механизм',combined:'комбинированная постановка'};
const minimum={clarity:3,factualAccuracy:3,causality:3,phoneReadability:2,anatomyStyle:2};
const reasoning=x=>typeof x==='string'&&x.trim().length>=12&&norm(x).split(' ').filter(Boolean).length>=3&&
 !/^(?:todo|tbd|placeholder|fill later|заполнить|заглушка|потом|не знаю|нет данных)(?:$|\s)/iu.test(norm(x));
const id=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]*$/.test(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const noCameraOnly=x=>!/^(?:только камера|камера|ракурс|зум|титр|подпись|сдвиг камеры|смена крупности|смена ракурса|only camera|camera|zoom|pan |crop |caption)/iu.test(x.trim());
export function explanationAssessment(option){
 const a=option?.assessment,issues=[],keys=Object.keys(EXPLANATION_CRITERIA),reasons=new Set();
 if(!obj(a)||Object.keys(a).length!==keys.length||keys.some(k=>!Object.hasOwn(a,k)))
  return {issues:['оцените ровно одиннадцать критериев (assessment)'],total:null};
 let total=0;
 for(const k of keys){
  const row=a[k];
  if(!obj(row)||!Number.isInteger(row.score)||row.score<0||row.score>4||!reasoning(row.reason)){
   issues.push(k+': оценка 0–4 и отдельное обоснование обязательны');continue;
  }
  const signature=norm(row.reason);
  if(reasons.has(signature))issues.push(k+': повторное формальное обоснование оценки');
  reasons.add(signature);
  total+=row.score*EXPLANATION_CRITERIA[k];
 }
 return {issues,total:issues.length?null:total};
}
function validMapping(option){
 const {mapping,limit}=option;
 return reasoning(limit)&&Array.isArray(mapping)&&mapping.length>0&&
  mapping.every(pair=>text(pair?.image)&&text(pair?.meaning)&&norm(pair.image)!==norm(pair.meaning)&&norm(pair.image)!==norm(limit)&&norm(pair.meaning)!==norm(limit))&&
  new Set(mapping.map(pair=>norm(pair.image))).size===mapping.length;
}
function modernExplanationChoiceProblems(scene){
 const plan=scene?.explanation;
 if(!text(plan?.question)||!reasoning(plan?.why)||!EXPLANATION_APPROACHES.includes(plan?.choice)||!obj(plan.options))
  return ['до постановки заполните вопрос, пять вариантов, выбор и его причину (explanation)'];
 const issues=[],seen=new Set(),viable=[];
 if(!EXPLANATION_DOMAINS.includes(plan.domain))issues.push('укажите область объяснения: '+EXPLANATION_DOMAINS.join(', '));
 if(Object.keys(plan.options).length!==EXPLANATION_APPROACHES.length||EXPLANATION_APPROACHES.some(k=>!Object.hasOwn(plan.options,k)))
  issues.push('укажите ровно пять подходов: literal, comparison, metaphor, mechanism, combined');
 for(const kind of EXPLANATION_APPROACHES){
  const option=plan.options[kind],fail=note=>issues.push(labelsV3[kind]+': '+note);
  if(!obj(option)||!text(option.idea)||!decisions.has(option.verdict)){
   fail('укажите отдельную идею и решение: видно без звука, вводит в заблуждение, нужна речь или подход неприменим');continue;
  }
  const signature=norm(option.idea);
  if(seen.has(signature))fail('этот вариант повторяет другую идею');
  seen.add(signature);
  const {issues:assessmentIssues,total}=explanationAssessment(option);
  for(const problem of assessmentIssues)fail(problem);
  if(option.verdict!=='visible'){
   if(!reasoning(option.why))fail('объясните, почему вариант не подходит именно для этого вопроса');
   if(option.verdict==='misleading'&&option.assessment?.factualAccuracy?.score>=minimum.factualAccuracy)
    fail('вариант с искажением фактов не может иметь безопасную оценку достоверности');
   if(option.verdict==='needs-narration'&&option.assessment?.clarity?.score>=minimum.clarity&&option.assessment?.causality?.score>=minimum.causality)
    fail('если без речи смысл теряется, снизьте оценку понятности или причинности');
   continue;
  }
  const {action,result,newConcepts}=option;
  const distinct=Array.isArray(newConcepts)&&newConcepts.every(x=>typeof x==='string'&&norm(x))&&
   new Set(newConcepts.map(norm)).size===newConcepts.length;
  if(!text(action)||!text(result)||norm(action)===norm(result)||!distinct||!noCameraOnly(action)){
   fail('нужны видимое действие, отличный от него результат и список дополнительных понятий; камера и титр не считаются действием');continue;
  }
  // Combining approaches means both interpretations participate; a fourth
  // name alone is not a fifth possibility. Analogical combinations need limits.
  const combined=kind==='combined';
  if(combined&&(!Array.isArray(option.approaches)||option.approaches.length<2||new Set(option.approaches).size!==option.approaches.length||
   option.approaches.some(x=>x==='combined'||!EXPLANATION_APPROACHES.includes(x)))){
   fail('комбинированный подход требует двух или более разных составляющих (approaches)');continue;
  }
  const analogy=kind==='metaphor'||kind==='mechanism'||combined&&option.approaches.some(x=>x==='metaphor'||x==='mechanism');
  const usesMechanism=kind==='mechanism'||combined&&option.approaches.includes('mechanism');
  if(analogy&&!validMapping(option)){
   fail('укажите, какая деталь что означает и где аналогия перестаёт работать');continue;
  }
  if(usesMechanism&&!id(option.inventionId)){
   fail('укажите inventionId выбранной авторской конструкции');continue;
  }
  if(!usesMechanism&&option.inventionId!=null)fail('inventionId допустим только для подхода с механизмом');
  const unsafe=Object.entries(minimum).filter(([k,threshold])=>(option.assessment?.[k]?.score??-1)<threshold).map(([k])=>k);
  if(unsafe.length){fail('необходимая понятность, достоверность, причинность и визуальная пригодность не подтверждены: '+unsafe.join(', '));continue;}
  if(total!==null)viable.push({kind,total,action,result});
 }
 const selected=viable.find(v=>v.kind===plan.choice);
 if(!selected){issues.push('выбранный вариант не объясняет действие и результат без озвучки или не прошёл обязательные ограничения');return issues;}
 const best=Math.max(...viable.map(v=>v.total));
 if(selected.total!==best){
  const names=viable.filter(v=>v.total===best).map(v=>labelsV3[v.kind]);
  issues.push('выбранный подход уступает по обоснованной сумме критериев: '+names.join(', '));
 }
 // Equal scores have no automatic preference for literal or for a mechanism.
 // The authored choice reason and independent staging review decide ties.
 if(norm(selected.action)!==norm(scene?.action?.what)||norm(selected.result)!==norm(scene?.result))
  issues.push('видимые действие и результат выбранного варианта должны совпасть с постановочной карточкой');
 return issues;
}

export function explanationChoiceProblems(scene,{version=2}={}){
 if(version===2)return legacyExplanationChoiceProblems(scene);
 if(version===3)return modernExplanationChoiceProblems(scene);
 return ['неподдерживаемая версия отбора объяснения'];
}
