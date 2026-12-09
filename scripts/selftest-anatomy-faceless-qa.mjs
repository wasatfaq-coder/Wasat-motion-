import assert from 'node:assert/strict';
import {checkFacelessPlan,checkFacelessReview} from './lib/anatomy-faceless-qa.mjs';

const tl={fps:60,totalFrames:360,scenes:[{id:'work',from:0,durationInFrames:150},{id:'point',from:150,durationInFrames:120},{id:'context',from:270,durationInFrames:90}]};
const build=()=>{
  const base={id:'technician',view:'three-quarter',purpose:'техник наглядно фиксирует рукоять',stance:'обе ступни стоят на основании',
    visibleCue:'читаются рабочий жилет и положение кистей'};
  return {facelessQA:{required:true},anatomyStyle:{required:true},codeOnlyVisuals:{required:true,characters:[
    {id:'technician',role:'регулировщик нагрузки',silhouette:'длинная куртка и низкая каска',profile:'двойной козырёк без лица',clothing:'короткая рабочая куртка с полосой',
      designSource:'src/projects/topic/scenes/Actor.tsx',props:['Т-рукоять']},
  ]},eventDirection:{referenceGate:{maker:'Author'},scenes:{work:{events:[{id:'seats',kind:'transform',frame:25,resultFrame:80}]},
    point:{events:[{id:'points',kind:'selection',frame:21,resultFrame:44}]}}},scenes:{
      work:{characters:['technician'],facelessActors:[{...base,mode:'contact',action:{
        event:'seats',before:17,contact:48,result:80,hold:'two-hand',prop:'Т-рукоять',hands:[{side:'left',point:'palm-slot-left'},{side:'right',point:'palm-slot-right'}],
      }}]},
      point:{characters:['technician'],facelessActors:[{...base,mode:'gesture',view:'profile',
        purpose:'жест ведёт взгляд к индикатору',action:{event:'points',before:13,result:44}}]},
      context:{characters:['technician'],facelessActors:[{...base,mode:'still',view:'front',frame:35,purpose:'поза человека даёт масштаб прибору'}]},
    }};
};
const reviewFixture=()=>{
  const proof={id:'technician',sameDesign:true,faceless:true,roleObserved:'поза возле рабочего станка',silhouetteObserved:'широкие плечи и каска',
    profileObserved:'у каски двойной козырёк',costumeObserved:'короткая куртка с полосой',stanceObserved:'обе ступни на основании',
    collisionFree:true,collisionObserved:'локти проходят вне корпуса'};
  const e=(frame,observed)=>({frame,observed});
  return {sha256:'2'.repeat(64),reviewer:{name:'Observer',kind:'model',independent:true},facelessQA:{width:360,height:640,labelsHidden:true},scenes:[
    {id:'work',facelessActors:[{...proof,view:'three-quarter',frame:48,action:{prop:'Т-рукоять',before:e(17,'кисти и рукоять разделены'),
      contact:e(48,'обе кисти зажали рукоять'),result:e(80,'рукоять сдвинула поршень вниз'),hands:[
        {side:'left',point:'palm-slot-left',frame:48,observed:'левая кисть охватывает выемку'},
        {side:'right',point:'palm-slot-right',frame:48,observed:'правая кисть на уступе'},
      ]}}]},
    {id:'point',facelessActors:[{...proof,view:'profile',frame:177,action:{before:e(163,'ладонь опущена вдоль корпуса'),
      result:e(194,'ладонь направлена к верхней отметке'),gestureObserved:'направление ладони совпадает с отметкой'}}]},
    {id:'context',facelessActors:[{...proof,view:'front',frame:305,purposeObserved:'рост человека показывает размер устройства'}]},
  ]};
};
const collect=fn=>{const out=[];fn((level,msg)=>{assert.equal(level,'error');out.push(msg);});return out.join('\n');};
const plan=(mutate=()=>{},timeline=tl)=>{const r=build();mutate(r);return collect(add=>checkFacelessPlan(r,timeline,add));};
const review=(mutate=()=>{})=>{const reg=build(),r=reviewFixture();mutate(r,reg);return collect(add=>checkFacelessReview(reg,tl,r,add));};

