import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {stageRoles,roleRequest,verifyRoleResponse,recordRoleReview,runRoleReview} from './independent-role-review.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const insist = (ok,message) => {if(!ok)throw new Error(message);};
const nonempty = s => typeof s==='string' && s.trim()===s && s.length>0;
const plain = o => !!o && typeof o==='object' && !Array.isArray(o);
const stages = Object.keys(stageRoles);
const key = (stage,role) => stage+'/'+role;

function selected(slug,selection){
  insist(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug??''),'invalid topic slug');
  insist(selection==='all'||stages.includes(selection),'choose all, sources, staging or timing');
  return (selection==='all'?stages:[selection]).flatMap(stage=>stageRoles[stage].map(role=>({stage,role,key:key(stage,role)})));
}
const receipt = (root,slug,{stage,role}) => path.join(root,'projects',slug,'content','reviews','role-'+stage+'-'+role+'.json');
const removeReceipt = (root,slug,target) => fs.rmSync(receipt(root,slug,target),{force:true});
const errorMessage = error => String(error?.message??error);
const resultReport = (slug,selection,operation,entries) => {
  const report={version:1,slug,selection,operation,scope:'early-independent-reviews-only',
    status:entries.every(e=>e.status===(operation==='request'?'ready':'pass'))?(operation==='request'?'ready':'pass'):'blocked',
    entries};
  return {...report,reportSha256:hash(JSON.stringify(report))};
};
const entry = ({key,stage,role},status,detail={}) => ({key,stage,role,status,...detail});

function prepare(root,slug,selection){
  const targets=selected(slug,selection);
  return targets.map(target=>{
    try{return {target,request:roleRequest(root,slug,target.stage,target.role)};}
    catch(error){return {target,error:errorMessage(error)};}
  });
}

// Read-only: one complete manifest for handoff, with every missing input
// surfaced and no dispatch or receipt generation.
export function requestRoleBatch(root,slug,selection){
  return resultReport(slug,selection,'request',prepare(root,slug,selection).map(({target,request,error})=>
    request?entry(target,'ready',{requestSha256:request.requestSha256,request}):entry(target,'blocked',{error})));
}

function currentProof(root,slug,target,expectedRequestSha256){
  const request=roleRequest(root,slug,target.stage,target.role);
  insist(!expectedRequestSha256||request.requestSha256===expectedRequestSha256,'review inputs changed during batch execution');
  const file=receipt(root,slug,target),bytes=fs.readFileSync(file),receiptSha256=hash(bytes);
  const result=verifyRoleResponse(request,JSON.parse(bytes));
  insist(roleRequest(root,slug,target.stage,target.role).requestSha256===request.requestSha256,
    'review inputs changed during receipt inspection');
  insist(hash(fs.readFileSync(file))===receiptSha256,'role receipt changed during inspection');
  return entry(target,'pass',{requestSha256:request.requestSha256,receiptSha256,executionId:result.executionId,reviewer:result.reviewer});
}

function rejectDuplicates(entries){
  const seen=new Map();
  for(const item of entries)if(item.status==='pass'){
    const group=seen.get(item.executionId)??[];
    group.push(item);seen.set(item.executionId,group);
  }
  for(const group of seen.values())if(group.length>1)for(const item of group){
    item.status='blocked';item.error='each role review requires a distinct execution ID: '+group.map(o=>o.key).join(', ');
  }
}

// Read-only, unlike stage:status this reports all selected failures together.
// It does not mark a production stage as ready; media and other gates still run.
export function inspectRoleBatch(root,slug,selection){
  const entries=prepare(root,slug,selection).map(({target,request,error})=>{
    if(!request)return entry(target,'blocked',{error});
    try{return currentProof(root,slug,target,request.requestSha256);}
    catch(err){return entry(target,'blocked',{requestSha256:request.requestSha256,error:errorMessage(err)});}
  });
  rejectDuplicates(entries);
  return resultReport(slug,selection,'status',entries);
}

