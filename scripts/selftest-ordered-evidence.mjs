import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {releaseSourceProblems} from './lib/release-inputs.mjs';
import {checkVoice} from './vo-check.mjs';
import {retentionProblems} from './lib/retention-plan.mjs';
import {productionStagingProblems} from './lib/production-staging.mjs';
import {scopeCoverageProblems} from './lib/topic-intake.mjs';
import {inspectExportMotion,sceneMotionCounter} from './lib/export-motion.mjs';
import {movieRasters,selectWitnesses} from './lib/frame-determinism.mjs';

const hedge='В одном исследовании';
const claim='люди меняли свой выбор после того как услышали ответ других участников из своей группы';
const line={id:'one',source:['c'],hedge,fragments:[{tts:hedge+' '+claim}]};
const dossier={verification:[{id:'c',claim,trust:'single',status:'verified',source:'s',locator:'page 2'}],
  sources:[{id:'s',title:'Test source',url:'https://example.org/study'}]};
const sources=s=>releaseSourceProblems({},['one'],{mainClaim:'c',scenes:[s]},dossier);
assert.deepEqual(sources(line),[]);
// A combined device must not invent the factual UI or a measurement source.
const splitEvidence={explanationSelection:{required:true,version:3},mechanisms:{rig:{status:'approved',parts:[{part:'slot',source:'c'}]}},scenes:{one:{mechanism:'rig',data:{source:'s'},interface:'real',interfaceEvidence:{source:'https://example.org/study'}}}};
const combinedSources=()=>releaseSourceProblems(splitEvidence,['one'],{mainClaim:'c',scenes:[line]},dossier);
assert.deepEqual(combinedSources(),[]);
splitEvidence.scenes.one.interfaceEvidence.source='uncited-ui';
assert.match(combinedSources().join(),/separate literal interface/);
splitEvidence.scenes.one.interfaceEvidence.source='s';
splitEvidence.scenes.one.data.source='uncited-data';
assert.match(combinedSources().join(),/separate frontal data/);
splitEvidence.scenes.one.data.source='s';
splitEvidence.mechanisms.rig.parts[0].source='uncited-claim';
assert.match(combinedSources().join(),/semantic part/);

assert.match(sources({...line,asr:claim}).join(),/qualification/);
assert.match(sources({...line,asr:hedge+' '+claim,fragments:[{tts:claim}]}).join(),/qualification/);
assert.match(sources({...line,hedge:'[pause]'}).join(),/qualification/);
const silent={...line,audioMode:'silent',fragments:[{display:hedge+' '+claim}]};
assert.deepEqual(sources(silent),[]);
assert.match(sources({...silent,fragments:[{display:claim}]}).join(),/display/);
const heard=text=>checkVoice({scenes:[line]},{one:text.split(' ').map(w=>({text:' '+w}))});
assert.deepEqual(heard('В одном исследовании, '+claim).problems,[]);
const omitted=heard('В исследовании '+claim);
assert.ok(omitted.rows[0].score>=0.9);
assert.match(omitted.problems.join(),/qualification/);

const gap={duration:12,hook:{event:'a',promise:'Почему загорелась точка?'},payoff:{event:'b',answer:'Замкнулась цепь.'},
  events:[{id:'a',at:0,kind:'hook',subject:'точка',action:'мигает',result:'гаснет'},
    {id:'b',at:11,kind:'payoff',subject:'цепь',action:'замыкается',result:'подаёт питание'}]};
assert.equal(retentionProblems(gap).warnings.length,1);
assert.match(retentionProblems(gap,{strict:true}).errors.join(),/long wait/);
assert.deepEqual(retentionProblems({...gap,holds:[{from:0,to:11,why:'Read the detailed comparison'}]},{strict:true}).errors,[]);

const cards={version:1,scenes:[
  {id:'chip',hero:'chip',unit:'compute',heroDescription:'Графический процессор',before:'Известны только координаты',
   action:{kind:'transform',what:'Процессор вычисляет цвет точки'},result:'Цвет точки записан в буфер',witness:'Одна заполненная ячейка'},
  {id:'screen',hero:'screen',unit:'display',heroDescription:'Экран монитора',before:'Экран ещё тёмный',
   action:{kind:'reveal',what:'Экран обновляет нужный пиксель'},result:'Точка на экране светится',witness:'Яркая точка на экране',
   handoff:{from:'chip',connects:'Цвет из готового буфера'}}]};
