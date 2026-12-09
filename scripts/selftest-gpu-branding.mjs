import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {tsImport} from 'tsx/esm/api';

const {foundersAssembly,sectionSvg}=await tsImport('../src/samples/gpu-fe/Founders.parts.ts',import.meta.url);
const {CardArt,CommandArt,MemoryArt}=await tsImport('../src/samples/gpu-feature/HardwareArt.tsx',import.meta.url);
const noBrand=(name,svg)=>{
  assert.doesNotMatch(svg,/\b(?:NVIDIA|GeForce|GTX|RTX|Intel|i7[-\s]*6700K|SR2L0|Founders Edition)\b/i,name);
};
const card=foundersAssembly();
for(const p of [0,.25,.5,.75,1]){
  const svg=card.svg({cover:p,cooler:p});
  noBrand('GPU body',svg);
  assert.doesNotMatch(svg,/<text\b/,'No inscriptions on the body of this GPU');
}
noBrand('GPU section',sectionSvg());
assert.ok(card.R.items.some(x=>x.name==='founders.shroud-end'));
assert.equal(card.R.items.filter(x=>x.name.startsWith('founders.memory-')).length,8);
assert.ok(card.R.items.some(x=>x.name==='founders.edge-contact-70'));
assert.equal(card.unsettled.length,0);

for(const [component,required] of [[CardArt,/Графический чип|Кристалл/],[CommandArt,/PCIe/],[MemoryArt,/Видеопамять/]]){
  const frames=[0,.18,.43,.69,1].map(p=>renderToStaticMarkup(createElement('svg',null,createElement(component,{p}))));
  for(const frame of frames)noBrand(component.name,frame);
  assert.match(frames.join(''),required,'Explanatory labels are still present');
}
console.log('GPU branding: casing and processor unbranded, technical labels and parts preserved');
