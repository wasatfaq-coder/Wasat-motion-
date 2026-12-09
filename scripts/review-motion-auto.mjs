#!/usr/bin/env node
import {runMotionAutoReview} from './lib/anatomy-motion-auto-review.mjs';
try{
 const [file]=process.argv.slice(2);
 if(!file)throw new Error('usage: npm run review:motion -- <render.mp4>');
 console.log(JSON.stringify(runMotionAutoReview(file),null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