const scope={episode:{unitIds:['compute','display']},approvedUnits:cards.scenes.map(c=>({id:c.unit,outcome:c.result}))};
const timeline={fps:60,totalFrames:240,scenes:cards.scenes.map((c,i)=>({id:c.id,from:i*120,durationInFrames:120}))};
const script={scenes:cards.scenes.map(({id,unit})=>({id,unit}))};
const register={productionFlowVersion:1,scenes:{},eventDirection:{scenes:{}}};
for(const c of cards.scenes){
  register.scenes[c.id]={scopeResults:[{unit:c.unit,event:'act',outcome:c.result}]};
  register.eventDirection.scenes[c.id]={referenceBeats:[{kind:'change',event:'act'}],events:[{
    id:'act',kind:'change',input:c.before,action:c.action.what,result:c.result,frame:10,resultFrame:60,
    change:{focus:{part:'pixel'},visibleThrough:90},evidenceBox:[180,480,900,1440],
    resultWitness:{part:'pixel',box:[480,900,600,1020],direction:'lighter'}}]};
}
const check=()=>productionStagingProblems(cards,{scope,timeline,register,script});
assert.deepEqual(check(),[]);
assert.deepEqual(scopeCoverageProblems(scope,register,timeline),[]);
const swap=()=>{const r=register.scenes;[r.chip,r.screen]=[r.screen,r.chip];};
swap();
assert.match(check().join(),/scopeResults/);
swap();
script.scenes[0].unit='display';
assert.match(check().join(),/script.json/);
script.scenes[0].unit='compute';
const single={...timeline,totalFrames:120,scenes:[timeline.scenes[0]]};
const event=register.eventDirection.scenes.chip.events[0];
const patch=event.resultWitness;
for(const bad of [null,{...patch,part:'spinner'},{...patch,box:event.evidenceBox},{...patch,box:[0,0,120,120]}]){
  event.resultWitness=bad;
  assert.match(check().join(),/resultWitness/);
}
event.resultWitness=patch;
function frames(mode){
  const counter=sceneMotionCounter(single,register);
  for(let i=0;i<120;i++){
    const frame=Buffer.alloc(90*160,70);
    frame.fill(240,4500+i,4520+i);
    if(i>=60)for(let y=75;y<85;y++)
      frame.fill(mode==='dark'?15:mode==='blink'&&i>60?70:230,y*90+40,y*90+50);
    counter.add(frame);
  }
  return counter.finish().problem;
}
assert.equal(frames('valid'),null);
assert.match(frames('dark'),/persistent change/);
assert.match(frames('blink'),/persistent change/);

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ordered-evidence-'));
try{
  // Both H.264 clips have a moving distractor in the travel box. Only one
  // has an illuminated target in the declared focus area for the full hold.
  for(const light of [false,true]){
    const file=path.join(tmp,String(light)+'.mp4');
    const filter='[0:v][1:v]overlay=x=90+mod(n\\,140):y=200'+
      (light?",drawbox=x=156:y=296:w=48:h=48:color=white:t=fill:enable='gte(n,60)'":'');
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=black:s=360x640:r=60:d=2',
      '-f','lavfi','-i','color=gray:s=24x24:r=60:d=2','-filter_complex',filter,
      '-threads','1','-c:v','libx264','-pix_fmt','yuv420p',file]);
    const motion=await inspectExportMotion(file,single,register);
    if(light)assert.equal(motion.problem,null);
    else assert.match(motion.problem,/persistent change on pixel/);
    const dense={fps:60,totalFrames:120,scenes:Array.from({length:40},(_,i)=>({id:String(i),from:3*i,durationInFrames:3}))};
    const all=selectWitnesses(dense,{version:1,required:true});
    assert.equal(all.length,119);
    assert.equal(movieRasters(file,all).length,119);
  }
}finally{fs.rmSync(tmp,{force:true,recursive:true});}
console.log('Ordered releases: narrated qualifications, unit bindings, focus holds, timing gaps and dense cuts passed.');