function adapterFor(config,target){
  insist(config?.version===1&&plain(config.adapters),'no independent reviewer host configuration (version 1 adapters map)');
  const adapter=config.adapters[target.key];
  insist(plain(adapter)&&nonempty(adapter.executable),'missing independent reviewer host adapter for '+target.key);
  const args=adapter.args??[],timeout=adapter.timeoutMs??120_000;
  insist(Array.isArray(args)&&args.every(a=>typeof a==='string'),'invalid reviewer adapter args for '+target.key);
  insist(Number.isSafeInteger(timeout)&&timeout>0&&timeout<=900_000,'invalid reviewer adapter timeout for '+target.key);
  return {executable:adapter.executable,args,timeout};
}

function responseIndex(bundle){
  insist(bundle?.version===1&&Array.isArray(bundle.responses),'no independent reviewer response bundle (version 1 responses array)');
  const index=new Map(),known=new Set(stages.flatMap(stage=>stageRoles[stage].map(role=>key(stage,role))));
  for(const res of bundle.responses){
    insist(plain(res)&&known.has(key(res.stage,res.role)),'unknown stage/role in reviewer response bundle');
    const k=key(res.stage,res.role);
    insist(!index.has(k),'duplicate reviewer response for '+k);
    index.set(k,res);
  }
  return index;
}

// A fresh batch supersedes selected receipts, so a failed, missing or crashed
// adapter cannot leave an older pass behind. Unselected stages are untouched.
// Capture each input hash before any dispatch and verify it again after all
// candidates. Reviewers may not change each other's inputs or receipts.
function execute(root,slug,selection,operation,dispatch){
  const prepared=prepare(root,slug,selection);
  const entries=prepared.map(({target,request,error})=>{
    // Invalidate all selected stages before dispatching ANY request.
    try{removeReceipt(root,slug,target);}
    catch(err){return entry(target,'blocked',{error:errorMessage(err)});}
    return error?entry(target,'blocked',{error}):entry(target,'pending',{requestSha256:request.requestSha256});
  });
  for(let i=0;i<prepared.length;i++){
    const {target,request}=prepared[i];
    if(entries[i].status!=='pending')continue;
    try{
      insist(roleRequest(root,slug,target.stage,target.role).requestSha256===request.requestSha256,
        'review inputs changed before dispatch');
      dispatch(target,request);
      entries[i]=currentProof(root,slug,target,request.requestSha256);
    }catch(error){entries[i]=entry(target,'blocked',{requestSha256:request.requestSha256,error:errorMessage(error)});}
  }
  // An adapter that changes inputs or rewrites a previously successful receipt
  // during a later call cannot produce a current batch pass.
  for(let i=0;i<prepared.length;i++)if(entries[i].status==='pass'){
    const {target}=prepared[i],prior=entries[i];
    try{
      const latest=currentProof(root,slug,target,prior.requestSha256);
      insist(latest.receiptSha256===prior.receiptSha256,'role receipt changed during batch execution');
    }catch(error){entries[i]=entry(target,'blocked',{requestSha256:prior.requestSha256,error:errorMessage(error)});}
  }
  rejectDuplicates(entries);
  for(let i=0;i<prepared.length;i++)if(entries[i].status==='blocked'){
    try{removeReceipt(root,slug,prepared[i].target);}
    catch(error){entries[i].error+='; could not remove old receipt: '+errorMessage(error);}
  }
  return resultReport(slug,selection,operation,entries);
}

export function runRoleBatch(root,slug,selection,config){
  return execute(root,slug,selection,'run',(target,request)=>{
    const adapter=adapterFor(config,target);
    // The existing one-role bridge performs the actual subprocess, validates
    // reviewer identity, response coverage and unchanged request.
    runRoleReview(root,slug,target.stage,target.role,adapter.executable,adapter.args,adapter.timeout);
  });
}

export function recordRoleBatch(root,slug,selection,bundle){
  let index,error;
  try{
    index=responseIndex(bundle);
    const requested=new Set(selected(slug,selection).map(t=>t.key));
    insist([...index.keys()].every(k=>requested.has(k)),'response bundle includes an unselected role');
  }catch(err){error=errorMessage(err);}
  return execute(root,slug,selection,'record',(target,request)=>{
    insist(!error,error);
    const response=index.get(target.key);
    insist(response,'missing independent reviewer response for '+target.key);
    verifyRoleResponse(request,response);
    recordRoleReview(root,slug,target.stage,target.role,response);
  });
}
