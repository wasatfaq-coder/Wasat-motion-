import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {build,verify} from '../experiments/modeling-stack/stack.mjs';
import {doctor} from './modeling-doctor.mjs';

const parent=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-modeling-live-'));
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const demo=new URL('../experiments/modeling-stack/demo.json',import.meta.url);
try{
 const state=await doctor();
 assert.equal(state.status,'available',JSON.stringify(state));
 const original=read(demo);
 const source=path.join(parent,'spec.json');fs.writeFileSync(source,JSON.stringify(original));
 const first=path.join(parent,'first'),second=path.join(parent,'second');
 const a=await build(source,first),b=await build(source,second);
 assert.equal(a.status,'verified');assert.equal(a.parts.length,7);assert.equal(a.interaction,'passed');assert.equal(a.releaseApproval,false);
 assert.deepEqual(a,b);
 const receipt=read(path.join(first,'receipt.json')),secondReceipt=read(path.join(second,'receipt.json'));
 assert.deepEqual(receipt.hashes,secondReceipt.hashes,'same input and toolchain must regenerate identical artifacts');
 assert.deepEqual(await verify(first),a);
 await assert.rejects(build(source,first),/EEXIST/);

 // True CAD interference: a 5-mm pin cannot occupy a 4-mm-radius bore.
 const bad=structuredClone(original);bad.parts.find(p=>p.id==='pin').size[0]=5;
 const badPath=path.join(parent,'overlap.json');fs.writeFileSync(badPath,JSON.stringify(bad));
 const badOut=path.join(parent,'overlap');
 await assert.rejects(build(badPath,badOut),/initial CAD intersection/);
 assert.equal(fs.existsSync(path.join(badOut,'receipt.json')),false);
 // A real named moving mount must touch its registered parent, not float.
 const detailed=read(new URL('../experiments/modeling-stack/control-mechanism.json',import.meta.url));
 detailed.parts.find(p=>p.id==='handle-cap').center[2]+=1;
 const detached=path.join(parent,'detached.json');fs.writeFileSync(detached,JSON.stringify(detailed));
 const detachedOut=path.join(parent,'detached');
 await assert.rejects(build(detached,detachedOut),/detached CAD mount/);
 assert.equal(fs.existsSync(path.join(detachedOut,'receipt.json')),false);
 // Content mutation invalidates the exact evidence.
 fs.appendFileSync(path.join(first,'model.glb'),'stale');
 await assert.rejects(verify(first),/stale or incomplete/);
 const geometry=structuredClone(original);delete geometry.interaction;
 const geo=path.join(parent,'geometry.json');fs.writeFileSync(geo,JSON.stringify(geometry));
 const result=await build(geo,path.join(parent,'geometry'));
 assert.equal(result.interaction,'not-selected');assert.equal(result.releaseApproval,false);
 console.log('Modeling stack live: repeat CAD/GLB/physics bytes identical; 7 named Three.js meshes; CAD overlap denied; stale evidence denied; optional physics explicitly not-selected.');
}finally{fs.rmSync(parent,{recursive:true,force:true});}
