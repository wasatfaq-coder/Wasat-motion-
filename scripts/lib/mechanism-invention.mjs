import {generatedDesignFor} from './mechanism-inventor.mjs';
// Editorial/engineering specification gate. It rejects missing, circular,
// unsupported, or repeated declarations; it is NOT a physics solver or a
// semantic judge. The existing blueprint/kinematics/independent media gates
// still decide physical realization and whether a viewer actually understood.
const hiddenDomains = new Set(['invisible','digital','abstract','psychological','social']);
const domains = new Set([...hiddenDomains,'physical','visible']);
const isKey = x => typeof x === 'string' && /^[a-z][a-z0-9-]*$/.test(x);
const refKey = x => typeof x === 'string' && x.trim()===x && x.length>0 && x.length<=200;
const canonical = x => String(x ?? '').normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const isText = x => typeof x === 'string' && canonical(x).length >= 12 && !/^(?:todo|tbd|placeholder|n a|not applicable|заполнить|заглушка|потом|не знаю|нет данных)(?:\b|$)/iu.test(canonical(x));
const isList = x => Array.isArray(x) && x.length > 0 && x.every(isText) && new Set(x.map(canonical)).size === x.length;
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const row = x => Array.isArray(x) ? x : [];
const distinctText = (a,b) => isText(a) && isText(b) && canonical(a) !== canonical(b);
const noCamera = x => !/^(?:camera|zoom|pan |crop |ракурс|зум|камера|сдвиг камеры|смена крупности|титр|подпись|caption)/iu.test(String(x??'').trim());
export const selectedUsesMechanism = explanation => explanation?.choice === 'mechanism' ||
  (explanation?.choice === 'combined' && row(explanation?.options?.combined?.approaches).includes('mechanism'));

