import assert from 'node:assert/strict';
import {checkConstructionDetailPlan,checkConstructionDetailReview} from './lib/anatomy-construction-detail.mjs';

const sha='a'.repeat(64);
const story={scenes:[{id:'one',from:0,durationInFrames:20},{id:'two',from:20,durationInFrames:10}]};
const layers=[{id:'press',kind:'mechanism'}];
const base={layer:'press',part:'case',form:'other',modelParts:['case'],purpose:'Держит двигатель над рабочей площадкой',
 geometry:'Цельный корпус из двух стенок',mount:{relation:'base',constraint:'Обе стенки опираются на основание'},
 mapping:'Наглядное окно показывает только предъявленные слова',without:'Непонятно откуда выходят напечатанные слова'};
const screw={layer:'press',part:'screw',form:'thread',modelParts:['spindle','thread'],purpose:'Опускает печатную плиту по оси',
 geometry:'Непрерывная винтовая линия идёт вокруг стержня',mount:{relation:'drive',target:'press/case',constraint:'Винт проходит соосно через неподвижную гайку'},
 dynamic:true,event:'print',motion:'Винт вращается и опускает плиту',before:'Плита находится над чистой бумагой',after:'На бумаге видно напечатанное слово',
 mapping:'Образ формирует список предъявленных слов',without:'Пропадёт видимый момент предъявления слова'};
const assembly={version:1,parts:[base,screw],handoff:{kind:'new',why:'Новый предмет впервые появляется целиком'},
 concept:'Показываем какие слова были предъявлены',limit:'Мозг не работает как буквальная машина'};
const plan={scenes:{
 one:{mode:'mechanism',visualLayers:layers,constructionDetail:assembly},
 two:{mode:'schematic',visualLayers:[{id:'summary',kind:'text'}],constructionDetail:{version:1,parts:[],flatReason:'Итоговая подпись сама по себе плоская',handoff:{kind:'new',from:'one',why:'Итоговая надпись сменяет показанный механизм'}}},
},eventDirection:{scenes:{one:{events:[{id:'print',physicalMotion:{parts:[base,screw]}}]}}}};
const partProof=d=>({...d,mountTarget:d.mount.target??null,mountRelation:d.mount.relation,formReadable:true,
 supportReadable:true,noFalseGap:true,noUnintendedPenetration:true,continuousHelix:true,riseReadable:true,axisAligned:true,
 close:{frame:5,observed:'Видно соединение на ближней стороне'},
 connectionSeen:'Винт входит в закреплённый держатель',
 before:{frame:3,observed:d.before},action:{frame:5,observed:d.motion},after:{frame:10,observed:d.after},
 motionPhysicallyConsistent:true,meaningSeen:'Показывает появление именно этого слова',whatRemovalLoses:'Не станет понятно откуда появилось слово'});
const packet={version:1,sha256:sha,status:'pass',reviewer:{independent:true,kind:'model',name:'fixture'},
 phoneWidth:360,phoneHeight:640,openFindings:[],scenes:[
  {id:'one',reviewFrom:0,reviewThrough:19,framesReviewed:20,parts:[partProof(base),partProof(screw)],hidden:[],
   observation:'Стержень непрерывен на ближней стороне',mutedCauseReadable:true,analogyLimitClear:true,retelling:'Нажим создаёт отпечаток на бумаге'},
  {id:'two',reviewFrom:20,reviewThrough:29,framesReviewed:10,parts:[],hidden:[],noBuiltVolume:true,
   flatEvidence:'Никаких построенных деталей рядом нет',observation:'Итоговая подпись на простом фоне'},
 ]};
const test=(mutate=()=>{},mode='review')=>{
 const d=structuredClone(plan),r=structuredClone(packet),errors=[];
 mutate(d,r);
 const add=(_,m)=>errors.push(m);
 if(mode==='review')checkConstructionDetailReview(d,story,r,sha,add);
 else checkConstructionDetailPlan(d,story,add,{lookup:()=>new Set(['case','spindle','thread',...(mode==='missing'?['loose-nut']:[])])});
 return errors.join('\n');
};
assert.equal(test(),'');
assert.equal(test(()=>{},'plan'),'');
assert.match(test(()=>{},'missing'),/modeled detail not covered: loose-nut/);
assert.match(test(d=>d.scenes.one.constructionDetail.parts[1].modelParts.push('phantom'),'plan'),/does not exist/);
assert.match(test(d=>{d.scenes.one.constructionDetail.parts.pop();}),/binding missing/);
assert.match(test(d=>{d.scenes.one.constructionDetail.parts[1].mount.target='press/absent';}),/different registered part/);
assert.match(test(d=>{d.scenes.one.constructionDetail.parts[0].mount={relation:'fixed',target:'press/screw',constraint:'Лишний монтаж опирается на винт'};}),/cyclic supports/);
assert.match(test(d=>{delete d.scenes.one.constructionDetail.parts[1].mapping;}),/removal would lose/);
assert.match(test(d=>{d.scenes.one.constructionDetail.parts[1].modelParts=null;}),/bind each model part/);
assert.match(test(d=>{d.scenes.one.constructionDetail.parts[1].form='other';}),/specialized thread checks/);
assert.match(test(d=>{d.scenes.two.constructionDetail.handoff.kind='same';}),/both sides/);
assert.match(test((d,r)=>{r.scenes.pop();}),/scene omitted/);
assert.match(test((d,r)=>{r.scenes[0].framesReviewed=19;}),/every frame/);
assert.match(test((d,r)=>{r.scenes[0].parts[1].continuousHelix=false;}),/show the actual shape/);
assert.match(test((d,r)=>{r.scenes[0].parts[1].riseReadable=false;}),/show the actual shape/);
assert.match(test(d=>{d.scenes.one.constructionDetail.parts[1].modelParts=['crank'];}),/specialized handle checks/);
const crankProof=(distinct)=>test((d,r)=>{
 const p=d.scenes.one.constructionDetail.parts[1];
 p.modelParts=['crank'];p.form='handle';
 Object.assign(r.scenes[0].parts[1],{endConnectionVisible:true,gripDistinctFromLever:distinct});
});
assert.equal(crankProof(true),'');
assert.match(crankProof(false),/show the actual shape/);
assert.match(test((d,r)=>{r.scenes[0].parts[1].after.frame=5;}),/separate before/);
assert.match(test((d,r)=>{r.scenes[0].parts.pop();}),/detail not independently reviewed/);
assert.match(test((d,r)=>{r.sha256='b'.repeat(64);}),/exact MP4 hash/);
assert.match(test((d,r)=>{r.openFindings.push('шайбы вместо резьбы');}),/zero open findings/);
console.log('Construction detail: actual parts, mounts, helix, handoff, metaphor meaning, every frame and exact review are mandatory.');
