import fs from 'node:fs';
import {mechanismInventorRequest,recordMechanismInventor,runMechanismInventor,inspectMechanismInventor} from './lib/mechanism-invention-role.mjs';
const [command,slug,first,...args]=process.argv.slice(2);
try{
  const root=process.cwd();
  const result=command==='request'?mechanismInventorRequest(root,slug):
    command==='record'?recordMechanismInventor(root,slug,JSON.parse(fs.readFileSync(first??0,'utf8'))):
    command==='run'?runMechanismInventor(root,slug,first,args):
    command==='status'?inspectMechanismInventor(root,slug):null;
  if(!result)throw new Error('usage: mechanism-invention.mjs request|status SLUG OR record SLUG RESPONSE.json OR run SLUG ADAPTER [...args]');
  console.log(JSON.stringify(result,null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