// Physical design strategy is deliberately open-vocabulary. The signature
// excludes names, colors, size and output appearance: cosmetic variants cannot
// count as separate invention principles. A reviewer still catches paraphrases.
function strategySignature(c) {
  const s=c?.strategy;
  if(!obj(s)||!['driver','transmission','control'].every(k=>isKey(s[k])))return null;
  return [s.driver,s.transmission,s.control].join('|');
}
function candidateProblems(c,{sourceClaims}={}) {
  const problems=[];
  const add=message=>problems.push(message);
  if(!obj(c))return ['candidate must be an object'];
  if(!isKey(c.id)||!isText(c.title)||!isText(c.principle)||!strategySignature(c))add('name a distinct physical principle and its driver, transmission and control keys');
  if(!['plausible','rejected'].includes(c.verdict)||!isText(c.verdictReason))add('evaluate the principle with a concrete verdict and reason');
  for(const field of ['input','process','output','limit','misread','guard','physicalCheck','motionSource','proportions'])
    if(!isText(c[field]))add('describe '+field+' concretely');
  const distinctFields=['input','process','output','limit','misread','guard','physicalCheck','motionSource','proportions'].map(k=>canonical(c[k]));
  if(new Set(distinctFields.filter(Boolean)).size!==distinctFields.filter(Boolean).length)add('repeated placeholder text cannot substitute for separate design facts');
  if(!isList(c.conditions))add('declare distinct operating conditions');
  if(!distinctText(c.input,c.output)||!distinctText(c.process,c.output)||!distinctText(c.limit,c.guard))add('input, action, result and analogy guard must not be copies');
  if(!obj(c.dimensions)||!['width','height','depth'].every(k=>typeof c.dimensions[k]==='number'&&Number.isFinite(c.dimensions[k])&&c.dimensions[k]>0)||!['mm','cm','m','kit-unit'].includes(c.dimensions.unit))add('declare positive overall dimensions and a common unit');
  const parts=new Map(),meanings=new Set(),purposes=new Set();
  for(const p of row(c.parts)){
    if(!obj(p)||!isKey(p.id)||p.id==='ground'||parts.has(p.id)){add('duplicate or invalid part id');continue;}
    parts.set(p.id,p);
    if(!['structure','semantic'].includes(p.role)||!isKey(p.mount)||!isText(p.purpose)||!isText(p.connection))add(p.id+': role, actual mount, connection and purpose required');
    if(p.role==='semantic'){
      if(!isText(p.meaning)||canonical(p.meaning)===canonical(p.purpose)||!refKey(p.claim))add(p.id+': distinct meaning with sourced claim id required');
      if(sourceClaims instanceof Set&&!sourceClaims.has(p.claim))add(p.id+': source claim not cited for this scene: '+p.claim);
      if(purposes.has(canonical(p.purpose))||meanings.has(canonical(p.meaning)))add(p.id+': repeated semantic meaning/purpose, not a new working detail');
      purposes.add(canonical(p.purpose));meanings.add(canonical(p.meaning));
    }else if(p.claim!==undefined||p.meaning!==undefined)add(p.id+': structural support cannot pretend to encode an undeclared meaning');
  }
  if(parts.size<2||![...parts.values()].some(p=>p.role==='semantic'))add('need a foundation and at least one meaningful working part');
  if([...parts.values()].filter(p=>p.mount==='ground'&&p.role==='structure').length!==1||[...parts.values()].filter(p=>p.mount==='ground').length!==1)add('one structural foundation on the ground is mandatory');
  for(const [id,p] of parts){
    const seen=new Set([id]);let next=p.mount;
    while(next!=='ground'){
      if(seen.has(next)){add(id+': circular support chain');break;}
      if(!parts.has(next)){add(id+': unattached part or unknown mount '+next);break;}
      seen.add(next);next=parts.get(next).mount;
    }
  }
  const steps=new Map(),usedParts=new Set(),actionSignatures=new Set(),transferSignatures=new Set();
  for(const [i,s] of row(c.steps).entries()){
    if(!obj(s)||!isKey(s.id)||s.id==='input'||steps.has(s.id)){add('invalid/duplicate motion step id');continue;}
    if(!parts.has(s.part)||parts.get(s.part)?.mount==='ground')add(s.id+': motion must use an existing non-grounded part');
    if(!isKey(s.verb)||!isText(s.action)||!noCamera(s.action)||!distinctText(s.before,s.after)||!distinctText(s.action,s.after)||!isText(s.transfer))add(s.id+': actual movement, distinct before/after and physical transmission required');
    if((i===0&&s.cause!=='input')||(i>0&&!steps.has(s.cause)))add(s.id+': action must follow the input or an already performed causal step');
    const signature=[s.part,s.verb,canonical(s.before),canonical(s.after)].join('|');
    if(actionSignatures.has(signature))add(s.id+': repeated movement without new result');
    const transmission=canonical(s.transfer);
    if(transmission&&transferSignatures.has(transmission))add(s.id+': repeated transmission text is not a distinct causal connection');
    transferSignatures.add(transmission);actionSignatures.add(signature);usedParts.add(s.part);steps.set(s.id,s);
  }
  if(steps.size<2)add('show at least an input-actuation step and its result step');
  const witness=steps.get(c.outputWitness);
  if(!witness||witness!==[...steps.values()].at(-1)||canonical(witness.after)!==canonical(c.output))add('link the last visible action/result to the actual output');
  // Every explanatory step belongs to the causal chain ending in the observed result.
  // Secondary cosmetic motion belongs in directing-plan, not in this mechanism proof.
  const chain=new Set();let next=c.outputWitness;
  while(steps.has(next)&&!chain.has(next)){chain.add(next);next=steps.get(next).cause;}
  if(next!=='input'||chain.size!==steps.size)add('every declared causal step must contribute to the output, not merely move nearby');
  // Static semantic parts (e.g. scale, gauge, detector) can be justified by the
  // motion they constrain. They need a working step link even when static.
  for(const p of parts.values())if(p.role==='semantic'&&!usedParts.has(p.id)&&!steps.has(p.witnessStep))add(p.id+': semantic detail must act or witness an identified working step');
  return problems;
}

