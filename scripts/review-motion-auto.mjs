#!/usr/bin/env node
import fs from 'node:fs';
import {parseArgs} from 'node:util';
import {acceptHostMotionNotes,runMotionAutoReview} from './lib/anatomy-motion-auto-review.mjs';
try{
 const {values,positionals}=parseArgs({allowPositionals:true,options:{provider:{type:'string'},out:{type:'string'},accept:{type:'string'}}});
 if(positionals.length!==1)throw new Error('usage: npm run review:motion -- <render.mp4> [--provider host|auto|claude] [--out folder] [--accept notes.json]');
 const [file]=positionals;
 const result=values.accept?acceptHostMotionNotes(file,JSON.parse(fs.readFileSync(values.accept,'utf8')),{out:values.out}):
    runMotionAutoReview(file,{out:values.out,provider:values.provider});
 console.log(JSON.stringify(result,null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