assert.equal(plan(),'');
assert.equal(review(),'');
const noActors={facelessQA:{required:true},scenes:{work:{characters:[]}}};
assert.equal(collect(add=>checkFacelessPlan(noActors,tl,add)),'');
assert.equal(collect(add=>checkFacelessReview(noActors,tl,null,add)),'');
assert.equal(plan(r=>{r.facelessQA.required=false;r.scenes.work.facelessActors=[];}),'');
assert.match(plan(r=>{delete r.codeOnlyVisuals.characters[0].profile;}),/silhouette, profile, clothing/);
assert.match(plan(r=>{r.scenes.work.facelessActors=[];}),/no faceless actor staging record/);
assert.match(plan(r=>{r.scenes.work.facelessActors.push(r.scenes.work.facelessActors[0]);}),/exactly one scene record/);
assert.match(plan(r=>{r.scenes.context.facelessActors[0].visibleCue='';}),/visual cue independent/);
assert.match(plan(r=>{r.scenes.context.facelessActors[0].action={prop:'Т-рукоять'};}),/intentional still/);
assert.match(plan(r=>{r.scenes.point.facelessActors[0].action.hold='one-hand';}),/do not claim a prop grip/);
assert.match(plan(r=>{r.scenes.work.facelessActors[0].action.hands.pop();}),/explicitly named hands/);
assert.match(plan(r=>{r.scenes.work.facelessActors[0].action.hands[1].point='palm-slot-left';}),/distinct side and named contact point/);
assert.match(plan(r=>{r.scenes.work.facelessActors[0].action.prop='неизвестный предмет';}),/named declared prop/);
assert.match(plan(r=>{r.scenes.work.facelessActors[0].action.contact=80;}),/strictly between/);
assert.match(plan(r=>{r.eventDirection.scenes.work.events[0].kind='camera';}),/not a crop or title/);
assert.match(plan(r=>{r.scenes.context.facelessActors[0].id='other';}),/exactly one scene record/);
assert.match(plan(r=>{
  r.codeOnlyVisuals.characters.push({...r.codeOnlyVisuals.characters[0],id:'copy',role:'другая роль'});
  r.scenes.context.characters.push('copy');r.scenes.context.facelessActors.push({...r.scenes.context.facelessActors[0],id:'copy'});
}),/reuse the same silhouette/);
assert.match(plan(()=>{}, {...tl,scenes:tl.scenes.slice(0,2)}),/timed scene/);

assert.match(review(r=>{r.facelessQA.labelsHidden=false;}),/hiding character names/);
assert.match(review(r=>{r.scenes[0].facelessActors[0].faceless=false;}),/preserve the faceless design/);
assert.match(review(r=>{r.scenes[1].facelessActors[0].view='front';}),/preserve the faceless design/);
assert.match(review(r=>{r.scenes[0].facelessActors[0].costumeObserved='';}),/silhouette, profile and costume/);
assert.match(review(r=>{r.scenes[0].facelessActors[0].collisionFree=false;}),/collision\/occlusion/);
assert.match(review(r=>{r.scenes[0].facelessActors[0].action.result.frame=79;}),/planned absolute frames/);
assert.match(review(r=>{r.scenes[0].facelessActors[0].action.contact.observed='кисти и рукоять разделены';}),/exact-frame contact evidence/);
assert.match(review(r=>{r.scenes[0].facelessActors[0].action.hands.pop();}),/both sides/);
assert.match(review(r=>{r.scenes[0].facelessActors[0].action.hands[0].frame=47;}),/visible hand on its own prop contact point/);
assert.match(review(r=>{r.scenes[1].facelessActors[0].action.before.frame=13;}),/absolute frames/);
assert.match(review(r=>{r.scenes[1].facelessActors[0].action.prop='Т-рукоять';}),/not a simulated grip/);
assert.match(review(r=>{r.scenes[2].facelessActors[0].purposeObserved='';}),/still appearance needs its visual purpose/);
assert.match(review(r=>{r.scenes.pop();}),/missing independent character scene review/);
assert.match(review(r=>{r.reviewer.name='AUTHOR';}),/independent reviewer/);
console.log('Faceless Anatomy QA: actor continuity, visible role and silhouette, two-hand contact, stance/collision evidence and non-contact roles');
