// Optional parametric engineering helper for the one v3 Mechanism Inventor
// route. A task preview proposes geometry only; never records an author,
// determines explanatory merit, or silently chooses an analogy for a topic.
import {readFileSync, writeFileSync, mkdirSync, existsSync, rmSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {inferOperations,invent,generatedDesignFor,generatedBinding,generatedSemanticParts,generatedDimensionsMatch} from './lib/mechanism-inventor.mjs';
import {selectedUsesMechanism} from './lib/mechanism-invention.mjs';
import {verifyMechanismInventionStage,verifyInventionCraftPlan} from './lib/mechanism-invention-role.mjs';
import {productionStagingProblems} from './lib/production-staging.mjs';
import {makeInvention} from '../src/lib/invented-assembly.ts';
import {verifyBlueprintContactTrajectory} from '../src/lib/blueprint-contact-trajectory.ts';
import {craftProblems,craftGeometryProblems} from './lib/mechanism-craft.mjs';
import {mechanicalProblems} from './lib/mechanical-joints.mjs';
const {values:{task,topic,scene,frames,azimuth}}=parseArgs({options:{
  task:{type:'string'},topic:{type:'string'},scene:{type:'string'},frames:{type:'string',default:'180'},azimuth:{type:'string',default:'45'},
}});
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const view=Number(azimuth);
if(task){
  if(topic||scene)throw Error('choose task preview or topic scene');
  const data=read(task),ops=inferOperations([data.question,data.condition,data.output].join(' '));
  if(!data.steps){
    if(!ops.length)throw Error('State the operation explicitly, or define its analogue and law.');
    data.steps=ops.map(op=>({op,action:data.condition}));
  }
  const variants=invent(data).map(d=>{
    const model=makeInvention('study',d.cells,data.limit,view);
    for(let f=0;f<=32;f++)model.check(model.shares(f/32));
    return {...d,builder:{version:1,task:data,signature:d.signature},parts:model.parts.length,dimensions:model.dimensions,
      partInventory:model.parts.map(p=>({id:p.id,mount:p.mount,purpose:p.purpose,dimensions:p.size,origin:p.at,motionGroup:p.group??null})),
      suggestedWitnesses:model.craft.parts.filter(p=>p.claim).map(p=>p.claim),travel:model.craft.motion};
  });
  console.log(JSON.stringify({task:data,engineeringSuggestions:variants[0].signature,variants,
    approval:'geometry preview only; the actual v3 inventor must author and compare meaningful alternatives and bind specific material parts'},null,2));
}else{
  const valid=x=>/^[a-z][a-z0-9-]*$/.test(x??'');
  if(!valid(topic)||!/^[a-z0-9][a-z0-9_-]*$/.test(scene??''))throw Error('npm run invent -- --task brief.json | --topic slug --scene id [--frames 180]');
  const root=process.cwd(),dir=join('projects',topic,'content'),src=join('src','projects',topic);
  const registerFile=join(dir,'visual-register.json'),manifestFile=join(dir,'production-scenes.json'),scriptFile=join(dir,'script.json');
  const sourceBytes=[registerFile,manifestFile,scriptFile].map(f=>readFileSync(f,'utf8'));
  const [register,manifest,script]=sourceBytes.map(s=>JSON.parse(s));
  if(register?.explanationSelection?.version!==3||manifest?.version!==3)throw Error('Generated construction requires the current v3 Mechanism Inventor route');
  const stageIssues=productionStagingProblems(manifest,{slug:topic,register,script,explanationSelectionRequired:true});
  if(stageIssues.length)throw Error(stageIssues.join('\n'));
  const proof=verifyMechanismInventionStage(root,topic,register,manifest),row=manifest.scenes.find(s=>s.id===scene);
  const id=row?.invention?.selectedCandidateId,chosen=row?.invention?.candidates?.find(c=>c.id===id);
  const card=register.mechanisms?.[id];
  if(!valid(id)||!chosen||!selectedUsesMechanism(row?.explanation)||register.scenes?.[scene]?.mechanism!==id||
      card?.craft?.model!==id+'.parts.ts'||(card.craft.export!==undefined&&card.craft.export!=='MECHANISM'))
    throw Error('Bind selected v3 design and topic-owned card first');
  const design=generatedDesignFor(chosen,row.explanation.question);
  if(!design)throw Error('This is a custom authored candidate; use its own Assembly, not an unrelated generated template');
  const binding=generatedBinding(chosen,row.explanation.question,view);
  const model=makeInvention(id,design.cells,chosen.limit,view,generatedSemanticParts(chosen));
  if(!generatedDimensionsMatch(chosen,model))throw Error('Generated model bounds disagree with the actual selected design dimensions');
  const {craft,MECHANISM,stateSweep,contactTrajectory,mounts}=model,planData={...craft,invention:binding};
  verifyInventionCraftPlan(row,register,planData);
  const count=Number(frames);
  const issues=[...craftProblems(craft,card.parts),...craftGeometryProblems(craft,MECHANISM,stateSweep)];
  const result=verifyBlueprintContactTrajectory(contactTrajectory.work,count,stateSweep.work,craft.motion);
  if(result.status!=='pass')issues.push(...result.issues);
  if(issues.length)throw Error(issues.join('\n'));
  const joints=await mechanicalProblems({register:{scenes:{[scene]:{mode:'mechanism',constructionDetail:{parts:mounts}}}},
    timeline:{fps:60,scenes:[{id:scene,durationInFrames:count}]},load:async()=>[model.motionSpec(scene,count)]});
  if(joints.length)throw Error(joints.join('\n'));
  const plan=join(dir,'mechanisms',id+'.craft.json'),parts=join(src,id+'.parts.ts'),keys=join(src,id+'.parts.keys.json');
  if(!existsSync(src)||[plan,parts,keys].some(existsSync))throw Error('missing topic or refusing to overwrite an existing design');
  const solved=MECHANISM.settle();MECHANISM.applyKeys(solved);
  const audit=MECHANISM.audit();
  if(audit.failures||MECHANISM.lint().length)throw Error([audit.report,...MECHANISM.lint()].join('\n'));
  const code="import keys from './"+id+".parts.keys.json';\nimport {makeInvention} from '../../lib/invented-assembly';\n"+
    'export const design = '+JSON.stringify(design,null,2)+' as const;\n'+
    'export const invention = '+JSON.stringify(binding,null,2)+' as const;\n'+
    'const build = makeInvention('+JSON.stringify(id)+', [...design.cells], '+JSON.stringify(chosen.limit)+', '+view+', '+JSON.stringify(generatedSemanticParts(chosen))+');\n'+
    'export const {MECHANISM,stateSweep,contactTrajectory,motionSpec,pose,mounts}=build;\nMECHANISM.applyKeys(keys.MECHANISM);\n';
  // Refuse to publish a stale local model after even a concurrent source edit.
  const current=[registerFile,manifestFile,scriptFile].map(f=>readFileSync(f,'utf8'));
  if(!isDeepStrictEqual(current,sourceBytes)||verifyMechanismInventionStage(root,topic,register,manifest).receiptSha256!==proof.receiptSha256)
    throw Error('Selected inventor inputs changed during model build; rerun from current authorship');
  mkdirSync(join(dir,'mechanisms'),{recursive:true});
  const written=[];
  try{
    for(const [file,data] of [[plan,JSON.stringify(planData,null,2)+'\n'],[keys,JSON.stringify({MECHANISM:solved},null,2)+'\n'],[parts,code]]){
      writeFileSync(file,data,{flag:'wx'});written.push(file);
    }
  }catch(error){for(const file of written)rmSync(file,{force:true});throw error;}
  console.log(JSON.stringify({plan,parts,frames:result.checkedFrames,mounts,dimensions:model.dimensions,invention:binding,approval:'pending independent review'},null,2));
}
