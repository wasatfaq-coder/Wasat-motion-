#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {argOf} from './lib/topic.mjs';
import {inspectProductionReadiness,productionPaths,stageInfo,stageResult} from './lib/production-readiness.mjs';
import {verifyAppearance} from './lib/appearance-preflight.mjs';
import {handoffFile} from './lib/release-handoff.mjs';

try{
  const slug=argOf(process.argv,'topic',null),root=process.cwd();
  const p=productionPaths(root,slug),status=inspectProductionReadiness(root,slug);
  const {stages,strict}=status;
  const validate=async(id,fn)=>{
    try{
      const detail=await fn();stages.push(stageResult(id,'pass',detail));
      return true;
    }catch(error){stages.push(stageResult(id,'blocked',error.message));return false;}
  };
  if(!stages.some(s=>s.status==='blocked')&&await validate('appearance',()=>{
    if(!verifyAppearance(root,slug))throw new Error('legacy topic has not adopted the appearance gate');
  })&&await validate('master',()=>{
    const report=JSON.parse(fs.readFileSync(path.join(p.out,'master-report.json'),'utf8'));
    if(report.disposition!=='passed'||report.topic!==slug)throw new Error('no passing strict master receipt for this topic');
    return 'Passing master receipt found; handoff now verifies it and the exact MP4 against current inputs.';
  }))await validate('handoff',async()=>{
    const handoff=await handoffFile(root,path.join(p.out,'final.mp4'),{topic:slug});
    return 'Exact MP4 and current review chain verified: '+handoff.sha256;
  });
  const firstBlocked=stages.find(s=>s.status==='blocked')??null;
  const checked=new Set(stages.map(s=>s.id));
  for(const id of Object.keys(stageInfo))if(!checked.has(id))stages.push(stageResult(id,'waiting'));
  if(process.argv.includes('--json'))console.log(JSON.stringify({version:1,topic:slug,orderedPolicy:strict,firstBlocked,stages},null,2));
  else{
    console.log(slug+(strict?' — обязательный пошаговый маршрут':' — диагностика существующей темы (без нового обязательного режима)'));
    for(const s of stages) console.log(s.status.padEnd(8),s.id);
    if(firstBlocked)console.log('\n'+firstBlocked.detail+'\n'+firstBlocked.owner+' → '+firstBlocked.next+'\nВход: '+firstBlocked.input);
  }
  if(firstBlocked)process.exitCode=1;
}catch(error){console.error('stage:status: '+error.message);process.exitCode=2;}
