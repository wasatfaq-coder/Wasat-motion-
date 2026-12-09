import assert from 'node:assert/strict';
import {checkDirectorCardPlan,checkDirectorCardReview} from './lib/anatomy-director-card.mjs';

const lead = {id:'intro',from:0,durationInFrames:30};
const action = {id:'trial',from:30,durationInFrames:90};
const timeline = {fps:60,scenes:[lead,action]};
const hook = {id:'ask',kind:'reveal',input:'first empty slot',action:'a striped marker appears',
  result:'the slot shows the test state',frame:4,resultFrame:6};
const event = {id:'hit',kind:'transfer',input:'ball approaches the gate',action:'ball lifts the weighted flap',
  result:'ball rolls out through the channel',frame:10,resultFrame:20};
const card = {event:'hit',leadIn:{frame:5,visible:'mouth closed and ball still outside'},
  actionFrame:10,resultFrame:20,holdThrough:41,focus:'gate and bright ball',
  negativeSpace:'keep channel exit clear at lower right',avoid:['do not hide the foot of the flap','do not crop the exit'],
  loop:{startFrame:48,endFrame:69,returnedCue:'echo the stripe from the opening'},
  smear:{startFrame:1,endFrame:4,target:'transition-edge',purpose:'two-dimensional opening matte'}};
const first = {...card,event:'ask',leadIn:{frame:2,visible:'the test socket is empty before the marker arrives'},
  actionFrame:4,resultFrame:6,holdThrough:27};
delete first.loop;
delete first.smear;
const register = {anatomyStyle:{required:true},eventDirection:{required:true,directorCard:{required:true},scenes:{
  intro:{events:[hook],directorCard:first},
  trial:{events:[event],directorCard:card},
}}};
const proof = {event:'hit',leadInFrame:35,actionFrame:40,resultFrame:50,holdThrough:71,
  observedBefore:'the flap rests in the path with the ball to its left',
  observedAction:'the leading edge of the ball knocks the flap upward',
  observedResult:'the ball travels past the flap and appears at the exit',
  focusAndSpace:'neutral lower right lets the exit result stay visible',avoided:true,
  loop:{startFrame:78,endFrame:99,observed:'stripe on the edge comes back after the exit',resultStayedClear:true},
  smear:{startFrame:31,endFrame:34,observed:'only the outer matte moved, the flap outline stayed crisp',decorativeOnly:true}};
const proofFirst = {event:'ask',leadInFrame:2,actionFrame:4,resultFrame:6,holdThrough:27,
  observedBefore:'socket rim surrounds a dark opening',observedAction:'marker crosses the lip',
  observedResult:'the stripes remain centered in the socket',
  focusAndSpace:'nothing distracts from the middle slot',avoided:true};
const report = {phoneMute:{width:360,height:640,audio:false,blind:true,labelsHidden:false},scenes:[
  {id:'intro',directorCard:proofFirst},{id:'trial',directorCard:proof},
]};

const errors = (fn,...args) => {
  const log = [];
  fn(...args,(level,message)=>log.push({level,message}));
  assert.ok(log.every(e=>e.level==='error'));
  return log.map(e=>e.message).join('\n');
};
const plan = (r=register,t=timeline) => errors(checkDirectorCardPlan,r,t);
const review = (x=report,t=timeline,r=register) => errors(checkDirectorCardReview,r,t,x);
const withCard = change => {
  const r = structuredClone(register);
  Object.assign(r.eventDirection.scenes.trial.directorCard,change);
  return r;
};
const withProof = change => {
  const r = structuredClone(report);
  Object.assign(r.scenes[1].directorCard,change);
  return r;
};
assert.equal(plan(),'');
assert.equal(review(),'','muted first review does not require hidden labels');
assert.equal(plan({eventDirection:{directorCard:{required:false}}},{}),'');
assert.equal(review({}, {}, {}),'');
assert.match(plan(register,{fps:60,scenes:[]}),/nonempty timed scenes/);
assert.equal(plan(register,{fps:60,totalFrames:0,scenes:[]}),'','an explicitly empty new scaffold may be prepared without cards');
assert.match(plan(register,{fps:60,scenes:[lead,{...action,from:20}]}),/ordered/);
assert.match(plan(withCard({resultFrame:21})),/exact named/);
assert.match(plan(withCard({leadIn:{frame:10,visible:'ball and closed flap'}})),/setup before/);
assert.match(plan(withCard({holdThrough:40})),/result hold/);
assert.match(plan(withCard({negativeSpace:card.focus})),/negative space/);
assert.match(plan(withCard({avoid:[]})),/pitfall to avoid/);
assert.match(plan(withCard({avoid:[card.avoid[0],card.avoid[0]]})),/distinct pitfall/);
assert.equal(plan(withCard({avoid:card.avoid[0]})),'','one authored pitfall can be expressed as a string');
assert.match(plan(withCard({event:'missing'})),/exactly one linked/);
for (const kind of ['camera','caption','decoration']) {
  const r = structuredClone(register);
  r.eventDirection.scenes.trial.events[0].kind=kind;
  assert.match(plan(r),/meaningful event/);
}
const later = withCard({});
later.eventDirection.scenes.trial.events.push({...event,id:'another',frame:60,resultFrame:70});
assert.match(plan(later),/overlapping another/);
assert.match(plan(withCard({loop:{...card.loop,startFrame:41}})),/only after/);
assert.match(plan(withCard({smear:{...card.smear,target:'hand'}})),/decorative transition/);
assert.match(plan(withCard({smear:{...card.smear,startFrame:0}})),/≤0.08s/);
assert.match(plan(withCard({smear:{...card.smear,startFrame:5,endFrame:7}})),/before the lead-in/);

