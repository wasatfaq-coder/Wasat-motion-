import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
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
 // Exercise the real public CLI in a disposable authored topic. Every
 // reviewer/observation below is synthetic, never production acceptance.
 const cli=fileURLToPath(new URL('./review-independent-role.mjs',import.meta.url));
 const call=(cmd,selection,input,status=0)=>{
   const child=spawnSync(process.execPath,[cli,cmd,slug,selection,...(input?[input]:[])],{cwd:root,encoding:'utf8'});
   assert.equal(child.status,status,child.stderr+'\n'+child.stdout);
   const report=JSON.parse(child.stdout),{reportSha256,...body}=report;
   assert.equal(reportSha256,createHash('sha256').update(JSON.stringify(body)).digest('hex'));
   assert.equal(report.scope,'early-independent-reviews-only');
   return report;
 };
 const before=call('request-all','all',undefined,1);
 assert.equal(before.entries.length,4); // no silent skip for missing later input
 assert.equal(before.entries.filter(item=>item.status==='blocked').length,3);
 assert.equal(before.entries[0].status,'ready');
 put(dir+'script.json',{scenes:[{id:'one'},{id:'two'}],audioMode:'silent'});
 put(dir+'review-authors.json',{version:1,stages:{sources:['Writer'],staging:['Artist'],timing:['Editor']}});
 put(dir+'production-scenes.json',{});
 put(dir+'visual-register.json',{});
 put(dir+'timing.json',{});
 put(dir+'directing-plan.json',{});
 put('src/projects/'+slug+'/data/timeline.json',{});
 put('.claude/agents/metaphor-auditor.md','fixture review profile');
 put('.claude/agents/anatomy-retention-editor.md','fixture review profile');
 const manifest=call('request-all','all');
 assert.equal(manifest.status,'ready');
 assert.deepEqual(manifest.entries.map(e=>e.key),['sources/fact-checker','staging/metaphor-auditor','staging/anatomy-retention-editor','timing/anatomy-retention-editor']);
 assert.equal(call('status-all','all',undefined,1).entries.filter(e=>e.status==='blocked').length,4);
 const fixtureResponse=req=>({version:1,stage:req.stage,role:req.role,requestSha256:req.requestSha256,executionId:req.stage+'/'+req.role,
   reviewer:{id:'Synthetic independent reviewer',kind:'model',host:'test fixture only'},status:'pass',blockers:[],
   findings:req.sceneIds.flatMap(scene=>req.criteria.map(criterion=>({scene,criterion,verdict:'pass',observation:'Synthetic observation for testing only',evidence:'fixture record'})))});
 const all=manifest.entries.map(e=>fixtureResponse(e.request));
 const responseFile=put('response-bundle.json',{version:1,responses:all});
 const manual=call('record-all','all',responseFile);
 assert.equal(manual.status,'pass');
 assert.ok(manual.entries.every(e=>e.status==='pass'&&/^[a-f0-9]{64}$/.test(e.receiptSha256)&&/^[a-f0-9]{64}$/.test(e.requestSha256)));
 assert.equal(call('status-all','all').status,'pass');
 // Missing host clears the previous stage's passes; unselected ones remain.
 const noHost=call('run-all','staging',undefined,1);
 assert.equal(noHost.entries.length,2);
 assert.ok(noHost.entries.every(e=>e.status==='blocked'&&/host configuration/.test(e.error)));
 assert.equal(call('status-all','sources').status,'pass');
 assert.equal(call('status-all','timing').status,'pass');
 assert.equal(call('status-all','staging',undefined,1).entries.filter(e=>e.status==='blocked'&&e.requestSha256).length,2);
 assert.throws(()=>verifyStageRoleReviews(root,slug,'staging'),/metaphor-auditor[\s\S]*anatomy-retention-editor/);
 // A real process dispatch but synthetic reviewer output. Different failure
 // types must not short-circuit remaining requests.
 const passingAdapter=put('fixture-batch-adapter.mjs',`
 import fs from 'node:fs';
 const req=JSON.parse(fs.readFileSync(0,'utf8'));
 console.log(JSON.stringify((${fixtureResponse.toString()})(req)));
 `);
 const config=ads=>put('host-adapters.json',{version:1,adapters:ads});
 const baseAdapters=Object.fromEntries(manifest.entries.map(e=>[e.key,{executable:process.execPath,args:[passingAdapter],timeoutMs:1000}]));
 const failedConfig={...baseAdapters,'sources/fact-checker':{executable:process.execPath,args:['-e','process.exit(2)']},
   'staging/metaphor-auditor':{executable:process.execPath,args:['-e','setTimeout(()=>{},5000)'],timeoutMs:25}};
 delete failedConfig['timing/anatomy-retention-editor'];
 const partial=call('run-all','all',config(failedConfig),1);
 assert.deepEqual(partial.entries.map(e=>e.status),['blocked','blocked','pass','blocked']);
 assert.match(partial.entries[0].error,/execution failed/);assert.match(partial.entries[1].error,/execution failed/);
 assert.match(partial.entries[3].error,/missing independent reviewer host adapter/);
 const passed=call('run-all','all',config(baseAdapters));assert.equal(passed.status,'pass');
 // Missing reviewer responses and explicit negative verdicts invalidate
 // the old passes while retaining independently validated siblings.
 const missing=call('record-all','all',put('responses-partial.json',{version:1,responses:all.slice(0,3)}),1);
 assert.deepEqual(missing.entries.map(e=>e.status),['pass','pass','pass','blocked']);
 const rejected=all.map((r,i)=>i===1?{...r,status:'fail',blockers:['fixture defect']}:r);
 const fail=call('record-all','all',put('responses-fail.json',{version:1,responses:rejected}),1);
 assert.deepEqual(fail.entries.map(e=>e.status),['pass','blocked','pass','pass']);
 assert.match(fail.entries[1].error,/fixture defect/);
 const duplicate=all.map((r,i)=>i===1?{...r,executionId:all[0].executionId}:r);
 const dup=call('record-all','all',put('responses-duplicate.json',{version:1,responses:duplicate}),1);
 assert.deepEqual(dup.entries.map(e=>e.status),['blocked','blocked','pass','pass']);
 assert.equal(call('status-all','sources',undefined,1).entries[0].status,'blocked');
 const duplicateKey=call('record-all','all',put('responses-duplicate-key.json',{version:1,responses:[...all,all[0]]}),1);
 assert.ok(duplicateKey.entries.every(e=>e.status==='blocked'));
 // If a later reviewer mutates a shared input, both earlier passes and
 // later requests bound to the initial snapshot have to fail closed.
 const mutatingAdapter=put('mutating-adapter.mjs',`
 import fs from 'node:fs';
 const req=JSON.parse(fs.readFileSync(0,'utf8'));
 fs.writeFileSync(${JSON.stringify(path.join(root,dir+'dossier.json'))},JSON.stringify({claim:'changed during batch'}));
 console.log(JSON.stringify((${fixtureResponse.toString()})(req)));
 `);
 const mutated=call('run-all','all',config({...baseAdapters,
   'staging/metaphor-auditor':{executable:process.execPath,args:[mutatingAdapter]}}),1);
 assert.ok(mutated.entries.every(e=>e.status==='blocked'));
 assert.ok(mutated.entries.some(e=>/changed during batch/.test(e.error)));
 assert.ok(call('status-all','all',undefined,1).entries.every(e=>e.status==='blocked'));
 console.log('independent batch CLI: all four requests, absent host, all failures, missing/duplicate/negative reviews, exact hashes and stale shared inputs verified');

}finally{fs.rmSync(root,{recursive:true,force:true});}
