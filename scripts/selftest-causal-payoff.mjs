import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkCausalPayoff,checkCausalPayoffReview} from './lib/causal-payoff.mjs';

const tl={fps:60,scenes:[{id:'scene-01',from:0,durationInFrames:240},{id:'scene-02',from:240,durationInFrames:270},{id:'scene-03',from:510,durationInFrames:270}]};
const beat=(id,anchor,before,after,property='position')=>({id,frame:22,resultFrame:92,
  change:{anchor,property,before:{frame:5,state:before},after:{frame:92,state:after},momentCue:'видно, как деталь занимает новое положение',visibleThrough:120}});
const chain={required:true,hook:{id:'main',scene:'scene-01',frame:1,cue:'яркость одного участка меняется',question:'Почему эта часть горы стала светлее?'},close:{scene:'scene-03',event:'tone-final',answer:'Повернутая к свету грань получает больший коэффициент освещения'}};
const reg={anatomyStyle:{required:true},eventDirection:{required:true,questionChain:chain,scenes:{
  'scene-01':{events:[beat('form-arrives','triangle','данные в памяти','появился контур треугольника','visibility')],causal:{answers:null,
    asks:{id:'which-cells',question:'Какие клетки он накроет?',anchor:'triangle',frame:125,cue:'треугольник над пустой сеткой'}}},
  'scene-02':{events:[beat('triangle-covers','triangle','грань над сеткой','на сетке есть отмеченные клетки','visibility')],
    causal:{answers:{question:'which-cells',anchor:'triangle',event:'triangle-covers'},
      asks:{id:'what-tone',question:'Почему эти клетки светлеют?',anchor:'picked-pixels',frame:142,cue:'тот же участок пока серый'}}},
  'scene-03':{events:[beat('tone-final','picked-pixels','клетки тёмные','те же клетки светлее','tone')],
    causal:{answers:{question:'what-tone',anchor:'picked-pixels',event:'tone-final'},asks:null}},
}}};
const errors=(change=()=>{})=>{
  const copy=structuredClone(reg),out=[];change(copy.eventDirection.scenes,copy.eventDirection.questionChain);
  checkCausalPayoff(copy,tl,(_,m)=>out.push(m));return out.join('\n');
};
assert.equal(errors(),'');
assert.match(errors(s=>s['scene-02'].causal.answers.question='main'),/exact preceding question/);
assert.match(errors(s=>s['scene-02'].causal.answers.event='camera-moves'),/named visible event/);
assert.match(errors(s=>s['scene-02'].causal.answers.anchor='unrelated'),/keep the previous visual anchor/);
assert.match(errors(s=>s['scene-02'].events[0].change.anchor='picked-pixels'),/show where the previous anchor went/);
assert.equal(errors(s=>{s['scene-02'].events[0].change.anchor='picked-pixels';s['scene-02'].causal.answers.transfer='та же грань накрывает клетки';}),'');
assert.match(errors(s=>s['scene-02'].causal.asks.frame=21),/before the current answer/);
assert.match(errors(s=>s['scene-01'].causal.asks.frame=10),/opening effect/);
assert.match(errors(s=>s['scene-02'].events[0].change.property='caption'),/changed property/);
assert.match(errors(s=>s['scene-02'].events[0].change.after.state=s['scene-02'].events[0].change.before.state+'!'),/same state/);
assert.match(errors(s=>s['scene-02'].events[0].change.visibleThrough=93),/readable result hold/);
assert.match(errors(s=>s['scene-02'].events[0].change.before.frame=23),/ordered in-scene/);
assert.match(errors((s,c)=>c.close.event='missing'),/last scene/);
assert.match(errors((s,c)=>c.hook.scene='scene-02'),/opening scene/);

const evidence=(f)=>({frame:f,evidence:'frame '+f});
const report={scenes:tl.scenes.map(s=>{
  const plan=reg.eventDirection.scenes[s.id];
  return {id:s.id,causalPayoff:{answered:plan.causal.answers?.question??null,opened:plan.causal.asks?.id??null,
    handoff:'то же выделение держится после склейки',
    nextCue:plan.causal.asks?evidence(s.from+plan.causal.asks.frame):null,closesMain:s.id==='scene-03',
    events:plan.events.map(b=>({id:b.id,before:evidence(s.from+12),moment:evidence(s.from+47),after:evidence(s.from+109),observed:'предмет изменился в кадре'}))}};
})};
const reviewErrors=(change)=>{
  const copy=structuredClone(report),out=[];change(copy.scenes);checkCausalPayoffReview(reg,tl,copy,(_,m)=>out.push(m));return out.join('\n');
};
assert.equal(reviewErrors(()=>{}),'');
const focusErrors=(modify=()=>{})=>{
  const p=structuredClone(reg),r=structuredClone(report),out=[];
  for(const shot of r.scenes){
    const e=p.eventDirection.scenes[shot.id].events[0];
    e.change.focus={kind:'detail',part:e.change.anchor,because:'Крупный план показывает, какая грань изменилась'};
    const proof=shot.causalPayoff.events[0];
    proof.focus={kind:'detail',part:e.change.anchor,frame:proof.moment.frame,atPhone:true,evidence:'Грань касается той же сетки'};
  }
  modify(p,r);
  checkCausalPayoff(p,tl,(_,m)=>out.push(m),{strict:true});
  checkCausalPayoffReview(p,tl,r,(_,m)=>out.push(m),{strict:true});
  return out.join(' ');
};
assert.equal(focusErrors(),'');
assert.match(focusErrors(p=>{p.eventDirection.scenes['scene-02'].events[0].change.focus.part='irrelevant';}),/shot focus/);
assert.match(focusErrors((_,r)=>{r.scenes[1].causalPayoff.events[0].focus.atPhone=false;}),/phone-size observation/);
assert.match(reviewErrors(s=>delete s[1].causalPayoff),/independently observed/);
assert.match(reviewErrors(s=>s[1].causalPayoff.events[0].moment.frame=241),/before, moment and after/);
assert.match(reviewErrors(s=>s[1].causalPayoff.nextCue.frame=25),/outgoing scene/);
assert.match(reviewErrors(s=>s[2].causalPayoff.closesMain=false),/main question/);

