#!/usr/bin/env node
import {argOf} from './lib/topic.mjs';
import {verifyAppearance} from './lib/appearance-preflight.mjs';
try{
 const identityOnly=process.argv.includes('--identity');
 const r=verifyAppearance(process.cwd(),argOf(process.argv,'topic',null),{identityOnly});
 if(identityOnly)console.log(JSON.stringify(r,null,2));
 else console.log(r?JSON.stringify(r,null,2):'Legacy topic: appearance policy not adopted.');
}catch(e){console.error(e.message);process.exitCode=1;}
