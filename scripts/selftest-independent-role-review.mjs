import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {roleRequest,runRoleReview,verifyRoleResponse,verifyStageRoleReviews} from './lib/independent-role-review.mjs';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'role-review-test-'));
const slug='test-role', dir='projects/'+slug+'/content/';
const put=(rel,value)=>{const file=path.join(root,rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,typeof value==='string'?value:JSON.stringify(value));return file;};
try{
 put(dir+'scope-approval.json',{});
 put(dir+'script.json',{scenes:[{id:'one'},{id:'two'}]});
 put(dir+'dossier.json',{claim:'first'});
 put(dir+'review-authors.json',{version:1,stages:{sources:['Writer']}});
 put('.claude/agents/fact-checker.md','fixture review profile');
 const req=roleRequest(root,slug,'sources','fact-checker');
 const response={version:1,stage:req.stage,role:req.role,requestSha256:req.requestSha256,executionId:'fixture-run',
 reviewer:{id:'Other reviewer',kind:'model',host:'fixture'},status:'pass',blockers:[],
 findings:req.sceneIds.flatMap(scene=>req.criteria.map(criterion=>({scene,criterion,verdict:'pass',observation:'Synthetic observation for testing only',evidence:'fixture record'})))};
 assert.equal(verifyRoleResponse(req,response),response);
 for(const bad of [{...response,reviewer:{...response.reviewer,id:'writer'}},{...response,requestSha256:'0'.repeat(64)},
 {...response,status:'fail'},{...response,findings:response.findings.slice(1)},{...response,findings:[...response.findings,response.findings[0]]},
 {...response,executionId:''},{...response,role:'metaphor-auditor'}])assert.throws(()=>verifyRoleResponse(req,bad));
 assert.throws(()=>verifyStageRoleReviews(root,slug,'sources'));
 const adapter=put('adapter.mjs','import fs from "node:fs"; JSON.parse(fs.readFileSync(0,"utf8")); console.log('+JSON.stringify(JSON.stringify(response))+');');
 runRoleReview(root,slug,'sources','fact-checker',process.execPath,[adapter]);
 assert.equal(verifyStageRoleReviews(root,slug,'sources').length,1);
 put(dir+'dossier.json',{claim:'changed'});assert.throws(()=>verifyStageRoleReviews(root,slug,'sources'),/stale/);
 put(dir+'dossier.json',{claim:'first'});
 assert.throws(()=>runRoleReview(root,slug,'sources','fact-checker',process.execPath,['-e','process.exit(2)']),/execution failed/);
 assert.throws(()=>verifyStageRoleReviews(root,slug,'sources'));
 assert.throws(()=>runRoleReview(root,slug,'sources','fact-checker',process.execPath,['-e','setTimeout(()=>{},5000)'],20),/execution failed/);
 console.log('independent role review: missing, stale, self-review, incomplete, duplicate, actual adapter, rejection, timeout all checked');
}finally{fs.rmSync(root,{recursive:true,force:true});}
