import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';

const {parseMediaPipeReference, sampleMediaPipeReference, retargetMediaPipeReference} =
  await tsImport('../src/lib/anatomy-mediapipe-reference.ts', import.meta.url);
const {stand, solve, DIM, len, sub} = await tsImport('../src/lib/rig.ts', import.meta.url);
const xyzv = (x,y,z,visibility=.95) => [x,y,z,visibility];
const makeBody = () => ({
  ...Object.fromEntries(Array.from({length:22}, (_, i) => [i+11,xyzv(.1,.1,.1)])),
  11:xyzv(.2,-.55,0), 12:xyzv(-.2,-.55,0),
  13:xyzv(.30,-.45,-.20), 14:xyzv(-.30,-.45,-.20),
  15:xyzv(.30,-.39,-.40), 16:xyzv(-.30,-.39,-.40),
  23:xyzv(.15,0,0),24:xyzv(-.15,0,0),
  27:xyzv(.15,.80,0),28:xyzv(-.15,.80,0),
});
const hand = {score:.92, points:[[0,0,0], ...Array.from({length:5}, (_,i) =>
  [[i,0,0],[i,1,0],[i,1,1],[i,0,1]]).flat()]};
const opening = {tMs:0,pose:makeBody(),hands:{}};
const middle = {tMs:45,pose:{...makeBody(),15:xyzv(.32,-.29,-.39)},hands:{L:hand}};
const gap = {tMs:300,pose:makeBody(),hands:{}};
const hidden = {tMs:330,pose:null,hands:{}};
const json = (...frames) => ({schema:'wasat.mediapipe-reference.v1',frames});
const ref = parseMediaPipeReference(json(opening,middle,gap,hidden));
assert.equal(sampleMediaPipeReference(ref,-1),null);
assert.equal(sampleMediaPipeReference(ref,340),null);
assert.equal(sampleMediaPipeReference(ref,150),null);
assert.equal(sampleMediaPipeReference(ref,310),null);
assert.equal(sampleMediaPipeReference(ref,22.5).pose[15][0],.31);
assert.deepEqual(sampleMediaPipeReference(ref,22.5).hands,{},'do not fill absent hands');
assert.equal(sampleMediaPipeReference(ref,45).hands.L.score,.92);

const authored = stand([25,30,0], .7);
const base = solve(authored);
const track = (source=ref, time=45, opts={}) =>
  retargetMediaPipeReference(source,authored,time,{phase:'free',...opts});
const tracked = track(ref,45,{fingerCurls:true,ankleGuides:true});
assert.equal(tracked.status,'tracked');
assert.deepEqual(tracked.trackedSides,['L','R']);
assert.notDeepEqual(tracked.pose.handL,authored.handL);
assert.notDeepEqual(tracked.pose.fingersL,authored.fingersL);
assert.equal(tracked.pose.fingersR,authored.fingersR);
assert.equal(track(ref,45,{fingerCurls:true,minHandScore:.97}).pose.fingersL,authored.fingersL);
assert.ok(tracked.ankleGuides.L[2] < 0);
for (const key of ['root','yaw','lean','twist','footL','footR','pitchL','pitchR']) {
  assert.equal(tracked.pose[key],authored[key], 'preserve authored '+key);
}
assert.deepEqual(tracked.skeleton.ankle,base.ankle,'source ankles never move SVG ankles');
for (const side of ['L','R']) {
  assert.ok(Math.abs(len(sub(tracked.skeleton.elbow[side],tracked.skeleton.shoulder[side]))-DIM.upper)<1e-8);
  assert.ok(Math.abs(len(sub(tracked.skeleton.wrist[side],tracked.skeleton.elbow[side]))-DIM.fore)<1e-8);
}
const plant = track(ref,45,{phase:'authored-contact',fingerCurls:true,ankleGuides:true});
assert.equal(plant.status,'authored-contact');
assert.equal(plant.pose,authored);
assert.deepEqual(plant.trackedSides,[]);
assert.deepEqual(plant.ankleGuides,{});
assert.equal(track(ref,170).pose,authored);
assert.equal(track(ref,330).pose,authored);
const badLeft = {tMs:45,pose:{...middle.pose,13:xyzv(.3,-.4,-.2,.1)},hands:{}};
const oneArm = track(parseMediaPipeReference(json(opening,badLeft)),22.5);
assert.deepEqual(oneArm.trackedSides,['R']);
assert.equal(oneArm.pose.handL,authored.handL);
const rescale = ([x,y,z,conf]) => [2*z+8,2*x-3,2*y+4,conf];
const transformed = {tMs:0,hands:{},pose:Object.fromEntries(Object.entries(middle.pose)
  .map(([id,point])=>[id,rescale(point)]))};
const rotated = track(parseMediaPipeReference(json(transformed)),0);
assert.ok(len(sub(rotated.pose.handL,tracked.pose.handL))<1e-8,'same anatomical gesture after source rotation, scale and translation');
assert.throws(()=>parseMediaPipeReference(json({...opening,tMs:2})),/start at zero/);
assert.throws(()=>parseMediaPipeReference(json(opening,opening)),/strictly increase/);
assert.throws(()=>parseMediaPipeReference(json({...opening,pose:{...opening.pose,0:xyzv(0,0,0)}})),/11–32/);
assert.throws(()=>parseMediaPipeReference(json({...opening,pose:{...opening.pose,11:xyzv(0,Infinity,0)}})),/pose\.11/);
assert.throws(()=>parseMediaPipeReference(json({...opening,hands:{L:{score:.8,points:[[1,2,3]]}}})),/hands\.L/);
assert.throws(()=>track(ref,0,{maxGapMs:0}),/threshold/);

if (process.argv[2]) {
  const extracted = parseMediaPipeReference(JSON.parse(readFileSync(process.argv[2],'utf8')));
  const samples = extracted.frames.map(({tMs})=>track(extracted,tMs,{minVisibility:.65}));
  assert.ok(samples.some(({status})=>status==='tracked'),'real extracted clip had a trackable free arm');
  assert.ok(samples.every(({pose})=>pose.root===authored.root && pose.footL===authored.footL && pose.footR===authored.footR));
  console.log('Parsed actual CPU extractor output and retargeted a trusted arm without moving root or feet.');
}
console.log('MediaPipe bridge: validated schema, VFR sampling, trust/occlusion, fixed bones, authored contacts and foot preservation passed.');
