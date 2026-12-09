import assert from 'node:assert/strict';
import {checkAnatomyTrackSync,checkAnatomyTrackSyncReview} from './lib/anatomy-track-sync.mjs';

const tl={fps:60,scenes:[{id:'motion',from:0,durationInFrames:210},{id:'contrast',from:210,durationInFrames:210}]};
const setup=(mode='voiced')=>{
  const e={id:'covers',kind:'selection',frame:55,resultFrame:80,change:{visibleThrough:120}};
  const coverage={event:'covers',phase:'result',frame:80,through:105,silentCue:'клетки внутри контура становятся темнее'};
  const compare={event:'changes',phase:'action',frame:40,through:100,silentCue:'вторая корзина больше первой'};
  const speech=(c,words,spokenFrom,spokenThrough)=>mode!=='voiced'?c:{...c,words,spokenFrom,spokenThrough};
  return {anatomyStyle:{required:true},eventDirection:{required:true,trackSync:{enabled:true,mode},scenes:{
    motion:{events:[e],speechCues:[speech(coverage,'клетки включились',75,85)]},
    contrast:{events:[{id:'changes',kind:'change',frame:40,resultFrame:70}],speechCues:[speech(compare,'вырастут расходы',31,49)]}
  }}};
};
const errors=(checker,reg,timeline,report)=>{
  const out=[],add=(s,m)=>{assert.equal(s,'error');out.push(m);};
  if(checker===checkAnatomyTrackSync)checker(reg,timeline,add);
  else checker(reg,timeline,report,add);
  return out.join('\n');
};
const plan=(edit=()=>{},mode='voiced',timeline=tl)=>{
  const reg=setup(mode);edit(reg.eventDirection.scenes,reg.eventDirection,reg);
  return errors(checkAnatomyTrackSync,reg,timeline);
};
const reportFor=(mode='voiced')=>{
  const reg=setup(mode),voiced=mode==='voiced';
  return {trackSync:{width:360,height:640,sound:voiced,muted:true},scenes:tl.scenes.map(s=>{
    const cues=reg.eventDirection.scenes[s.id].speechCues;
    return {id:s.id,speechCues:cues.map(c=>{
      const record={event:c.event,phase:c.phase,frame:s.from+c.frame,through:s.from+c.through,observedSilent:c.silentCue};
      return !voiced?record:{...record,heardWords:c.words,heardFrame:s.from+c.frame};
    })};
  })};
};
const review=(edit=()=>{},mode='voiced')=>{
  const report=reportFor(mode);edit(report.scenes,report);
  return errors(checkAnatomyTrackSyncReview,setup(mode),tl,report);
};

assert.equal(plan(),'');
assert.equal(plan(()=>{},'silent'),'');
assert.equal(plan(()=>{},null,{fps:60,scenes:[]}),'');

// Existing projects without the opt-in still pass.
assert.equal(plan((s,p)=>{p.trackSync.enabled=false;delete s.motion.speechCues;}),'');
assert.match(plan(()=>{},null),/declare voiced or silent/);
assert.match(plan(s=>s.motion.speechCues=[]),/at least one/);
assert.match(plan(s=>s.motion.events[0].kind='camera'),/not a camera cut/);
assert.match(plan(s=>{s.motion.speechCues[0].event='unknown';}),/meaningful named event/);
assert.match(plan(s=>{s.motion.speechCues.push(s.motion.speechCues[0]);}),/unique/);
assert.match(plan(s=>s.motion.speechCues[0].frame=79),/named event frame/);
assert.match(plan(s=>s.motion.speechCues[0].through=97),/0.35 s/);
assert.match(plan(s=>s.motion.speechCues[0].through=125),/beyond the event/);
assert.match(plan(s=>s.motion.speechCues[0].silentCue=''),/observable silent cue/);
assert.match(plan(s=>s.motion.speechCues[0].words='и вот это же'),/meaningful spoken anchor/);
assert.match(plan(s=>Object.assign(s.motion.speechCues[0],{spokenFrom:96,spokenThrough:105})),/0.25 s late/);
assert.match(plan(s=>Object.assign(s.motion.speechCues[0],{spokenFrom:18,spokenThrough:58})),/0.35 s early/);
assert.match(plan(s=>Object.assign(s.motion.speechCues[0],{spokenFrom:5,spokenThrough:105})),/needs a speech anchor near/);
assert.match(plan(s=>Object.assign(s.motion.speechCues[0],{words:'есть звук',spokenFrom:75}),'silent'),/do not invent/);

assert.equal(review(),'');
assert.equal(review(()=>{},'silent'),'');
assert.equal(review(s=>s[0].speechCues[0].heardWords='Клетки включились!'),'');
assert.match(review(s=>delete s[0].speechCues),/individual sync evidence/);
assert.match(review(s=>s[0].speechCues.push(s[0].speechCues[0])),/duplicate/);
assert.match(review(s=>s[1].speechCues[0].frame=40),/absolute frames/);
assert.match(review(s=>s[1].speechCues[0].through=305),/held result/);
assert.match(review(s=>s[0].speechCues[0].heardFrame=96),/actual spoken anchor/);
assert.match(review(s=>s[0].speechCues[0].observedSilent='клетки включились'),/separate visual evidence/);
assert.match(review(s=>s[0].speechCues[0].heardWords='другая фраза'),/actual spoken anchor/);
assert.match(review((s,r)=>r.trackSync.muted=false),/360×640 muted/);
assert.match(review(s=>s[0].speechCues[0].heardFrame=80,'silent'),/do not enter heard/);
console.log('Anatomy speech sync: narrated and silent, verified local/absolute timing, readable hold and negative cases');
