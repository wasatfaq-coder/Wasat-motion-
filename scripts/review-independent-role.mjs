import fs from 'node:fs';
import {roleRequest,runRoleReview,recordRoleReview} from './lib/independent-role-review.mjs';
const [command,slug,stage,role,...adapter]=process.argv.slice(2);
try{
  if(command==='request')console.log(JSON.stringify(roleRequest(process.cwd(),slug,stage,role),null,2));
  else if(command==='record')console.log(JSON.stringify(recordRoleReview(process.cwd(),slug,stage,role,JSON.parse(fs.readFileSync(adapter[0]??0,'utf8'))),null,2));
  else if(command==='run')console.log(JSON.stringify(runRoleReview(process.cwd(),slug,stage,role,adapter[0],adapter.slice(1)),null,2));
  else throw new Error('usage: review-independent-role.mjs request|run|record SLUG STAGE ROLE [adapter ...args | response.json]');
}catch(error){console.error(error.message);process.exitCode=1;}