assert.match(review(withProof({actionFrame:10})),/export frames/,'local frame is not export frame');
assert.match(review(withProof({resultFrame:1e9})),/export frames/);
assert.match(review(withProof({observedResult:proof.observedAction})),/distinct observed/);
assert.match(review(withProof({holdThrough:70})),/sustained/);
assert.match(review(withProof({loop:{...proof.loop,resultStayedClear:false}})),/retained result/);
assert.match(review(withProof({smear:{...proof.smear,decorativeOnly:false}})),/decorative pixels/);
assert.match(review({...report,phoneMute:{...report.phoneMute,audio:true}}),/blind and muted/);
assert.match(review({...report,scenes:[...report.scenes,report.scenes[1]]}),/distinct observed/);
const minimal = withCard({loop:undefined,smear:undefined});
assert.equal(plan(minimal),'');
assert.equal(review(withProof({loop:undefined,smear:undefined}),timeline,minimal),'');
assert.match(review(report,timeline,minimal),/planned loop/,'unexpected reviewer-only loop may not pass');
console.log('Director Card: named setup/action/result and hold; phone-muted proof, safe post-result loop, decorative-only smear, and fail-closed timing passed');

const finishSettings = structuredClone(register);
finishSettings.eventDirection.directorCard.finishRequired = true;
const physical = {
  subject:'Gate assembly',kind:'physical',treatment:'projected-svg',
  details:[{id:'pinned-hinge',feature:'exposed pin and bracket',role:'lets the flap pivot from the frame'},
    {id:'counterweight',feature:'weight fixed to the lower arm',role:'pulls the flap back to the stop'}],
  phoneFraming:'the hinge and counterweight both stay clear of labels at phone size',
};
const flat = {
  subject:'Test-state panel',kind:'intrinsically-flat',treatment:'flat-svg',
  flatReason:'real markings printed on the flat test-state panel',
  details:[{id:'socket-outline',feature:'striped opening outline',role:'indicates the marker entry boundary'},
    {id:'state-marker',feature:'diagonal marker lines',role:'give the occupied state a unique pattern'}],
  phoneFraming:'show both markings large enough without widening the diagram borders',
};
finishSettings.eventDirection.scenes.intro.focalSubject = flat.subject;
finishSettings.eventDirection.scenes.trial.focalSubject = physical.subject;
assert.match(plan(finishSettings),/needs its focal subject fully drawn/);
finishSettings.eventDirection.scenes.intro.directorCard.finish = flat;
finishSettings.eventDirection.scenes.trial.directorCard.finish = physical;
assert.equal(plan(finishSettings),'','a genuinely flat diagram is permitted');
const mechanismInDisguise=structuredClone(finishSettings);
mechanismInDisguise.scenes={intro:{mode:'mechanism'}};
assert.match(plan(mechanismInDisguise),/focal subject fully drawn/);
const solidHeroInDisguise=structuredClone(finishSettings);
solidHeroInDisguise.scenes={intro:{mode:'literal',objects:[{id:'pump',role:'hero'}]}};
assert.match(plan(solidHeroInDisguise),/focal subject fully drawn/);
const changeFinish = change => {
  const r = structuredClone(finishSettings);
  Object.assign(r.eventDirection.scenes.trial.directorCard.finish, change);
  return r;
};
assert.match(plan(changeFinish({treatment:'flat-svg'})),/projected SVG/);
assert.match(plan(changeFinish({treatment:'placeholder-icon'})),/projected SVG/);
assert.match(plan(changeFinish({subject:'A generic gate icon'})),/focal subject/);
assert.match(plan(changeFinish({details:[physical.details[0]]})),/2–3 distinct/);
assert.match(plan(changeFinish({details:[physical.details[0],{...physical.details[1],id:physical.details[0].id}]})),/2–3 distinct/);
assert.match(plan(changeFinish({phoneFraming:''})),/phone-framing/);
const missingReason = structuredClone(finishSettings);
delete missingReason.eventDirection.scenes.intro.directorCard.finish.flatReason;
assert.match(plan(missingReason),/intrinsically flat/);
assert.match(review(report,timeline,finishSettings),/needs independent finish proof/);

const craftProof = (spec, frame) => ({
  subject:spec.subject,kind:spec.kind,treatment:spec.treatment,frame,
  details:spec.details.map(d => ({id:d.id,observed:`visible ${d.feature} in its working position`})),
  phoneFraming:'both small lines remained distinct at the read hold',consistent:true,noPlaceholder:true,
});
const finished = structuredClone(report);
finished.scenes[0].directorCard.finish = craftProof(flat,6);
finished.scenes[1].directorCard.finish = craftProof(physical,50);
assert.equal(review(finished,timeline,finishSettings),'');
const changeReceipt = change => {
  const r = structuredClone(finished);
  Object.assign(r.scenes[1].directorCard.finish, change);
  return r;
};
for (const bad of [{frame:20},{frame:51},{frame:1e9},{consistent:false},{noPlaceholder:false},{phoneFraming:''},
  {details:[craftProof(physical,50).details[0]]},{treatment:'flat-svg'},{subject:'Generic icon'}]) {
  assert.match(review(changeReceipt(bad),timeline,finishSettings),/needs independent finish proof/);
}
console.log('Director Card finish: familiar projected subjects and true-flat exceptions, distinct construction evidence, exact result frame and independent consistency passed');
