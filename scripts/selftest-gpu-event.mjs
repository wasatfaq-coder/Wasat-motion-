import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
import {checkEventDirection} from './lib/event-direction.mjs';

const S=await tsImport('../src/samples/gpu-event/GpuEventStory.ts',import.meta.url);
const A=await tsImport('../src/samples/gpu-event/GpuEventVisual.tsx',import.meta.url);
const M=await tsImport('../src/samples/gpu-event/GpuBench.parts.ts',import.meta.url);
const W=await tsImport('../src/samples/gpu-feature/FrameWorld.tsx',import.meta.url);
assert.equal(S.SEGMENTS[0].at,0);
assert.deepEqual(S.SEGMENTS.map(s=>s.id),['hook','board','case','geometry','light','parallel','buffer','next']);
assert.ok(S.CUES.every((s,i)=>i===0||S.CUES[i-1].at<s.at));
assert.ok(S.CUES.every(s=>s.words.length>0&&s.words.every(word=>word.length<=31)&&s.focus<s.words.length));
assert.ok(S.CUES.length>=16);
assert.ok(S.EVENT_SECONDS-S.CUES.at(-1).at<3);
assert.equal(S.track.length,9);
assert.ok(S.track.every(c=>S.isCovered(c.x+W.DX/2,c.y+W.DY/2)),'tracked pixels must be under the actual triangle');
assert.ok(S.lightAt(31)>.9&&S.lightAt(26)<.4,'the same tracked cells show distinct light before and after');
for(let i=26*60;i<34.1*60;i++){
 const a=S.tilt(i/60),p=A.facetPose(a);
 assert.ok(p.bottom.every(x=>x[2]>10),'the moving plate must clear its table throughout the swing');
 assert.ok(Math.abs((p.bottom[0][0]+p.bottom[1][0])*.5)<1e-10);
 assert.ok(Math.abs((p.bottom[0][2]+p.bottom[1][2])*.5-43)<1e-10,'pivot stays on the shaft');
}
for(const model of [M.BOARD,M.DISPLAY,M.LIGHT_STAND]){
 assert.ok(model.parts>=15);
 assert.equal(model.unsettled.length,0);
 assert.doesNotMatch(model.svg(),/<text\b|<image\b/,'no model name or embedded images on any object');
}
assert.equal(M.BOARD.R.items.filter(x=>x.name.startsWith('motherboard.pcie-contact-')).length,30);

const timeline={fps:60,scenes:[{id:'scene-01',durationInFrames:240},{id:'scene-02',durationInFrames:240}]};
const event={id:'moves',kind:'transfer',frame:14,resultFrame:63,input:'команда готова',action:'сигнал дошёл до разъёма',result:'разъём передал команду'};
const register={anatomyStyle:{required:true},eventDirection:{required:true,scenes:{
  'scene-01':{focalSubject:'сигнал',events:[event]},
  'scene-02':{focalSubject:'разъём',bridge:{from:'scene-01',anchor:'точка сигнала',effect:'начинаем с того же разъёма'},
    events:[{...event,id:'received',kind:'result'}]}
}}};
function validate(change){
  const copy=structuredClone(register),out=[];
  change(copy.eventDirection.scenes);
  checkEventDirection(copy,timeline,(_,m)=>out.push(m));
  return out.join('\n');
}
assert.equal(validate(()=>{}),'');
assert.match(validate(s=>s['scene-01'].events[0].kind='camera'),/meaningful action/);
assert.match(validate(s=>s['scene-02'].bridge.anchor=null),/preceding scene/);
assert.match(validate(s=>s['scene-01'].events[0].frame=61),/opening second/);
assert.match(validate(s=>s['scene-01'].events[0].resultFrame=240),/inside the scene/);
assert.match(validate(s=>s['scene-01'].events[0].result=s['scene-01'].events[0].action),/showing an effect/);
const vertical=structuredClone(register);
vertical.eventDirection.verticalStaging=true;
const verticalIssues=()=>{const out=[];checkEventDirection(vertical,timeline,(_,m)=>out.push(m));return out.join(' ');};
assert.match(verticalIssues(),/result zone/);
for(const scene of Object.values(vertical.eventDirection.scenes))
  scene.composition={leadZone:'upper',resultZone:'lower',handoff:'токен уходит к контакту в нижней части кадра'};
assert.equal(verticalIssues(),'');
vertical.eventDirection.scenes['scene-01'].composition.resultZone='upper';
assert.match(verticalIssues(),/reason to keep/);
vertical.eventDirection.scenes['scene-01'].composition.stayWhy='короткое крупное сравнение двух делений одного прибора';
assert.equal(verticalIssues(),'');
console.log('event GPU: causal storyboard, exact target, swept pivot, unbranded assemblies and event guard passed');
