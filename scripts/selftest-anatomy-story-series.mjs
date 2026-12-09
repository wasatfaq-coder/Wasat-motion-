import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {checkStorySeriesPlan,checkStorySeriesReview} from './lib/anatomy-story-series.mjs';
const lib=await tsImport('../src/lib/anatomy-story-series.ts',import.meta.url);
const view=await tsImport('../src/components/AnatomyStorySeries.tsx',import.meta.url);
const pos=(x,y)=>({x,y,scale:1,angle:0});
const story={key:'roof',cells:[{color:'dark',at:[2,4]}, {color:'light',at:[3,4]}]};
const piece={id:'roof-tile',receiver:'image-top',payload:story,source:pos(99,220),destination:pos(999,1250),visibleFrom:0,depart:1,arrive:3,holdUntil:4,via:[[99,950]]};
const parts=lib.compileTransfers([piece]);
const frames=[.1,1.8,2.4,3.8].map(t=>lib.transfersAt(parts,t)[0]);
assert.deepEqual(frames.map(p=>p.phase),['source','moving','moving','received']);
assert.equal(frames[0].id,frames[3].id);
assert.equal(frames[0].payload,frames[3].payload);
assert.equal(frames[0].signature,frames[3].signature);
assert.deepEqual(frames[3].position,pos(999,1250));
assert.notDeepEqual(frames[1].position,frames[2].position);
story.cells[0].color='unapproved-change';
assert.equal(frames[1].payload.cells[0].color,'dark');
assert.deepEqual(lib.transfersAt(parts,4.01),[]);
assert.throws(()=>lib.compileTransfers([piece,{...piece}]),/unique/);
assert.throws(()=>lib.compileTransfers([piece,{...piece,id:'other'}]),/receiver/);
assert.throws(()=>lib.compileTransfers([{...piece,holdUntil:3}]),/expected/);
const draw=p=>createElement('path',{d:'M0 0h8',className:p.cells[0].color});
for(const t of [.6,1.7,3.1]){
 const svg=renderToStaticMarkup(createElement(view.TrackedHandoffs,{pieces:parts,seconds:t,draw}));
 assert.match(svg,/data-continuity-id="roof-tile"/);assert.match(svg,/class="dark"/);
 assert.equal([...svg.matchAll(/<path/g)].length,1,'no disappearance/replacement/duplicate at cut');
}
const opening={subject:'roof',varyId:'offset',question:'Какая клетка вспыхнет?',fixed:{shape:'triangle',view:'same',grid:16},
 before:{value:0,outcome:'слева'},after:{value:1,outcome:'справа'},visibleAt:0,askAt:.3,revealAt:1.6,holdUntil:2.7};
const p=lib.compilePrediction(opening);
assert.equal(lib.predictionAt(p,.15).phase,'observe');
assert.equal(lib.predictionAt(p,.5).phase,'predict');
assert.equal(lib.predictionAt(p,1.59).outcomes,null);
assert.deepEqual(lib.predictionAt(p,1.6).outcomes,['слева','справа']);
assert.throws(()=>lib.compilePrediction({...opening,after:opening.before}),/exactly one/);
assert.throws(()=>lib.compilePrediction({...opening,fixed:{offset:1}}),/stay fixed/);
assert.throws(()=>lib.compilePrediction({...opening,askAt:1.9}),/show case/);
const cases=(v,f,k,outcome)=>createElement('title',null,String(outcome??'')+k+f.grid+v);
assert.doesNotMatch(renderToStaticMarkup(createElement(view.PredictionOpening,{plan:p,seconds:.8,drawCase:cases})),/слева|справа/);
assert.match(renderToStaticMarkup(createElement(view.PredictionOpening,{plan:p,seconds:2,drawCase:cases})),/слева/);

const tl={fps:60,scenes:[{id:'one',from:0,durationInFrames:150},{id:'two',from:150,durationInFrames:180}]};
const ev=(id,kind,frame,resultFrame)=>({id,kind,frame,resultFrame});
const sig=parts[0].signature;
const reg={anatomyStyle:{required:true},eventDirection:{required:true,
 scenes:{one:{events:[ev('answer','selection',41,60),ev('emit','transfer',119,140)]},two:{events:[ev('receive','result',3,20)]}},
 storySeries:{enabled:true,opening:{kind:'prediction',scene:'one',event:'answer',observeFrame:1,askFrame:23,revealFrame:60,question:'Кто закрасит клетку?',before:'клетка пустая',after:'клетка подсвечена',
 trial:{changedParameter:'offset',fixed:['view','grid'],resultContrast:'теперь активна только правая клетка'}},
 handoffs:[{id:'handover',method:'match-cut',effect:'выход на крыше меняет окраску матрицы',
  from:{scene:'one',event:'emit',frame:145,parts:[{id:'roof-tile',signature:sig,anchor:{x:510,y:611}}]},
  to:{scene:'two',event:'receive',frame:5,holdThrough:33,parts:[{id:'roof-tile',signature:sig,receiver:'image-top',anchor:{x:515,y:612}}]}}]}}};
const review={storySeries:{opening:{readMuted:true,observedQuestion:'почему клетки реагируют по-разному',observedResult:'правая клетка загорелась',revealFrame:64},
 handoffs:[{id:'handover',readMuted:true,parts:[{id:'roof-tile',sameVisualization:true,receiver:'image-top',effect:'блок лёг в верхнюю часть кадра',beforeFrame:148,afterFrame:173}]}]}};
const check=(fn,obj,change)=>{
 const r=[],copy=structuredClone(obj);change(copy);
 if(fn===checkStorySeriesPlan)fn(copy,tl,(_,m)=>r.push(m));else fn(reg,tl,copy,(_,m)=>r.push(m));
 return r.join(' ');
};
assert.equal(check(checkStorySeriesPlan,reg,()=>{}),'');
assert.match(check(checkStorySeriesPlan,reg,x=>x.eventDirection.storySeries.handoffs[0].to.parts[0].signature='repainted'),/same|identity/);
assert.match(check(checkStorySeriesPlan,reg,x=>x.eventDirection.storySeries.handoffs[0].to.parts[0].anchor.x=978),/matched/);
assert.match(check(checkStorySeriesPlan,reg,x=>x.eventDirection.storySeries.opening.trial.fixed=['offset']),/declared|controls/);
assert.match(check(checkStorySeriesPlan,reg,x=>x.eventDirection.storySeries.opening.askFrame=127),/two seconds/);
assert.equal(check(checkStorySeriesReview,review,()=>{}),'');
assert.match(check(checkStorySeriesReview,review,x=>x.storySeries.handoffs[0].parts[0].effect=''),/receiving effect/);
assert.match(check(checkStorySeriesReview,review,x=>x.storySeries.opening.readMuted=false),/independently/);
console.log('Story series: unchanged SVG payload across shots, controlled opening, adjacent-cue, receiver and proof tests pass');
