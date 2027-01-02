import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {inspectProductionPilot} from './production-pilot-media.mjs';
import {inspectAnatomyAnimaticDraft,orderedAnimaticMediaProblems,animaticReceiptMatchesMedia} from './anatomy-animatic-media.mjs';
import {checkAnatomyAnimatic} from './anatomy-animatic.mjs';
import {checkConstructionDetailPlan} from './anatomy-construction-detail.mjs';
import {anatomyReleaseProofProblems,anatomyReleaseSpeechProblems} from './anatomy-release-proof.mjs';
import {checkReferenceFidelity} from './reference-fidelity.mjs';
import {releaseSourceProblems} from './release-inputs.mjs';
import {productionStagingProblems} from './production-staging.mjs';
import {releaseScope,scopeCoverageProblems,fingerprint,slugPattern} from './topic-intake.mjs';
import {digestFile} from './frame-determinism.mjs';
import {verifyMechanismInventionStage,verifyInventionCraftBindings} from './mechanism-invention-role.mjs';
import {verifyStageRoleReviews} from './independent-role-review.mjs';
import {checkEventTargets,checkInventory} from './event-board.mjs';
import {hasEventPartitions} from './event-partitions.mjs';
import {readSceneReferences} from './review-pack.mjs';

const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const insist=(ok,message)=>{if(!ok)throw new Error(message);};
const noProblems=list=>insist(list.length===0,list.join('\n'));
export const productionFlowPolicy=reg=>reg?.productionFlowVersion!==undefined;
export const orderedFinalChecks={
  frameDeterminism:'frame determinism',defectEvidence:'defect evidence',phoneAudioReview:'phone speaker mix',
};
const requiredPolicies=['productionPilot',...Object.keys(orderedFinalChecks)];

export const stageInfo = {
  scope: ['Редактор + владелец темы','scope-approval.json','Подтвердить площадку, длительность и смысловые шаги через intake.'],
  sources: ['Фактчекер','dossier.json, script.json','Связать тезис и реплики с проверенными источниками и точными местами в них.'],
  staging: ['Mechanism Inventor + постановщик + инженер','mechanism-invention.json, production-scenes.json, visual-register.json','Сравнить пять подходов, сохранить реальные проектные варианты, определить предмет, опоры и действие.'],
  timing: ['Режиссёр озвучки + монтажёр','script.json, публичные файлы озвучки, transcripts/, timeline.json','Сверить речь с реальными файлами, собрать таймлайн, привязать каждую реплику к действию.'],
  pilot: ['Постановщик сложной сцены + инженер','out/SLUG/pilot.mp4, reviews/production-preflight.json','Отрендерить и проверить короткую сложную сцену: читаемость, причинность, геометрию и реальные затраты.'],
  animatic: ['Независимый рецензент аниматика','out/SLUG/animatic.mp4, reviews/anatomy-animatic.json','Посмотреть точный черновик сначала без звука, потом с финальной репликой в её интервале, выдать review:animatic.'],
  appearance: ['Художник + независимый рецензент','reviews/appearance-frames/, reviews/appearance.json','Сверить 360×640 кадры с реальными предметами и эталоном Anatomy через stage:appearance.'],
  master: ['Монтажёр + независимые финальные рецензенты','out/SLUG/final.mp4, out/SLUG/master-report.json','Запустить master; устранить замечания одной партией, независимо проверить точную версию, подтвердить master --verify-existing.'],
  handoff: ['Выпускающий редактор','out/SLUG/final.mp4','Проверить актуальный мастер через verify:handoff; выдавать только этот файл.'],
};
export function stageResult(id,status,detail){
  const [owner,input,next]=stageInfo[id];
  return {id,status,owner,input,next,...(detail===undefined?{}:{detail})};
}
export function productionPaths(root,slug){
  insist(slugPattern.test(slug??''),'use --topic SLUG (a canonical topic slug)');
  const content=path.resolve(root,'projects',slug,'content'),out=path.resolve(root,'out',slug);
  return {slug,content,out,timeline:path.resolve(root,'src','projects',slug,'data','timeline.json'),
    pilot:path.join(out,'pilot.mp4'),animatic:path.join(out,'animatic.mp4'),
    record:name=>path.join(content,'reviews',name+'.json')};
}

