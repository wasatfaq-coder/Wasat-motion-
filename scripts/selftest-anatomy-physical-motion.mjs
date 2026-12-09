import assert from 'node:assert/strict';
import {checkPhysicalMotion} from './lib/anatomy-physical-motion.mjs';
const a={layer:'assembly',part:'carriage'},b={layer:'assembly',part:'rail'};
const plan={scenes:{demo:{visualLayers:[{id:'assembly',kind:'mechanism'}]}},
 eventDirection:{scenes:{demo:{events:[{id:'travel',frame:8,resultFrame:50,physicalMotion:{relation:'slide',parts:[a,b],
  before:4,interaction:21,after:52,constraint:'Каретка скользит вдоль закрытых стенок направляющей'}}]}}}};
const timeline={scenes:[{id:'demo',from:100,durationInFrames:60}]};
const review={scenes:[{id:'demo',physicalMotion:[{event:'travel',relation:'slide',parts:[a,b],reviewFrom:100,reviewThrough:159,
 before:{frame:104,observed:'Вначале паз находится возле стопора'},interaction:{frame:121,observed:'Кромка скользит внутри паза справа'},
 after:{frame:152,observed:'Каретка опирается у дальнего ограничителя'},sameVolumes:true,noUnintendedPenetration:true,noFalseGap:true,
 depthReadable:true,contactOrClearance:'Виден зазор только над пазом',projectionEvidence:'Ближняя стенка закрывает нижнюю часть каретки'}]}]};
function check(edit=()=>{}){
 const p=structuredClone(plan),r=structuredClone(review);
 edit(p,r,p.eventDirection.scenes.demo.events[0],r.scenes[0].physicalMotion[0]);
 const errors=[];
 checkPhysicalMotion(p,timeline,r,(_,m)=>errors.push(m));return errors.join('\n');
}
assert.equal(check(),'');
for(const relation of ['mesh','grip','slide','hinge','mount','support','impact','rolling','other-contact'])
 assert.equal(check((p,r,e,v)=>{e.physicalMotion.relation=v.relation=relation;}),'',relation);
assert.equal(check((p,r,e,v)=>{e.physicalMotion.relation=v.relation='free-motion';e.physicalMotion.parts=v.parts=[a];}),'');
assert.match(check((p,r,e)=>{delete e.physicalMotion;}),/record the real motion/);
assert.match(check((p,r,e)=>{e.physicalMotion.parts=[a,a];}),/distinct visible SVG parts/);
assert.match(check((p,r,e)=>{e.physicalMotion.after=21;}),/separate before/);
assert.match(check((p,r,e,v)=>{v.reviewThrough=130;}),/complete exact-export/);
assert.match(check((p,r,e,v)=>{v.noUnintendedPenetration=false;}),/depth, real contact/);
assert.match(check((p,r,e,v)=>{v.noFalseGap=false;}),/depth, real contact/);
assert.match(check((p,r,e,v)=>{v.depthReadable=false;}),/depth, real contact/);
assert.match(check((p,r,e,v)=>{v.interaction.frame=21;}),/complete exact-export/);
assert.match(check((p,r,e)=>{e.physicalMotion={relation:'frontal-only',reason:'Только плоские подписи на экране'};r.scenes[0].physicalMotion=[];}),/volumes are actually static/);
assert.equal(check((p,r,e)=>{e.physicalMotion={relation:'frontal-only',reason:'Только плоские подписи на экране'};r.scenes[0].physicalMotion=[];p.scenes.demo.staticVolumeReason='Рабочая деталь неподвижна на столе';r.scenes[0].volumeWasStatic=true;}),'');
assert.match(check((p,r,e)=>{p.scenes.demo.facelessActors=[{mode:'contact',action:{event:e.id}}];}),/actor prop contact cannot be exempted/);
assert.equal(check((p)=>{p.scenes.demo.visualLayers=[{id:'map',kind:'map'}];}),'','intrinsically flat diagrams remain supported');
console.log('Physical motion release: true volume, independent contacts and clearance across kinds; flat case cannot bypass moving geometry.');
