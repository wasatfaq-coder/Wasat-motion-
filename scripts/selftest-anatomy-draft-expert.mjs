import assert from 'node:assert/strict';
import {reviewAnatomyDraft} from './lib/anatomy-draft-expert.mjs';

const videoSha256='a'.repeat(64),maker='Wasat Producer',totalFrames=120;
const steps=[
 {id:'open-hatch',part:'Service hatch',from:0,through:59},
 {id:'deliver-tray',part:'Bread tray',from:60,through:119},
];
const report={
 version:1,status:'pass',videoSha256,
 reviewer:{name:'Independent reader',kind:'model',independent:true},
 playback:{width:360,height:640,muted:true,captions:'as-rendered',coverage:[{from:0,through:59},{from:60,through:119}],
  retelling:'The baker opens a hatch, then puts the bread in reach from the street.'},
 steps:[
  {id:steps[0].id,part:steps[0].part,clarity:'clear',captionOnly:false,
   before:{frame:5,observed:'The closed hatch blocks the opening'},
   action:{frame:22,observed:'The hatch rotates around its upper edge'},
   result:{frame:45,observed:'The opening is fully exposed'},
   causalChange:'The swinging hatch removes the physical barrier',
   consequence:'Now the street side has unobstructed access'},
  {id:steps[1].id,part:steps[1].part,clarity:'clear',captionOnly:false,
   before:{frame:65,observed:'The bread waits inside the shop'},
   action:{frame:82,observed:'The baker pushes the tray outward'},
   result:{frame:105,observed:'The tray projects onto the counter'},
   causalChange:'The push moves the bread out of the shop',
   consequence:'A passenger can now see the exposed loaf'},
 ],
};
const input={maker,steps,videoSha256,totalFrames,report};
assert.deepEqual(reviewAnatomyDraft(input),[]);
assert.match(reviewAnatomyDraft({...input,report:undefined}).join('\n'),/review pending/);
const check=(modify,pattern)=>{
 const p=structuredClone(input);
 modify(p);
 assert.match(reviewAnatomyDraft(p).join('\n'),pattern);
};
check(x=>{x.report.status='pending';},/review pending/);
check(x=>{x.report.status='fail';},/did not approve/);
check(x=>{x.report.videoSha256='b'.repeat(64);},/exact MP4 SHA-256/);
check(x=>{x.report.reviewer.name=' WASAT–Producer ';},/different from the maker/);
check(x=>{x.report.reviewer.independent=false;},/independent expert/);
check(x=>{x.report.playback.muted=false;},/whole muted 360×640/);
check(x=>{x.report.playback.coverage[1].from=61;},/contiguous absolute frame coverage/);
check(x=>{x.report.playback.coverage[1].from=59;},/contiguous absolute frame coverage/);
check(x=>{x.report.playback.coverage[1].through=118;},/contiguous absolute frame coverage/);
check(x=>{x.report.playback.retelling='No notes';},/independent retelling/);
check(x=>{x.report.steps[0].captionOnly=true;},/caption-only/);
check(x=>{x.report.steps[1].clarity='unclear';},/unclear/);
check(x=>{x.report.steps[1].part='Service hatch';},/expected focal part/);
check(x=>{x.report.steps[1].action.frame=105;},/ordered absolute frames/);
check(x=>{x.report.steps[1].before.frame=57;},/inside the step/);
check(x=>{x.report.steps[1].before.observed=x.report.steps[1].action.observed;},/distinct before\/action\/result/);
check(x=>{x.report.steps[1].consequence=x.report.steps[1].causalChange;},/distinct visible consequence/);
check(x=>{x.report.steps.pop();},/deliver-tray: independent step observation missing/);
check(x=>{x.report.steps.push(x.report.steps[0]);},/unique expected step/);
check(x=>{x.steps[0].through=1;},/at least three absolute frames/);
check(x=>{x.steps=[];},/expected visual steps/);
console.log('Draft expert: exact MP4, separate reviewer, full muted phone playback and independent causal evidence checked.');
