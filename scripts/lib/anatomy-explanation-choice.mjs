const text=x=>typeof x==='string'&&x.trim().length>=8;
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const order=['literal','comparison','metaphor'];
const label={literal:'прямой показ',comparison:'сравнение',metaphor:'метафора'};
const decisions=new Set(['visible','misleading','needs-narration','not-applicable']);

export function explanationChoiceProblems(scene){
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
