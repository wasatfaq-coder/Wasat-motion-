import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
import {checkDemonstrations,checkDemonstrationReview} from './lib/anatomy-demonstrations.mjs';
const {compareOne,progressAt,LiveSection,SameEvent}=await tsImport('../src/components/AnatomyDemonstration.tsx',import.meta.url);
const {rasterTrackAt,rasterDelta,rasterWitness}=await tsImport('../src/samples/gpu-event/GpuRebuilt.tsx',import.meta.url);
const subject={x:0,material:'same',scale:1};
assert.deepEqual(compareOne(subject,'x',13),{key:'x',before:subject,after:{...subject,x:13}});
assert.equal(subject.x,0); assert.throws(()=>compareOne(subject,'x',0));
assert.equal(progressAt(1,1,3),0);assert.equal(progressAt(2,1,3),.5);assert.equal(progressAt(3,1,3),1);
assert.deepEqual(rasterTrackAt(0),Array(9).fill(true));
assert.ok(rasterTrackAt(-2.72).includes(false)&&rasterDelta().lit>0&&rasterDelta().dark>0);
assert.deepEqual(rasterWitness(-2.72),{enters:false,leaves:true});
assert.deepEqual(rasterWitness(0),{enters:true,leaves:false});
const b=[];let calls=0;
SameEvent({t:5,state:()=>({order:++calls}),mechanism:a=>b.push(a),result:a=>b.push(a)});
assert.equal(calls,1);assert.equal(b[0],b[1]);
const point=[2,2,2],positions=[];
LiveSection({id:'cut',registration:point,wide:{tr:'wide',f:p=>(positions.push(p),[10,12])},
 detail:{tr:'close',f:p=>(positions.push(p),[20,24])},crop:{x:0,y:0,width:40,height:40},open:1,
 children:s=>{assert.deepEqual(s.point,[20,24]);return null;}});
assert.equal(positions[0],positions[1]);

const e={id:'go',frame:18,resultFrame:36};
const common={event:'go',subject:'plane',question:'Which cells?',observable:'Cells marked inside'};
const demonstr=[
  {...common,type:'one-variable',variable:'position',before:'left',after:'right',stable:['scale','viewpoint','plane']},
  {...common,type:'live-section',landmark:'die',hiddenAction:'packet arrives',physicalLink:'same pad and trace'},
  {...common,type:'same-event',sharedState:'inside-cell',visibleCause:'triangle covers center',visibleOutput:'cell lit',overlapFrom:12,overlapThrough:55},
];
const tl={fps:60,scenes:[{id:'one',from:420,durationInFrames:120}]};
const reg={eventDirection:{required:true,demonstrations:{enabled:true},scenes:{one:{events:[e],demonstrations:demonstr}}},anatomyStyle:{required:true}};
const review={phoneMute:{width:360,height:640,audio:false,blind:true},scenes:[{id:'one',phoneMute:{understood:true,changed:'pattern shifted',because:'shape moved across centers'},
 demonstrations:demonstr.map(x=>({type:x.type,event:'go',frame:470,observed:'cell pattern shifted',observedControl:'the grid stayed still'}))}]};
function check(fn,obj,edit){const r=[],copy=structuredClone(obj);edit(copy);if(fn===checkDemonstrations)fn(copy,tl,(_,m)=>r.push(m));else fn(reg,tl,copy,(_,m)=>r.push(m));return r.join(' ');}
assert.equal(check(checkDemonstrations,reg,()=>{}),'');
assert.match(check(checkDemonstrations,reg,x=>x.eventDirection.scenes.one.demonstrations[0].stable=['scale']),/viewpoint/);
assert.match(check(checkDemonstrations,reg,x=>x.eventDirection.scenes.one.demonstrations[1].hiddenAction=''),/live interior action/);
assert.match(check(checkDemonstrations,reg,x=>x.eventDirection.scenes.one.demonstrations[2].overlapThrough=36),/visible hold/);
assert.equal(check(checkDemonstrationReview,review,()=>{}),'');
assert.match(check(checkDemonstrationReview,review,x=>x.phoneMute.audio=true),/without audio/);
assert.match(check(checkDemonstrationReview,review,x=>x.scenes[0].phoneMute.because=''),/what changed/);
assert.match(check(checkDemonstrationReview,review,x=>x.scenes[0].demonstrations[0].frame=350),/result frame/);
// New topics require a closed overview → interior → overview sequence for a live section.
const newer=structuredClone(reg), newerReview=structuredClone(review);
newer.eventDirection.demonstrations.liveSectionContinuity='return-v1';
const section=newer.eventDirection.scenes.one.demonstrations[1];
function validate(fn,input, report){
  const messages=[];
  if(fn===checkDemonstrations)fn(input,tl,(_,m)=>messages.push(m));
  else fn(input,tl,report,(_,m)=>messages.push(m));
  return messages.join(' ');
}
assert.match(validate(checkDemonstrations,newer),/return to the same landmark/);
section.returnSection={wideIn:2,inside:12,wideBack:49,readUntil:91,recognizableBy:'contact with a notch beside it',wideResult:'the same contact now pulses',
  timeChanges:[{frame:52,through:81,label:'День 4'}]};
assert.equal(validate(checkDemonstrations,newer),'');
const badCut=edit=>{const reg=structuredClone(newer);edit(reg.eventDirection.scenes.one.demonstrations[1].returnSection);return validate(checkDemonstrations,reg);};
assert.match(badCut(r=>r.inside=18+1),/ordered overview/);
assert.match(badCut(r=>r.wideBack=35),/readable changed outcome/);
assert.match(badCut(r=>r.readUntil=58),/readable changed outcome/);
assert.match(badCut(r=>delete r.timeChanges),/declare time skips/);
assert.match(badCut(r=>r.timeChanges[0].through=59),/readable on-screen time label/);
assert.match(badCut(r=>r.timeChanges[0].label='wow'),/time label/);
assert.equal(badCut(r=>r.timeChanges=[]),'');
const tr=newerReview.scenes[0].demonstrations[1];
assert.match(validate(checkDemonstrationReview,newer,newerReview),/same-landmark recognition/);
tr.returnSection={landmark:'die',wideIn:422,inside:432,wideBack:469,recognizedBy:'same notch beside the contact',
  observedWideResult:'contact now lights up',timeLabelsComplete:true,timeLabels:[{frame:485,read:'День 4'}]};
assert.equal(validate(checkDemonstrationReview,newer,newerReview),'');
const badReview=edit=>{const report=structuredClone(newerReview);edit(report.scenes[0].demonstrations[1]);return validate(checkDemonstrationReview,newer,report);};
assert.match(badReview(t=>t.returnSection.landmark='different-part'),/same-landmark recognition/);
assert.match(badReview(t=>t.returnSection.wideBack=460),/same-landmark recognition/);
assert.match(badReview(t=>t.frame=450),/outcome on return/);
assert.match(badReview(t=>t.returnSection.timeLabels[0].read='День 5'),/viewer to read each time label/);
assert.match(badReview(t=>t.returnSection.timeLabels[0].frame=451),/viewer to read each time label/);
assert.match(badReview(t=>t.returnSection.timeLabelsComplete=false),/unmarked jumps/);
console.log('Anatomy demonstrations: SVG components use shared geometry/state; controls, old formats, same-landmark return and blind phone-review gates pass');