export function mechanismInventionProblems(scene,{register,scriptScene}={}) {
  const p=scene?.invention,ex=scene?.explanation;
  if(!obj(p)||p.version!==1||!['required','not-applicable'].includes(p.applicability)||!isText(p.reason)||!isText(p.question)||canonical(p.question)!==canonical(ex?.question))return ['invention: record applicability, concrete reason and the same viewer question before choosing a presentation'];
  const problems=[];const add=x=>problems.push('invention: '+x);
  if(!domains.has(ex?.domain))add('a recognized explanatory domain is required');
  if(register?.scenes?.[scene.id]?.mode==='mechanism'&&!selectedUsesMechanism(ex))add('a registered fictional mechanism cannot be hidden behind another chosen explanatory approach');
  const mechanismViable=ex?.options?.mechanism?.verdict==='visible';
  const combinedUsesMechanism=ex?.options?.combined?.verdict==='visible'&&row(ex.options.combined.approaches).includes('mechanism');
  if(p.applicability==='not-applicable'){
    if(hiddenDomains.has(ex?.domain)||mechanismViable||combinedUsesMechanism||selectedUsesMechanism(ex))add('invisible/digital/abstract/psychological/social tasks and viable mechanism options must consider actual inventions');
    if(!Array.isArray(p.candidates)||p.candidates.length||p.selectedCandidateId!==null)add('not-applicable must explicitly contain no candidates and null selection');
    return problems;
  }
  const candidates=row(p.candidates),ids=new Set(),strategies=new Set(),principles=new Set(),titles=new Set(),builderFamilies=new Set();
  if(candidates.length<3||candidates.length>5)add('compare 3–5 fundamentally different working principles');
  const sourceClaims=Array.isArray(scriptScene?.source)?new Set(scriptScene.source):undefined;
  for(const c of candidates){
    const tag=String(c?.id??'unknown candidate')+': ';
    if(ids.has(c?.id))add(tag+'duplicate candidate id');ids.add(c?.id);
    const signature=strategySignature(c);
    if(signature&&strategies.has(signature))add(tag+'identical driver/transmission/control; cosmetic variants do not count');if(signature)strategies.add(signature);
    for(const [value,seen,what] of [[canonical(c?.principle),principles,'principle'],[canonical(c?.title),titles,'title']]){
      if(value&&seen.has(value))add(tag+'duplicate '+what);seen.add(value);
    }
    for(const error of candidateProblems(c,{sourceClaims}))add(tag+error);
    if(c?.builder!==undefined)try{
      const recipe=generatedDesignFor(c,p.question);
      if(builderFamilies.has(recipe.signature))add(tag+'same generated physical family sequence does not count as a different principle');
      builderFamilies.add(recipe.signature);
    }catch(error){add(tag+error.message);}
  }
  const viable=candidates.filter(c=>c?.verdict==='plausible');
  const selected=viable.find(c=>c.id===p.selectedCandidateId);
  if(!isText(p.selectionReason)||((viable.length||mechanismViable||combinedUsesMechanism)&&!selected)||(!viable.length&&p.selectedCandidateId!==null))add('identify the best plausible candidate and explain the choice/rejection; use null only if all were genuinely rejected');
  if(mechanismViable&&ex.options.mechanism.inventionId!==p.selectedCandidateId)add('visible mechanism option must reference the selected candidate');
  if(combinedUsesMechanism&&ex.options.combined.inventionId!==p.selectedCandidateId)add('combined option must reference the selected candidate');
  if(selectedUsesMechanism(ex)&&!selected)add('do not use a rejected or missing mechanism');
  if(selected){
    const needed=row(selected.parts).filter(p=>p.role==='semantic');
    for(const [which,used] of [['mechanism',mechanismViable],['combined',combinedUsesMechanism]])if(used){
      const option=ex.options[which],mapping=row(option.mapping);
      if(needed.some(part=>!mapping.some(m=>(m.partId===part.id||m.image===part.id)&&canonical(m.meaning)===canonical(part.meaning))))add(which+': visible mapping omits or changes a semantic part of the selected invention');
      const visibleAction=which==='combined'?(option.mechanismAction??option.action):option.action;
      const visibleResult=which==='combined'?(option.mechanismResult??option.result):option.result;
      if(!row(selected.steps).some(s=>canonical(s.action)===canonical(visibleAction))||canonical(selected.output)!==canonical(visibleResult))add(which+': visible action and result must match the selected causal sequence and output');
      const limit=which==='combined'?(option.mechanismLimit??option.limit):option.limit;
      if(canonical(limit)!==canonical(selected.limit))add(which+': the selected analogy limit must survive in the visual option');
    }
  }
  if(selectedUsesMechanism(ex)&&selected&&register){
    const sc=register.scenes?.[scene.id];
    if(!sc||sc.mode!=='mechanism'||sc.mechanism!==selected.id)add('registered scene must use the exact selected invention ID');
    const card=register.mechanisms?.[selected.id];
    if(!obj(card)||!Array.isArray(card.parts))add('selected invention needs a matching registered mechanism card');
    else if(canonical(card.simplifies)!==canonical(selected.limit)||!isText(card.misread))add('registered mechanism card lost the selected analogy limit or risk');
    if(Array.isArray(card?.parts)&&card.parts.some(p=>!row(selected.parts).some(part=>part.role==='semantic'&&part.id===p.part)))add('registered mechanism card adds a semantic part absent from selected author design');
    if(Array.isArray(card?.parts))for(const part of row(selected.parts).filter(p=>p.role==='semantic')){
      const registered=card.parts.find(p=>p.part===part.id);
      if(!registered||registered.source!==part.claim||canonical(registered.claim)!==canonical(part.meaning))add(part.id+': selected semantic part and source claim must survive in the registered mechanism card');
    }
  }
  return [...new Set(problems)];
}