// Read-only. No receipt is created by a status lookup, and later validators are not run while a predecessor is blocked.
export function inspectProductionReadiness(root,slug){
  const p=productionPaths(root,slug), register=read(path.join(p.content,'visual-register.json'));
  const strict=productionFlowPolicy(register), stages=[], roleProof=[];
  let script, dossier, scope, receipt, timeline, cards, pilotProof, animaticProof;
  const readContent=name=>read(path.join(p.content,name+'.json'));
  const validate=(id,fn)=>{
    try{fn();stages.push(stageResult(id,'pass'));}
    catch(error){stages.push(stageResult(id,'blocked',error.message));return false;}
    return true;
  };
  if(!validate('scope',()=>{
    insist(!strict||register.productionFlowVersion===1,'unsupported production workflow version');
    if(register.scopePolicyVersion===1||strict||fs.existsSync(path.join(p.content,'scope-approval.json'))){
      receipt=readContent('scope-approval');scope=releaseScope(receipt,{slug});
    }else throw new Error('legacy topic has no verified scope; status cannot mark it complete automatically');
  }))return {stages,strict};
  if(!validate('sources',()=>{
    script=readContent('script');
    const ids=script?.scenes?.map(scene=>scene?.id)??[];
    insist(ids.length&&ids.every(id=>typeof id==='string'&&id.trim())&&new Set(ids).size===ids.length,'write a script with nonempty unique scene IDs');
    dossier=readContent('dossier');
    noProblems(releaseSourceProblems(register,ids,script,dossier,{scope,mechanismCards:false}));
    if(strict)roleProof.push(...verifyStageRoleReviews(root,slug,'sources'));
  }))return {stages,strict};
  if(!validate('staging',()=>{
    cards=readContent('production-scenes');
    insist(!strict||register.explanationSelection?.required===true&&register.referenceFidelity?.required===true,
      'new topics must keep explanation selection and reference fidelity enabled');
    noProblems(productionStagingProblems(cards,{scope,register,script,slug,explanationSelectionRequired:register.explanationSelection?.required===true}));
    const inventionProof=verifyMechanismInventionStage(root,slug,register,cards);
    if(inventionProof)roleProof.push({role:'mechanism-inventor',stage:'invention',...inventionProof});
    const ids=script.scenes.map(s=>s.id);
    insist(cards.scenes.length===ids.length&&cards.scenes.every((s,i)=>s.id===ids[i]),
      'staging cards and authored script need the same ordered scenes');
    const errors=[];
    checkReferenceFidelity(register,(_,msg)=>errors.push(msg));noProblems(errors);
    noProblems(releaseSourceProblems(register,ids,script,dossier,{scope}));
    if(strict)roleProof.push(...verifyStageRoleReviews(root,slug,'staging'));
    insist(new Set(roleProof.map(p=>p.executionId)).size===roleProof.length,'role authoring and reviews must have distinct execution IDs');
  }))return {stages,strict};
  if(!validate('timing',()=>{
    timeline=read(p.timeline);releaseScope(receipt,{slug,timeline});
    const ids=cards.scenes.map(s=>s.id);
    insist(timeline.scenes.length===ids.length&&timeline.scenes.every((s,i)=>s.id===ids[i]),'timeline order must match the authored scene order');
    if(strict)noProblems(requiredPolicies.flatMap(key=>register[key]?.required===true&&register[key]?.version===1
      ? [] : ['new ordered topics require '+key+'.required = true and version = 1']));
    noProblems(anatomyReleaseProofProblems(register,timeline));
    noProblems(scopeCoverageProblems(scope,register,timeline));
    noProblems(productionStagingProblems(cards,{scope,timeline,register,script,slug,explanationSelectionRequired:register.explanationSelection?.required===true}));
    verifyInventionCraftBindings(root,slug,register,cards);
    noProblems(anatomyReleaseSpeechProblems(register,timeline,script,readContent('timing')?.spokenNumbers));
    const details=[];checkConstructionDetailPlan(register,timeline,(_,msg)=>details.push(msg));noProblems(details);
    const voice=spawnSync(process.execPath,['scripts/vo-check.mjs','--topic',slug,'--timeline',p.timeline,'--quiet'],
      {cwd:root,encoding:'utf8',timeout:120_000,maxBuffer:2**21});
    insist(voice.status===0,[voice.stdout,voice.stderr,voice.error?.message].filter(Boolean).join('\n').trim()||'voice verification did not pass');
    if(strict){
      const plan=readContent('directing-plan');
      const multi=hasEventPartitions(plan)||timeline.scenes.some(s=>(register.eventDirection?.scenes?.[s.id]?.events?.length??0)>1);
      if(multi||register.extendedQA?.required===true){
        insist(register.extendedQA?.required===true,'multiple visual events require extendedQA.required=true');
        checkInventory(timeline,script);
        checkEventTargets(timeline,plan,register,readSceneReferences(p.content,timeline,path.resolve(root,'styles/anatomy/refs')));
      }
    }
    if(strict&&timeline.scenes.some(s=>{
      const sc=register.scenes?.[s.id];return !!(sc&&(sc.mode==='mechanism'||Object.hasOwn(sc,'mechanism')||Object.hasOwn(sc,'craft')));
    })){
      const trajectory=spawnSync(process.execPath,['scripts/blueprint-check.mjs','--topic',slug,'--trajectory'],
        {cwd:root,encoding:'utf8',timeout:120_000,maxBuffer:2**21});
      insist(trajectory.status===0,[trajectory.stdout,trajectory.stderr,trajectory.error?.message].filter(Boolean).join('\n').trim()||'mechanism trajectory verification did not pass');
    }
    if(strict){
      roleProof.push(...verifyStageRoleReviews(root,slug,'timing'));
      insist(new Set(roleProof.map(p=>p.executionId)).size===roleProof.length,'role reviews must have distinct execution IDs');
    }
  }))return {stages,strict};
  if(!validate('pilot',()=>{
    const report=p.record('production-preflight'), receiptSha256=digestFile(report);
    const {identity,errors}=inspectProductionPilot({...p,file:p.pilot,receipt:report});noProblems(errors);
    insist(receiptSha256===digestFile(report),'pilot receipt changed during verification');
    pilotProof={...identity,receiptSha256};
  }))return {stages,strict};
  if(!validate('animatic',()=>{
    insist(register?.eventDirection?.animatic?.required===true,'independent early animatic must be enabled');
    const report=p.record('anatomy-animatic'), receiptSha256=digestFile(report), review=read(report);
    const actual=inspectAnatomyAnimaticDraft(p.animatic),errors=[];
    errors.push(...orderedAnimaticMediaProblems(register,timeline,actual));
    checkAnatomyAnimatic(register,timeline,review,(_,msg)=>errors.push(msg),{draftSha256:actual.sha256});
    if(!animaticReceiptMatchesMedia(register,review?.draft,actual))errors.push('review media description disagrees with the decoded animatic');
    if(actual.sha256===pilotProof.sha256)errors.push('the pilot and independent early animatic cannot be the same MP4');
    if(receiptSha256!==digestFile(report))errors.push('animatic receipt changed during verification');
    noProblems(errors);
    animaticProof={sha256:actual.sha256,planSha256:review.planSha256,receiptSha256};
  }))return {stages,strict};
  return {stages,strict,predecessorsSha256:fingerprint({scope:receipt.fingerprint,
    sources:dossier,script,timeline,roleProof,pilot:pilotProof,animatic:animaticProof})};
}
