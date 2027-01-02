import assert from 'node:assert/strict';
import {mechanismEvidenceProblems} from './lib/mechanism-evidence.mjs';
const stage={explanation:{choice:'combined',options:{combined:{verdict:'visible',approaches:['literal','mechanism']}}}};
const context={version:3,selectionVersion:3};
const scene={
  mode:'mechanism',mechanism:'pressure-model',
  data:{plane:'frontal',source:'Study, table 2',date:'2026',layer:'fact-plate',representation:'literal'},
  interface:'real',interfaceEvidence:{layer:'ui-evidence',source:'Official interface screenshot and specification',representation:'literal'},
  visualLayers:[{id:'pressure-model',kind:'mechanism'},{id:'fact-plate',kind:'graph',flatReason:'Measured values on a factual plate'},
    {id:'ui-evidence',kind:'ui',flatReason:'Separate faithful representation of the interface'}],
};
assert.deepEqual(mechanismEvidenceProblems(scene,stage,context),[]);
for(const [edit,error] of [
  [s=>s.data.layer=s.mechanism,/frontal evidence/],
  [s=>s.data.plane='isometric',/frontal evidence/],
  [s=>s.data.source='',/frontal evidence/],
  [s=>delete s.data.date,/frontal evidence/],
  [s=>s.data.representation='analogy',/frontal evidence/],
  [s=>s.interfaceEvidence.layer='fact-plate',/literal UI/],
  [s=>delete s.visualLayers[0],/actual mechanism/],
  [s=>s.visualLayers.push({...s.visualLayers[1]}),/frontal evidence/],
]) {const s=structuredClone(scene);edit(s);assert.match(mechanismEvidenceProblems(s,stage,context).join('; '),error);}
assert.match(mechanismEvidenceProblems(scene,stage,{version:2,selectionVersion:2}).join('; '),/v3 combined/);
assert.match(mechanismEvidenceProblems(scene,{explanation:{choice:'mechanism'}},context).join('; '),/v3 combined/);
assert.deepEqual(mechanismEvidenceProblems({mode:'mechanism'},null),[]);
assert.deepEqual(mechanismEvidenceProblems({mode:'literal',data:{}},null),[]);
console.log('mechanism evidence: separate source-backed data and UI accepted, ten misuse cases rejected');
