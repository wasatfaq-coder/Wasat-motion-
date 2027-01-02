import test from 'node:test';
import assert from 'node:assert/strict';
import {A} from '../src/lib/assembly';
import {buildPilot,pilotProblems,solvePilotDepth,pilotTopics,PILOT_FRAMES,pilotMarkup} from './fixtures/mechanism-invention-pilots';
import {pilotPlan} from './fixtures/mechanism-invention-pilot-plans.mjs';
import {explanationChoiceProblems} from './lib/anatomy-explanation-choice.mjs';
import {mechanismInventionProblems,mechanismInventionDiversityProblems} from './lib/mechanism-invention.mjs';

// Each semantic identifier in the chosen plan resolves to actual names from
// the same Assembly that produces the rendered SVG. No proxy model or fake
// independent role receipt is used.
const bindings={
 'pipeline-delay':{'base':'plinth','rail':'work.guide-left','pusher':'work.pusher','lead-token':'work.item-4','receiver':'receiver-stop'},
 'weighted-evidence':{'base':'plinth','latch':'release-latch','beam':'work.beam','light-weight':'work.left-load','heavy-weight':'work.right-load'},
 'sampling-alias':{'base':'plinth','cam':'work.eccentric','follower':'work.follower'},
} as const;
const frameSamples=new Set([0,20,40,60,90,120,150,240,299]);
const close=(a:number,b:number)=>Math.abs(a-b)<1e-8;
for(const topic of pilotTopics){
 test('authored invention and physical cycle: '+topic,()=>{
   const p=pilotPlan(topic);
   assert.deepEqual(explanationChoiceProblems(p,{version:3}),[]);
   assert.deepEqual(mechanismInventionProblems(p,{scriptScene:{source:['pilot-law']}}),[]);
   const selected=p.invention.candidates.find(c=>c.id===p.invention.selectedCandidateId)!;
   assert.equal(p.invention.candidates.length,3);
   let count=0,lastLead=-Infinity,lastAngle=0;
   const samples:number[]=[];
   for(let f=0;f<PILOT_FRAMES;f++){
     const run=buildPilot(topic,f);
     assert.deepEqual(pilotProblems(run),[],topic+' physical error frame '+f);
     assert.deepEqual(run.a.lint(),[],topic+' geometry lint frame '+f);
     assert.ok(run.a.parts>=30);
     count+=run.node.contacts.length+run.contacts.length;
     // Exact role bindings must resolve unique geometry and drawable items.
     for(const part of selected.parts){
       const id=(bindings[topic] as Record<string,string>)[part.id];
       assert.ok(id,'unbound chosen plan part '+part.id);
       const name=run.a.name+'.'+id,solids=run.a.R.solids.filter((s:{name:string})=>s.name===name);
       assert.equal(solids.length,1,name+' missing/duplicated');
       assert.equal(run.a.R.items.filter((i:{name:string})=>i.name===name).length,1,name+' not drawable');
     }
     if(frameSamples.has(f))assert.deepEqual(solvePilotDepth(run),[],topic+' ray depth conflict frame '+f);
     if(topic==='pipeline-delay'){
       assert.ok(run.node.state.leadX>=lastLead-1e-8,'output moved backward');lastLead=run.node.state.leadX;
       if(run.node.state.advance<6-1e-8)assert.ok(close(lastLead,0),'output moved before four clearances closed');
       assert.equal(run.node.state.contactsEngaged,Math.min(5,Math.floor((run.node.state.advance+1e-8)/1.5)+1));
       let previous=-Infinity;
       for(let n=0;n<5;n++){
         const part=run.a.R.solids.find((s:{name:string})=>s.name===topic+'.work.item-'+n);
         const b=A.boundsOf(part);
         assert.ok(b.min[0]>=previous-1e-8,'carrier collision or overtaking');
         previous=b.max[0];
       }
       if(f===0)assert.ok(close(lastLead,0));
       if(f===PILOT_FRAMES-1){assert.ok(close(lastLead,3));assert.ok(run.contacts.some(c=>c.to===topic+'.work.item-4'&&c.from===topic+'.receiver-stop'));}
     }else if(topic==='weighted-evidence'){
       const angle=run.node.state.angle;
       assert.ok(angle<=lastAngle+1e-8,'heavier arm must move downward after release');lastAngle=angle;
       if(f<=40)assert.ok(close(angle,0),'beam moved before latch withdrew');
       if(f===PILOT_FRAMES-1){assert.ok(angle<-.2);assert.ok(run.contacts.some(c=>c.to===topic+'.travel-stop-ball'&&c.from===topic+'.work.beam'));}
     }else {
       const x=run.node.state.shoeX;
       if(f%60===0)samples.push(x);
       if(f%60===30)assert.ok(close(x,2.5),'follower did not travel between samples');
     }
   }
   assert.ok(count>PILOT_FRAMES*20,'insufficient actual frame contact evidence');
   if(topic==='sampling-alias')assert.deepEqual(samples,[5.5,5.5,5.5,5.5,5.5]);
   assert.notEqual(pilotMarkup(topic,0).svg,pilotMarkup(topic,90).svg,'identical visual states');
   const middle=buildPilot(topic,150);
   assert.deepEqual(solvePilotDepth(middle),[]);
   const fullAudit=middle.a.audit();
   assert.equal(fullAudit.failures,0,fullAudit.report);
 });
}
test('distinct physical candidates; displaced contact and copy of principle rejected',()=>{
 const plans=pilotTopics.map(pilotPlan);
 assert.deepEqual(mechanismInventionDiversityProblems(plans),[]);
 const broken=buildPilot('pipeline-delay',20);
 broken.contacts[0].point=[1000,1000,1000];
 assert.ok(pilotProblems(broken).length,'missing false contact rejection');
 const copy=structuredClone(plans[0]);copy.invention.candidates[1].strategy={...copy.invention.candidates[0].strategy};
 assert.ok(mechanismInventionProblems(copy).some(p=>p.includes('identical driver')),'duplicate strategy allowed');
});
