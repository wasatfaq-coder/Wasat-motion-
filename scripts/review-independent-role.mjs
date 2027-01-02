import fs from 'node:fs';
import {roleRequest,runRoleReview,recordRoleReview} from './lib/independent-role-review.mjs';
import {requestRoleBatch,runRoleBatch,recordRoleBatch,inspectRoleBatch} from './lib/independent-role-batch.mjs';
const [command,slug,stage,role,...adapter]=process.argv.slice(2);
try{
  if(command==='request')console.log(JSON.stringify(roleRequest(process.cwd(),slug,stage,role),null,2));
  else if(command==='record')console.log(JSON.stringify(recordRoleReview(process.cwd(),slug,stage,role,JSON.parse(fs.readFileSync(adapter[0]??0,'utf8'))),null,2));
  else if(command==='run')console.log(JSON.stringify(runRoleReview(process.cwd(),slug,stage,role,adapter[0],adapter.slice(1)),null,2));
  else if(['request-all','run-all','record-all','status-all'].includes(command)){
    // SLUG STAGE|all [config.json|responses.json]; one bounded batch.
    // Malformed/missing settings must invalidate the selected old receipts too.
    let payload;
    if(['run-all','record-all'].includes(command)&&role){
      try{payload=JSON.parse(fs.readFileSync(role,'utf8'));}
      catch(error){console.error('could not read batch input: '+error.message);}
    }
    const report=command==='request-all'?requestRoleBatch(process.cwd(),slug,stage):
      command==='run-all'?runRoleBatch(process.cwd(),slug,stage,payload):
      command==='record-all'?recordRoleBatch(process.cwd(),slug,stage,payload):
      inspectRoleBatch(process.cwd(),slug,stage);
    console.log(JSON.stringify(report,null,2));
    if(report.status==='blocked')process.exitCode=1;
  }
  else throw new Error('usage: review-independent-role.mjs request|run|record SLUG STAGE ROLE [adapter ...args | response.json] OR request-all|run-all|record-all|status-all SLUG all|STAGE [config.json|responses.json]');
}catch(error){console.error(error.message);process.exitCode=1;}
