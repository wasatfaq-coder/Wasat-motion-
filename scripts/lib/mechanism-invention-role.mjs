import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mechanismInventionProblems,selectedUsesMechanism} from './mechanism-invention.mjs';
import {generatedBinding} from './mechanism-inventor.mjs';

const hash=data=>createHash('sha256').update(data).digest('hex');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const insist=(ok,message)=>{if(!ok)throw new Error(message);};
const nonempty=s=>typeof s==='string'&&s.trim()===s&&s.length>0;
const stable=value=>value!==null&&typeof value==='object'?(Array.isArray(value)?value.map(stable):Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]))):value;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
function contentPath(root,slug){
  insist(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug??''),'invalid topic slug');
  return path.join(root,'projects',slug,'content');
}
const receiptPath=(root,slug)=>path.join(contentPath(root,slug),'mechanism-invention.json');
const inputPaths=(slug)=>['scope-approval.json','script.json','dossier.json'].map(f=>'projects/'+slug+'/content/'+f);
export const hasInventionPolicy=(reg,manifest)=>reg?.explanationSelection?.version===3||manifest?.version===3||reg?.mechanismInvention!==undefined;

// A real author role, not an independent reviewer and not a synthetic report.
// This request can be sent to a Claude/GPT/Dot host agent who reads the source
// files, or a separately configured executable adapter. No network calls or
// paid provider are made by this module; absent execution is a blocker.
export function mechanismInventorRequest(root,slug){
  const content=contentPath(root,slug),script=read(path.join(content,'script.json'));
  const scenes=script?.scenes;
  insist(Array.isArray(scenes)&&scenes.length&&scenes.every(s=>/^[a-z0-9][a-z0-9_-]*$/i.test(s?.id??''))&&new Set(scenes.map(s=>s.id)).size===scenes.length,'inventor needs unique authored scene IDs');
  const dossier=read(path.join(content,'dossier.json'));
  const knownClaims=Array.isArray(dossier?.verification)?dossier.verification.map(c=>c?.id).filter(nonempty):[];
  const profilePath='.claude/agents/mechanism-inventor.md',profile=fs.readFileSync(path.join(root,profilePath),'utf8');
  const request={version:1,slug,role:'mechanism-inventor',profileSha256:hash(profile),profile,
    scenes:scenes.map(s=>({id:s.id,sourceClaims:Array.isArray(s.source)?s.source:[]})),knownClaims,
    instruction:'Author candidate plans based on the verified scene sources and approved scope. Return 3–5 distinct designs per applicable scene. Return an explicit non-applicable assessment only for a suitable physical/visible task. Do not mark the designs physically proven or visually approved. Report uncertainties/blockers instead of fabricating an execution.',
    files:inputPaths(slug).map(file=>({path:file,sha256:hash(fs.readFileSync(path.join(root,file)))}))};
  return {...request,requestSha256:hash(JSON.stringify(request))};
}

export function verifyMechanismInventorResponse(request,result){
  insist(result?.version===1&&result.role===request.role&&result.requestSha256===request.requestSha256,'missing, wrong or stale Mechanism Inventor execution');
  insist(nonempty(result.executionId)&&nonempty(result.author?.id)&&nonempty(result.author?.host)&&['model','human'].includes(result.author.kind),'actual author identity, host and execution ID required');
  insist(result.status==='completed'&&Array.isArray(result.blockers)&&result.blockers.length===0,'inventor did not complete all designs: '+JSON.stringify(result.blockers??[]).slice(0,2000));
  insist(Array.isArray(result.scenes)&&result.scenes.length===request.scenes.length&&request.scenes.every((s,i)=>s.id===result.scenes[i]?.id),'inventor must assess every authored scene in order');
  for(const [i,s] of result.scenes.entries()){
    const expected=request.scenes[i];
    // These are pre-comparison design proposals, not the later choice of
    // explanation. The staging gate separately binds the winning alternative.
    const problems=mechanismInventionProblems({id:s.id,invention:s.invention,explanation:{domain:s.domain,question:s.invention?.question}},
      {scriptScene:{source:expected.sourceClaims}});
    for(const c of s.invention?.candidates??[])for(const p of c.parts??[])if(p?.role==='semantic'&&!request.knownClaims.includes(p.claim))problems.push('unregistered dossier claim: '+p.claim);
    insist(problems.length===0,s.id+': '+problems.join('; '));
  }
  return result;
}

export function recordMechanismInventor(root,slug,result){
  const file=receiptPath(root,slug);fs.rmSync(file,{force:true});
  const request=mechanismInventorRequest(root,slug),response=verifyMechanismInventorResponse(request,result);
  insist(mechanismInventorRequest(root,slug).requestSha256===request.requestSha256,'inventor inputs changed during record');
  const temp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(temp,JSON.stringify(response,null,2)+'\n',{flag:'wx'});
  fs.renameSync(temp,file);
  return response;
}

export function runMechanismInventor(root,slug,executable,args=[],timeout=120000){
  const file=receiptPath(root,slug);fs.rmSync(file,{force:true});
  const request=mechanismInventorRequest(root,slug);
  insist(nonempty(executable),'no actual Mechanism Inventor host adapter configured');
  const processResult=spawnSync(executable,args,{cwd:root,input:JSON.stringify(request),encoding:'utf8',timeout,maxBuffer:2**24,shell:false});
  insist(processResult.status===0&&!processResult.error,'Mechanism Inventor execution failed: '+(processResult.error?.message??processResult.stderr??'non-zero exit'));
  insist(mechanismInventorRequest(root,slug).requestSha256===request.requestSha256,'inventor inputs changed during execution');
  return recordMechanismInventor(root,slug,JSON.parse(processResult.stdout));
}

