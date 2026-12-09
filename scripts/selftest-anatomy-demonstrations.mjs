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
console.log('Anatomy demonstrations: SVG components use shared geometry/state; control and blind phone-review gates pass');
