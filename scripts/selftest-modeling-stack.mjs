import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateSpec, validateMeshes, simulateInteraction,verifyGlb} from '../experiments/modeling-stack/stack.mjs';

const demo=JSON.parse(fs.readFileSync(new URL('../experiments/modeling-stack/demo.json',import.meta.url)));
const clone=()=>structuredClone(demo);
const box=(p)=>{
 const half=p.size.map(v=>v/2);
 const verticesMm=Array.from({length:8},(_,i)=>half.map((v,j)=>i&(1<<j)?v:-v));
 const triangles=[[0,1,2],[1,3,2],[4,6,5],[5,6,7],[0,4,1],[1,4,5],[2,3,6],[3,7,6],[0,2,4],[2,6,4],[1,5,3],[3,5,7]];
 return {id:p.id,centerMm:p.center,material:p.material,volumeMm3:p.size.reduce((a,b)=>a*b),boundsMm:[half.map(x=>-x),half],verticesMm,triangles};
};
const simple=()=>{const spec=clone();spec.parts=spec.parts.filter(p=>p.shape==='box');return spec;};
const model=spec=>({version:1,units:'mm',cadquery:'test-fixture',parts:spec.parts.map(box)});

test('stable IDs, physical units, dimensions, material and explicit selected interaction',()=>{
 assert.doesNotThrow(()=>validateSpec(clone()));
 for(const edit of [
  s=>s.units='cm',s=>s.parts[1].id=s.parts[0].id,s=>s.parts[0].center[0]=Infinity,
  s=>s.parts[0].material='neon',s=>s.parts[0].shape='unknown',s=>s.parts[5].size[1]=8,
  s=>s.interaction.stop='missing',s=>s.interaction.maxSteps=0,s=>s.interaction.kind='unimplemented',
 ]){const bad=clone();edit(bad);assert.throws(()=>validateSpec(bad));}
});
test('CAD output requires complete same IDs, pivot, dimensions, volume and indexed triangles',()=>{
 const spec=simple(),m=model(spec);assert.doesNotThrow(()=>validateMeshes(spec,m));
 for(const edit of [
  x=>x.parts.pop(),x=>x.parts[0].id='wrong',x=>x.parts[0].centerMm=[0,0,0],x=>x.parts[0].volumeMm3=0,
  x=>x.parts[0].boundsMm[0][0]=0,x=>x.parts[0].verticesMm[0][0]=1000,x=>x.parts[0].triangles[0]=[1,1,2],
 ]){const bad=structuredClone(m);edit(bad);assert.throws(()=>validateMeshes(spec,bad));}
});
test('Rapier real WASM contact at named stop, deterministic replay and clear selected-path failures',async()=>{
 const spec=simple(),m=model(spec);
 const actual=await simulateInteraction(spec,m);
 assert.equal(actual.status,'passed');
 assert.equal(actual.expectedTravelMm,44);
 assert.ok(Math.abs(actual.finalTravelMm-44)<=spec.interaction.toleranceMm);
 assert.deepEqual(await simulateInteraction(spec,m),actual);
 assert.ok(actual.trace.length>100);assert.equal(actual.trace.at(-1)[2],true);
 const wrong=structuredClone(spec);wrong.parts.find(p=>p.id==='stop').center[1]=50;
 await assert.rejects(simulateInteraction(wrong,model(wrong)),/named stop/);
 const blocked=structuredClone(spec);blocked.parts.push({...blocked.parts[0],id:'obstruction',size:[3,10,4],center:[0,0,2]});
 await assert.rejects(simulateInteraction(blocked,model(blocked)),/obstruction/);
 const short=structuredClone(spec);short.interaction.maxSteps=30;
 await assert.rejects(simulateInteraction(short,model(short)),/horizon/);
 const unselected=structuredClone(spec);delete unselected.interaction;
 assert.deepEqual(await simulateInteraction(unselected,model(unselected)),{status:'not-selected',reason:'geometry-only'});
});
test('an empty file is not accepted as a Three.js asset',async()=>{
 await assert.rejects(verifyGlb(demo,Buffer.from('fake')),/invalid GLB/);
});