const tmp=mkdtempSync(join(tmpdir(),'wasat-causal-release-'));
try{
  const path=join(tmp,'reviews');
  mkdirSync(path);
  const bytes='test fixture only (not real video)';
  const sha=createHash('sha256').update(bytes).digest('hex');
  const cliReg=structuredClone(reg);
  Object.assign(cliReg,{objectBuild:{required:true},mechanismCraft:{required:true},codeOnlyVisuals:{required:true},referenceFidelity:{required:true,objects:[]}});
  cliReg.scenes=Object.fromEntries(tl.scenes.map(s=>[s.id,{mode:'schematic',objects:[],realObjects:[],
    visualLayers:[{id:'image-grid',kind:'diagram',flatReason:'2D grid, not a physical replacement'}]}]));
  for(const [i,s] of tl.scenes.entries()){
    const x=cliReg.eventDirection.scenes[s.id];
    x.focalSubject='triangle and pixels';
    if(i>0)x.bridge={from:tl.scenes[i-1].id,anchor:'triangle',effect:'same shape begins in the following plane'};
    x.events=x.events.map(b=>({...b,kind:'change',input:b.change.before.state,action:'signal reaches its destination',result:b.change.after.state}));
  }
  const cliReview={status:'pass',sha256:sha,reviewer:{name:'fixture reviewer',kind:'model',independent:true},
    scenes:report.scenes.map((r,i)=>{
      const s=tl.scenes[i],frame=s.from;
      return {...r,volume:true,flatExceptions:true,construction:true,branding:true,colorHierarchy:true,phone:true,
        eventReadThrough:true,observation:'fixture observation for release wiring',
        frames:[10,120,190].map(n=>evidence(frame+n))};
    })};
  const media=join(tmp,'fixture.mp4'), timeline=join(tmp,'timeline.json'), rev=join(path,'anatomy-style.json');
  writeFileSync(media,bytes);
  writeFileSync(timeline,JSON.stringify(tl));
  writeFileSync(join(tmp,'visual-register.json'),JSON.stringify(cliReg));
  const run=()=>spawnSync(process.execPath,['scripts/check-reference-release.mjs','--diagnostic','--topic','test-causal',
    '--content',tmp,'--timeline',timeline,'--file',media],{encoding:'utf8'});
  writeFileSync(rev,JSON.stringify(cliReview));
  const good=run();
  assert.equal(good.status,0,good.stderr);
  delete cliReview.scenes[1].causalPayoff.events[0].moment;
  writeFileSync(rev,JSON.stringify(cliReview));
  const bad=run();
  assert.equal(bad.status,1,bad.stderr);
  assert.match(bad.stderr,/causal payoff review: scene-02.*before, moment and after/);
}finally{rmSync(tmp,{recursive:true,force:true});}

const M=await tsImport('../src/lib/causalMotion.ts',import.meta.url);
const D=await tsImport('../src/samples/gpu-event/GpuCausalHandoff.tsx',import.meta.url);
assert.throws(()=>M.carryContour([[0,0],[1,1],[2,2]],[[0,0],[1,1]],.5),/same contour/);
assert.throws(()=>M.visiblePayoff(2,{trigger:0,payoff:2,readUntil:2}),/hold/);
assert.deepEqual(D.handoffContourAt(D.HANDOFF_CUT-1/60),D.handoffContourAt(D.HANDOFF_CUT),'one contour survives the actual cut unchanged');
assert.equal(D.selectedSample.length,9);
assert.equal(D.handoffTileState(D.CELL_CUE.trigger-.01).progress,0);
assert.ok(D.handoffTileState((D.CELL_CUE.trigger+D.CELL_CUE.payoff)/2).progress>.4);
assert.equal(D.handoffTileState(D.CELL_CUE.payoff).phase,'result');
assert.equal(D.handoffTileState(D.CELL_CUE.payoff).progress,1);
console.log('causal payoff: previous question, visible effect, final closure, independent frame evidence and matching GPU contour tested');
