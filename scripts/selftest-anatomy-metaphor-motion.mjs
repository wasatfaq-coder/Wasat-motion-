import assert from 'node:assert/strict';
import {checkMetaphorMotion} from './lib/anatomy-metaphor-motion.mjs';
const timeline={scenes:[{id:'street',from:80,durationInFrames:120}]};
const reg={scenes:{street:{visualLayers:[{id:'bakery',kind:'object'}]}},eventDirection:{scenes:{street:{
 presentation:{kind:'abstract'},events:[{id:'notice',kind:'reveal',frame:28,resultFrame:47,action:'Хлеб появляется в открытом окне',result:'Прохожий поворачивает голову вслед',
   change:{anchor:'bread',property:'position'}}],
 metaphorMotion:{concept:'Одинаковые интервалы могут вспоминаться по-разному',limit:'Часы не ускоряются от этой разницы',reuseCue:'Повторяется тот же поднос с хлебом',
 parts:[{id:'bread',layer:'bakery',event:'notice',job:'Хлеб становится заметным моментом прогулки',without:'Без появления хлеба нечего узнавать позже'}]}
}}}};
const review={scenes:[{id:'street',metaphorMotion:{mutedPhone:true,subtitlesCanStay:true,limitClear:true,labelsCarryMeaningAlone:false,
 retelling:'Он заметил хлеб и потом его вспомнил',sameCue:'Тот же поднос появляется в обоих моментах',
 parts:[{id:'bread',layer:'bakery',event:'notice',essential:true,onlyLabel:false,before:98,changed:112,after:133,
 actionSeen:'Пекарь выдвигает поднос из окна',effectSeen:'Герой поворачивается к подносу на ходу',
 lostWithoutPart:'Нельзя было бы понять что его отвлекло',identitySeen:'Те же три надреза на батоне'}]}}]};
function check(edit=()=>{}){
 const p=structuredClone(reg),r=structuredClone(review);
 edit(p.eventDirection.scenes.street,r.scenes[0].metaphorMotion,p,r);
 const errors=[];checkMetaphorMotion(p,timeline,r,(_,m)=>errors.push(m));return errors.join('\n');
}
assert.equal(check(),'');
assert.match(check(s=>{s.metaphorMotion.reuseCue=s.metaphorMotion.limit.toUpperCase()+'!!!';}),/map an essential/);
assert.match(check(s=>{s.metaphorMotion.parts[0].without=s.events[0].result;}),/lost causal step/);
assert.match(check(s=>{s.events[0].action='хлеб хлеб хлеб хлеб';}),/lost causal step/);
assert.match(check((s,r)=>{r.parts[0].lostWithoutPart=r.parts[0].effectSeen;}),/what its removal/);
assert.match(check((s,r)=>{r.sameCue=r.retelling;}),/retell/);
assert.match(check(s=>{delete s.metaphorMotion;}),/map an essential/);
assert.match(check(s=>{s.metaphorMotion.parts[0].without='Красивее';}),/lost causal step/);
assert.match(check(s=>{s.events[0].change.property='CAPTION';}),/alone do not count/);
assert.match(check(s=>{delete s.events[0].change;}),/alone do not count/);
assert.match(check(s=>{s.events[0].change.anchor='wrong';}),/alone do not count/);
assert.match(check((s,r,p)=>{p.scenes.street.visualLayers[0].kind='text';}),/alone do not count/);
assert.match(check((s,r)=>{r.parts[0].essential=false;}),/what its removal/);
assert.match(check((s,r)=>{r.parts[0].after=110;}),/exact-video/);
assert.match(check((s,r)=>{r.labelsCarryMeaningAlone=true;}),/subtitles can help/);
assert.match(check((s,r)=>{r.parts[0].identitySeen='';}),/same detail/);
assert.equal(check((s,r,p,q)=>{s.presentation={kind:'assembly'};delete s.metaphorMotion;q.scenes=[];}),'','literal mechanism or diagram is still allowed');
assert.match(check((s,r,p,q)=>{
 s.presentation={kind:'process'};delete s.metaphorMotion;p.scenes.street.mechanism='model';p.mechanisms={model:{depiction:'analogy'}};q.scenes=[];
}),/map an essential/);
assert.match(check((s,r,p)=>{
 s.presentation={kind:'process'};delete s.metaphorMotion;p.scenes.street.mode='mechanism';
}),/map an essential/);
console.log('Metaphor release: rejects ornamental props, caption-only causality and missing replay proof; allows literal diagrams.');
