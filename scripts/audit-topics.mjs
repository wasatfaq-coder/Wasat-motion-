#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';

const dirs=fs.existsSync('projects')?fs.readdirSync('projects',{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name).sort():[];
if(!dirs.length) console.log('No topic directories in this checkout; shared core is audited separately.');
for(const slug of dirs){
 console.log(`== ${slug} ==`);
 const result=spawnSync(process.execPath,['scripts/audit.mjs','--topic',slug],{stdio:'inherit'});
 if(result.error){console.error(result.error.message);process.exit(1);}
 if(result.status!==0)process.exit(result.status??1);
}
