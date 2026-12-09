import assert from 'node:assert/strict';
import {checkAnatomyReferencePlan,checkAnatomyReferenceReview,referenceAxes} from './lib/anatomy-reference-gate.mjs';

const tl={fps:60,totalFrames:420,scenes:[{id:'movement',from:0,durationInFrames:240},{id:'comparison',from:240,durationInFrames:180}]};
const references=[{id:'touchscreen',url:'https://www.instagram.com/reel/DeW3kuNM2v5/'}];
const make=(mode='voiced')=>{
  const clause=(text)=>mode==='voiced'?{clause:text}:{};
  const e=(id,kind,frame,resultFrame)=>({id,kind,frame,resultFrame});
  return {anatomyStyle:{required:true},eventDirection:{required:true,referenceGate:{enabled:true,mode,maker:'Cut author',references,
    targets:referenceAxes.map((axis,i)=>({axis,reference:'touchscreen',seconds:5+i,standard:'The reference gives the visible result beside the mechanism'}))},scenes:{
    movement:{events:[e('hit','transfer',30,55),e('fills','change',144,200)],referenceBeats:[
      {id:'lead',from:0,through:15,kind:'pause',reason:'Без речи виден исходный пустой резервуар'},
      {id:'arrives',from:16,through:90,kind:'change',event:'hit',before:'контакт разомкнут',after:'контакт замкнут',...clause('Сигнал достиг контакта.')},
      {id:'hold',from:91,through:126,kind:'hold',refersTo:'arrives',reason:'Даём прочесть изменение состояния контакта'},
      {id:'fills',from:127,through:239,kind:'change',event:'fills',before:'резервуар пуст',after:'резервуар заполнился',...clause('Затем резервуар заполняется.')},
    ]},
    comparison:{events:[e('changes','result',60,125)],referenceBeats:[
      {id:'reprise',from:0,through:36,kind:'reprise',refersTo:'fills',reason:'Тот же уровень связан с новым примером',...clause('Уровень поднялся.')},
      {id:'level',from:37,through:159,kind:'change',event:'changes',before:'уровни одинаковые',after:'при том же входе один уровень выше',...clause('Разница видна сразу.')},
      {id:'pause',from:160,through:179,kind:'pause',reason:'Осмысленная пауза сохраняет результат на экране'},
    ]},
  }}};
};
const fixtureReview=(reg)=>{
  const mode=reg.eventDirection.referenceGate.mode,voiced=mode==='voiced';
  let heardClauseCount=0;
  const scenes=tl.scenes.map(s=>{
    const sc=reg.eventDirection.scenes[s.id];
    const referenceBeats=sc.referenceBeats.map(q=>{
      const r={id:q.id,observed:'В этой фазе я различил видимое состояние объекта'};
      const start=s.from+q.from,through=s.from+q.through;
      if(q.clause!=null){
        heardClauseCount++;
        Object.assign(r,{heardClause:q.clause,heardFrom:start+1,heardThrough:through-1});
      }
      if(q.kind!=='change')return {...r,evidenceFrame:start,exceptionVerified:true,noNewClaim:true};
      const e=sc.events.find(v=>v.id===q.event);
      const n=(frame,evidence)=>({frame:s.from+frame,evidence});
      return {...r,stateChanged:true,cameraOnly:false,before:n(e.frame-1,'the contact is visibly apart'),change:n(e.frame+1,'the gap is closing'),after:n(e.resultFrame,'connected lines now appear below'),
        ...(q.clause!=null?{heardAnchorFrame:s.from+e.frame+1}:{})};
    });
    return {id:s.id,referenceBeats};
  });
  return {sha256:'2'.repeat(64),reviewer:{name:'Separate reviewer',independent:true,kind:'model'},scenes,
    referenceGate:{coldMuteFirst:true,fullPlayback:true,width:360,height:640,soundReviewed:voiced,voicePresent:voiced,decodedFrames:420,
      playback:[{from:0,through:419}],soundPlayback:voiced?[{from:0,through:419}]:[],heardClauseCount,
      retelling:'Я увидел, как сигнал включил питание и показал разницу',
      original:{palette:true,assets:true,evidence:'В кадре авторская графика и нейтральная палитра Anatomy'},
      unmappedClauses:[],findings:[],
      axes:referenceAxes.map((axis,i)=>({axis,verdict:'meets',reference:'touchscreen',seconds:5+i,frame:64+i,
        comparison:'Наглядное замыкание контакта заменяет похожее переключение в референсе'}))}};
};
const collect=(fn)=>{const a=[];fn((kind,m)=>{assert.equal(kind,'error');a.push(m);});return a.join('\n');};
const plan=(mutate=()=>{},mode='voiced',timeline=tl)=>{const reg=make(mode);mutate(reg.eventDirection,reg);return collect(add=>checkAnatomyReferencePlan(reg,timeline,add));};
const review=(mutate=()=>{},mode='voiced')=>{const reg=make(mode),r=fixtureReview(reg);mutate(r,reg);return collect(add=>checkAnatomyReferenceReview(reg,tl,r,add));};
assert.equal(plan(),'');
assert.equal(plan(()=>{},'silent'),'');
assert.equal(plan(()=>{},null,{fps:60,totalFrames:0,scenes:[]}), '');
assert.equal(plan(e=>{e.referenceGate.enabled=false;e.scenes={};}), '');
assert.match(plan(e=>{e.referenceGate.maker='';}),/maker identity/);
assert.match(plan(e=>{e.scenes.movement.referenceBeats[1].from=17;}),/uncovered or overlapping/);
assert.match(plan(e=>{e.scenes.movement.referenceBeats[1].before='контакт замкнут!';}),/distinct visible/);
assert.match(plan(e=>{e.scenes.movement.events[0].kind='camera';}),/camera move alone/);
assert.match(plan(e=>{e.scenes.movement.events[0].change={property:'zoom'};}),/camera move alone/);
assert.match(plan(e=>{e.referenceGate.targets.pop();}),/missing comparison axis/);
assert.match(plan(e=>{e.scenes.comparison.referenceBeats[0].refersTo='hold';}),/earlier concrete change/);
assert.match(plan(e=>{const b=e.scenes.movement.referenceBeats;b[2].through=190;b[3].from=191;}),/at most 1.6 s/);
assert.match(plan(e=>{e.scenes.movement.referenceBeats[0].clause='Скрытая новая мысль';}),/no narrated clause/);
assert.match(plan(e=>{e.scenes.movement.referenceBeats[1].clause='нет звука';},'silent'),/do not invent/);
assert.match(plan(()=>{},'voiced',{...tl,totalFrames:421}),/totalFrames/);

