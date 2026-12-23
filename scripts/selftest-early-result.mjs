import assert from 'node:assert/strict';
import {actionEvidence, actionPlanProblems} from './lib/action-evidence.mjs';
const scene={id:'signal',from:0,durationInFrames:90};
const ev={id:'arrival',frame:10,resultFrame:50,evidenceBox:[240,900,480,1200],
  change:{focus:{part:'receiver'},visibleThrough:65},
  resultWitness:{part:'receiver',box:[240,900,420,1080],direction:'lighter',notBefore:45}};
const direction={events:[ev],referenceBeats:[{kind:'change',event:'arrival'}]};
for(const mode of ['correct','early','static','flash']){
 const r=actionEvidence(scene,direction,true);
 for(let f=0;f<90;f++){
  const frame=Buffer.alloc(90*160,70);
  const on=mode==='early'?f>=25:mode==='correct'?f>=45:mode==='flash'?f===50:false;
  if(on)for(let y=75;y<90;y++)frame.fill(200,90*y+20,90*y+35);
  // Unrelated action in the broad region can never prove a receiver state.
  frame[90*98+30+f%4]=200;
  r.add(f,frame);
 }
 const p=r.results[0].problem;
 if(mode==='correct')assert.equal(p,null);
 else if(mode==='early')assert.match(p,/before declared arrival/);
 else assert.match(p,/no persistent change/);
}
assert.match(actionPlanProblems(scene,{...direction,events:[{...ev,resultWitness:{...ev.resultWitness,notBefore:51}}]})[0],/notBefore/);
console.log('Early receiver, static receiver, flash, correct arrival and invalid schedule checked.');
