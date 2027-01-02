import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const key=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]*$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const hash=x=>createHash('sha256').update(x).digest('hex');

/** Explicit selected CAD reference path for an ordered topic, not a GLB release exemption. */
export async function modelingEvidenceProblems({register,manifest,timeline,slug,root=process.cwd(),verifyModel}={}){
 if(register?.modelingStack===undefined)return [];
 const model=register.modelingStack,issues=[];
 if(register.productionFlowVersion===undefined||model?.required!==true||!model.scenes||Array.isArray(model.scenes)||Object.keys(model.scenes).length===0)
  return ['modelingStack must be required on an ordered production route, with named scene records'];
 const expected=new Set((timeline?.scenes??manifest?.scenes??[]).map(s=>s.id));
 if(!key(slug))return ['modelingStack needs a valid topic slug'];
 for(const [id,record] of Object.entries(model.scenes)){
  if(!expected.has(id)||!key(record?.artifact)||record.mode!=='engineering-reference'||typeof record.purpose!=='string'||record.purpose.trim().length<12||
    !Array.isArray(record.expectedParts)||record.expectedParts.length<1||new Set(record.expectedParts).size!==record.expectedParts.length||record.expectedParts.some(p=>!key(p))){
   issues.push(id+': invalid or unknown selected modeling reference; does not authorize experimental renderer');continue;
  }
  if(!timeline)continue; // plan first; exact model is mandatory at the timed stage
  try{
   if(!sha(record.receiptSha256))throw Error('missing exact model receipt hash');
   const parent=path.resolve(root,'out',slug,'modeling'),dir=path.resolve(parent,record.artifact);
   if(fs.realpathSync(dir)!==dir||fs.realpathSync(parent)!==parent)throw Error('modeling evidence must be in the topic output (no symlinks)');
   const receiptFile=path.join(dir,'receipt.json');
   if(fs.lstatSync(receiptFile).isSymbolicLink()||hash(fs.readFileSync(receiptFile))!==record.receiptSha256)throw Error('missing or stale model receipt');
   const spec=JSON.parse(fs.readFileSync(path.join(dir,'spec.json'),'utf8'));
   if(!spec.design||spec.parts.some(p=>typeof p.purpose!=='string'))throw Error('selected model needs authored purpose and sources for each part');
   const verify=verifyModel??(await import('../../experiments/modeling-stack/stack.mjs')).verify;
   const proof=await verify(dir);
   if(proof.status!=='verified'||proof.releaseApproval!==false||record.expectedParts.some(p=>!proof.parts.includes(p)))throw Error('model proof did not verify every named required part');
  }catch(error){issues.push(id+': '+error.message);}
 }
 return issues;
}