assert.equal(review(),'');
assert.equal(review(()=>{},'silent'),'');
const effects=make('silent'), effectsReview=fixtureReview(effects), withEffects={...tl,hasAudio:true};
assert.match(collect(add=>checkAnatomyReferenceReview(effects,withEffects,effectsReview,add)),/entire sounded playback/);
effectsReview.referenceGate.soundReviewed=true;
effectsReview.referenceGate.soundPlayback=[{from:0,through:419}];
assert.equal(collect(add=>checkAnatomyReferenceReview(effects,withEffects,effectsReview,add,{strict:true})), '');
effectsReview.referenceGate.findings.push({severity:'minor',status:'open',finding:'Контур закрывает шарнир в момент захвата'});
assert.match(collect(add=>checkAnatomyReferenceReview(effects,withEffects,effectsReview,add,{strict:true})),/open minor/);
assert.match(review(r=>{r.referenceGate.fullPlayback=false;}),/entire exact export/);
assert.match(review(r=>{r.referenceGate.playback=[{from:0,through:221},{from:223,through:419}];}),/entire exact export/);
assert.match(review(r=>{r.referenceGate.decodedFrames=421;}),/entire exact export/);
assert.match(review(r=>{r.referenceGate.soundPlayback=[];}),/entire sounded playback/);
assert.match(review(r=>{r.reviewer.name=' CUT AUTHOR ';}),/different from the maker/);
assert.match(review(r=>{r.sha256='draft';}),/exact export SHA256/);
assert.match(review(r=>{r.referenceGate.original.palette=false;}),/not copying/);
assert.match(review(r=>{r.referenceGate.axes[0].seconds=22;}),/fixed reference/);
assert.match(review(r=>{r.referenceGate.axes[2].verdict='below';}),/below/);
assert.match(review(r=>{r.referenceGate.axes[2].verdict='unverified';}),/unverified/);
assert.match(review(r=>{r.referenceGate.unmappedClauses=['не показанный тезис'];}),/unmapped clauses/);
assert.match(review(r=>{r.referenceGate.findings.push({severity:'major',status:'open',finding:'Три цветных слоя закрывают действие на телефоне'});}),/open major/);
assert.match(review(r=>{r.scenes[0].referenceBeats.splice(3,1);}),/unreviewed beat/);
assert.match(review(r=>{r.scenes[0].referenceBeats[1].heardThrough=92;}),/timecode the entire heard clause/);
assert.match(review(r=>{r.scenes[0].referenceBeats[1].heardAnchorFrame=80;}),/own visible action/);
assert.match(review(r=>{r.scenes[0].referenceBeats[1].cameraOnly=true;}),/not camera movement only/);
assert.match(review(r=>{r.scenes[0].referenceBeats[1].after.frame=54;}),/before\/change\/after/);
assert.match(review(r=>{const b=r.scenes[0].referenceBeats[1];b.change.evidence=b.before.evidence;}),/before\/change\/after/);
assert.match(review(r=>{r.scenes[1].referenceBeats[0].noNewClaim=false;}),/does not hide a new clause/);
assert.match(review(r=>{r.referenceGate.heardClauseCount=2;}),/independently counted/);
console.log('Anatomy reference gate: full authored lane, cold/playback evidence, every clause, matched axes and fail-closed verdicts');
