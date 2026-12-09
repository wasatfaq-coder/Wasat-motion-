#!/usr/bin/env node
// Check the actual rendered shoulder attachment through every frame of the pedestrian production scene.
import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
import * as A from '../src/vendor/anatomy/audit.mjs';
import * as G from '../src/vendor/anatomy/lathe.mjs';
const load = (file) => tsImport(new URL(file,import.meta.url).href,import.meta.url);
const {memoryWalkAt,routeScore,STREET_PROJECTION}=await load('../src/lib/anatomy-memory-walk.ts');
const {add,cross,dot,len,mul,solve,sub,unit}=await load('../src/lib/rig.ts');
const {drawCharacter,pedestrianSleeveStations,CHEST_SURFACE_PROFILE}=await load('../src/lib/character.ts');

// Independent mask behavior: a straight garment partly under a mock surface must retain the same filled
// faces, but its exposed stroke should start precisely at the physical cut (and never float inside).
const {drapedSweep}=await load('../src/lib/anatomy-draped-sweep.ts');
const slab=[0,1,3,4].map(z=>({point:[0,0,z],radius:1}));
const camera={origin:[0,0],scale:1,azimuth:45,elevation:0};
const plain=drapedSweep(slab,camera,[1,0,0],12,{buriedStart:true});
const cut=drapedSweep(slab,camera,[1,0,0],12,{
 buriedStart:true,proximalOcclusion:{rings:3,sdf:([,,z])=>z-2},
});
assert.equal(cut.fill,plain.fill);
assert(cut.outline!==plain.outline && cut.outline.length>0);
const cutY=[...cut.outline.matchAll(/[ML]-?[0-9.]+ (-?[0-9.]+)/g)].map(match=>Number(match[1]));
assert(Math.abs(Math.max(...cutY)+2*Math.sqrt(1.6))<.051,'contour must stop at the physical cut');

let widest=0, shallowest=-Infinity;
for(let frame=0;frame<routeScore.totalFrames;frame++){
 const s=solve(memoryWalkAt(frame).walker);
 const chest=A.solid(G.frameAlong(s.waist,s.axis),CHEST_SURFACE_PROFILE);
 for(const side of ['L','R']){
  const q=pedestrianSleeveStations(s,side);
  const start=q[0],near=q[1];
  const outward=unit(sub(s.shoulder[side],s.chest));
  const axis=unit(sub(near.point,start.point));
  const across=unit(sub(outward,mul(axis,dot(outward,axis))));
  const around=cross(axis,across);
  assert(start.radius<q[6].radius*.4,`wide shoulder plug at frame ${frame} ${side}`);
  for(let i=0;i<18;i++){
   const angle=2*Math.PI*i/18;
   const vertex=add(start.point,add(mul(across,start.radius*Math.cos(angle)),mul(around,start.radius*start.aspect*Math.sin(angle))));
   const dist=A.sdf(chest,vertex);
   shallowest=Math.max(shallowest,dist);
   assert(dist<-.2,`sleeve cap outside torso at frame ${frame} ${side}: ${dist}`);
  }
  const inbound=unit(sub(q[6].point,q[5].point));
  const outbound=unit(sub(q[7].point,q[6].point));
  const join=Math.acos(Math.max(-1,Math.min(1,dot(inbound,outbound))));
  widest=Math.max(widest,join);
  assert(join<.46,`proximal sleeve has a sharp bend at frame ${frame} ${side}: ${join}`);
  assert(len(sub(q.at(-1).point,s.wrist[side]))<.85,`wrist attachment broke at frame ${frame} ${side}`);
 }
}
// Reproduces the user-visible regressions at 91/110, 607/625 and 667/685:
// an arm swing changes the old depth vote, but attachment precedence must not flip.
for(let frame=0;frame<routeScore.totalFrames;frame++){
 const rig=solve(memoryWalkAt(frame).walker);
 const {items}=drawCharacter(rig,STREET_PROJECTION,{appearance:'pedestrian'});
 const order=items.map(x=>x.name);
 const chest=order.indexOf('torso'),near=order.indexOf('jacket-sleeveL'),far=order.indexOf('jacket-sleeveR');
 assert(far>=0 && far<chest && chest<near,`shoulder painter popped at frame ${frame}: ${order}`);
}
const bakery=drawCharacter(solve(memoryWalkAt(650).walker),STREET_PROJECTION,{appearance:'baker'});
assert.equal(bakery.items.filter(it=>it.name.startsWith('jacket-sleeve')).length,2);
assert.equal(bakery.items.filter(it=>it.name.startsWith('hand')).length,2);
assert(!bakery.items.some(it=>['seat','shoeL','shoeR','trouser-clothL','trouser-clothR'].includes(it.name)));
assert(!bakery.items.some(it=>it.shoulderOrder),'cross-body reach should use ray ranking');
console.log(`Shoulder: ${routeScore.totalFrames*2} frames/sides, every proximal ring buried ≥${(-shallowest).toFixed(2)} units; upper-arm tangent mismatch ≤${(widest*180/Math.PI).toFixed(2)}°.`);