export function inspectMechanismInventor(root,slug){
  const request=mechanismInventorRequest(root,slug),file=receiptPath(root,slug),bytes=fs.readFileSync(file),receiptSha256=hash(bytes),result=verifyMechanismInventorResponse(request,JSON.parse(bytes));
  insist(mechanismInventorRequest(root,slug).requestSha256===request.requestSha256&&hash(fs.readFileSync(file))===receiptSha256,'inventor receipt or sources changed while verifying');
  return {requestSha256:request.requestSha256,receiptSha256,executionId:result.executionId,author:result.author,result};
}

// Required for new staging and all downstream media gates via readiness. Exact
// candidate lists and author are bound to independently reviewed scene files.
export function verifyMechanismInventionStage(root,slug,register,manifest){
  if(!hasInventionPolicy(register,manifest))return null;
  insist(register?.explanationSelection?.required===true&&register.explanationSelection.version===3&&register.mechanismInvention?.required===true&&register.mechanismInvention.version===1&&manifest?.version===3,'new topics must retain mandatory Mechanism Inventor version 1 and explanation schema 3');
  const {result,...proof}=inspectMechanismInventor(root,slug);
  insist(Array.isArray(manifest?.scenes)&&manifest.scenes.length===result.scenes.length&&result.scenes.every((s,i)=>s.id===manifest.scenes[i]?.id&&s.domain===manifest.scenes[i]?.explanation?.domain&&same(s.invention,manifest.scenes[i]?.invention)),'staged invention proposals differ from the actual author execution; rerun the inventor');
  const authors=read(path.join(contentPath(root,slug),'review-authors.json'));
  insist(Array.isArray(authors?.stages?.staging)&&authors.stages.staging.some(a=>nonempty(a)&&a.toLowerCase()===proof.author.id.toLowerCase()),'declare the actual inventor among staging authors so it cannot review its own work');
  return proof;
}

// A production plan cannot quietly replace its winning design with other
// geometry. This is a declared identity/motion binding; the existing craft
// geometry, blueprint and trajectory checks verify the actual modeled solids.
export function verifyInventionCraftBindings(root,slug,register,manifest){
  if(!hasInventionPolicy(register,manifest))return;
  const content=contentPath(root,slug);
  for(const scene of manifest.scenes){
    if(!selectedUsesMechanism(scene.explanation))continue;
    const id=scene.invention?.selectedCandidateId;
    insist(/^[a-z][a-z0-9-]*$/.test(id??''),'selected mechanism design is not registered: '+scene.id);
    verifyInventionCraftPlan(scene,register,read(path.join(content,'mechanisms',id+'.craft.json')));
  }
}

// Same identity verifier for the optional builder, stage and per-frame audit.
// The builder checks it before writing any plan or geometry.
export function verifyInventionCraftPlan(scene,register,plan){
    const id=scene.invention?.selectedCandidateId,
      design=scene.invention?.candidates?.find(c=>c.id===id);
    insist(/^[a-z][a-z0-9-]*$/.test(id??'')&&design&&register.scenes?.[scene.id]?.mechanism===id,'selected mechanism design is not registered: '+scene.id);
    insist(plan?.limit===design.limit,id+': built craft plan lost the selected analogy limit');
    if(design.builder!==undefined){
      const expected=generatedBinding(design,scene.explanation.question,plan?.invention?.azimuth);
      insist(same(plan.invention,expected),id+': generated craft design differs from the selected author recipe');
    }else insist(plan?.invention===undefined,id+': removed or stale generated recipe metadata; use an authored custom model or restore the recipe');
    const rows=Array.isArray(plan?.parts)?plan.parts:[],motions=Array.isArray(plan?.motion)?plan.motion:[];
    const groups=new Map(),modeledParents=new Map(),claimedParts=new Map();
    for(const row of rows)for(const modelId of Array.isArray(row?.ids)?row.ids:[]){
      insist(!modeledParents.has(modelId),id+'/'+modelId+' repeats in the actual craft inventory');
      modeledParents.set(modelId,row.mount);
    }
    for(const part of design.parts){
      const bindings=rows.filter(row=>part.role==='semantic'?row?.claim===part.id:Array.isArray(row?.ids)&&row.ids.includes(part.id)).flatMap(row=>Array.isArray(row.ids)?row.ids:[]);
      insist(bindings.length,id+'/'+part.id+' is missing from the actual craft part inventory');
      for(const actual of bindings){
        insist(!claimedParts.has(actual),id+'/'+actual+' cannot serve two distinct declared design parts');
        claimedParts.set(actual,part.id);
      }
      groups.set(part.id,new Set(bindings));
    }
    // Real geometry may include intermediate brackets, bearings or screws not
    // listed individually in the design sketch. Trace through those supports,
    // but do not allow the declared connection to lead to another design part.
    for(const part of design.parts)for(const actual of groups.get(part.id)){
      const seen=new Set([actual]);let parent=modeledParents.get(actual);
      while(parent!=='ground'&&modeledParents.has(parent)&&!seen.has(parent)&&
          (!claimedParts.has(parent)||claimedParts.get(parent)===part.id)){
        seen.add(parent);parent=modeledParents.get(parent);
      }
      const matches=part.mount==='ground'?parent==='ground':groups.get(part.mount)?.has(parent);
      insist(matches,id+'/'+part.id+' actual support chain disagrees with the selected design mount '+part.mount);
    }
    for(const step of design.steps)insist(motions.some(m=>Array.isArray(m?.members)&&m.members.some(member=>groups.get(step.part)?.has(member))),id+'/'+step.id+' has no actual moving craft member from the selected design');
    return design;
}