// Check cross-scene recurrence of a physical principle, allowing a deliberate
// recurring mechanism only when the production-staging gate already has an
// explicit reuse bridge and each new action/result differs.
function constructionSignature(c){
  const strategy=strategySignature(c);
  if(!strategy)return null;
  const parts=row(c.parts).filter(obj),root=parts.find(p=>p?.mount==='ground');
  function branch(part,visited){
    if(!part||visited.has(part.id))return '?';
    const next=new Set([...visited,part.id]);
    return [part.role,parts.filter(p=>p.mount===part.id).map(p=>branch(p,next)).sort()];
  }
  return (c.builder?.signature?'generated:'+c.builder.signature:strategy)+'|'+JSON.stringify(branch(root,new Set()));
}
export function mechanismInventionDiversityProblems(scenes){
  const seen=new Map(),ids=new Map(),issues=[];
  for(const s of row(scenes)){
    if(!selectedUsesMechanism(s?.explanation))continue;
    const c=row(s.invention?.candidates).find(c=>c?.id===s.invention?.selectedCandidateId);
    if(!c)continue;
    const stamp=constructionSignature(c);
    if(!stamp)continue;
    const previous=ids.get(c.id)??seen.get(stamp);
    if(previous){
      const repeat=previous.c.id===c.id&&previous.s.hero===s.hero&&constructionSignature(previous.c)===stamp&&s.reuse?.from===previous.s.id&&isText(s.reuse?.shows)&&distinctText(previous.s.result,s.result)&&distinctText(previous.s.action?.what,s.action?.what);
      if(!repeat)issues.push(s.id+': invention: repeated selected physical construction from '+previous.s.id+' without explicit same-device continuity and new cause/result');
    }else{seen.set(stamp,{c,s});ids.set(c.id,{c,s});}
  }
  return issues;
}
