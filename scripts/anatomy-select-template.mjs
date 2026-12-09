#!/usr/bin/env node
import {presentationKinds,recommendPresentation} from './lib/anatomy-presentation.mjs';
const arg=process.argv.slice(2);
if(!arg.length||arg.includes('--help')){
 console.log('node scripts/anatomy-select-template.mjs '+presentationKinds.join('|')+' [другая задача]');
}else{
 try {console.log(JSON.stringify(recommendPresentation(arg),null,2));}
 catch(e){console.error(e.message);process.exitCode=1;}
}
