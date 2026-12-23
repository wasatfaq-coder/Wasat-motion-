import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
const get = path => tsImport(path, import.meta.url);
const {roomProjection, projectRoom, ROOM_ORIGIN, ROOM_S} = await get('../src/lib/room-projection.ts');
const {iso: previous} = await get('../src/lib/iso.ts');
const {iso} = await get('../src/vendor/anatomy/iso-kit.ts');
const {camFit, camOnBox, screenOf, outside, lerpCam, boxCorners, breathe} = await get('../src/lib/camera.tsx');
const {blendCam} = await get('../src/lib/motion.ts');
const {faceMatrix, screenCorners, monitor} = await get('../src/lib/device.ts');
const {Assembly} = await get('../src/lib/assembly.ts');
const {signalNetwork} = await get('../src/lib/anatomy-signal.ts');
const {signalStudy, signalFrames} = await get('../src/samples/craft/SignalStudy.tsx');
const {memoryWalkAt,STREET_PROJECTION,routeScore,walkClocks,WALK_DURATION,WALK_FIRST_START,WALK_SECOND_START}=await get('../src/lib/anatomy-memory-walk.ts');
assert.deepEqual(walkClocks(0),[0,0]);
assert.deepEqual(walkClocks(WALK_SECOND_START),[WALK_DURATION,0]);
for(let i=0;i<=WALK_DURATION*60;i++){
 const a=walkClocks(WALK_FIRST_START+i/60), b=walkClocks(WALK_SECOND_START+i/60);
 assert.ok(Math.abs(a[0]-b[1])<1e-8 && a[1]===0 && b[0]===WALK_DURATION);
}
assert.deepEqual(walkClocks(15),[WALK_DURATION,WALK_DURATION]);
const {solve}=await get('../src/lib/rig.ts');
// Keep each shoe, including a forward toe allowance, above the timer panel.
for(let f=0;f<routeScore.totalFrames;f++){
 const state=memoryWalkAt(f), view=state.scored.view;
 for(const [x,y] of Object.values(solve(state.walker).ankle)){
   const ground=iso([x+10,y+4,0],STREET_PROJECTION);
   assert.ok(view.y+view.scale*ground[1]<1336,'Shoe obscured by clocks at '+f);
 }
}
const {majorityPose, majorityFrames} = await get('../src/samples/craft/MajorityStudy.tsx');

const near = (a,b,tol=1e-8) => assert.ok(Math.hypot(...a.map((v,i)=>v-b[i]))<tol);
const rect={x0:90,x1:886,y0:588,y1:1320};
const bounds=boxCorners([-2.9,-1,0],[5.8,1.8,4.6]);
for (const p of bounds) near(projectRoom(p),previous(ROOM_S)(p).map((v,i)=>v+ROOM_ORIGIN[i]));
let prior, observed=0;
for (const azimuth of [35,45,50,60]) {
 const boxed=camOnBox([-2.9,-1,0],[5.8,1.8,4.6],.55,[440,725],azimuth);
 near(screenOf(boxed,[0,-.1,2.3]),[440,725]);
 assert.equal(boxed.azimuth??45,azimuth);
 const P=roomProjection(10,azimuth);
 const A=new Assembly('monitor-test',P,{role:'secondary'});
 const s=monitor(A,[-27,0,0]);
 const corners=screenCorners(s);
 const M=faceMatrix(P,s.o,s.u,s.v,760,420).match(/-?\d+(?:\.\d+)?/g).map(Number);
 const uv=[[0,0],[760,0],[760,420],[0,420]];
 const world=corners.map(v=>v.map(n=>n/10));
 const cam=camFit(bounds,{rect,azimuth,fill:.86,pins:[{at:world[1],box:[-20,-30,20,30]}]});
 assert.deepEqual(outside(cam,bounds,rect),[]);
 for(let f=0;f<180;f++) {
   const c=breathe(cam,f/179);
   for(let i=0;i<4;i++){
     const [a,b]=iso(corners[i],P);
     const expected=[a,b].map((v,k)=>(c.screen??[540,760])[k]+c.zoom*(v+ROOM_ORIGIN[k]-c.focus[k]));
     near(screenOf(c,world[i]),expected);
     const [u,v]=uv[i];
     near([M[0]*u+M[2]*v+M[4],M[1]*u+M[3]*v+M[5]],[a,b],.025);
     if(azimuth===60) observed=Math.max(observed,Math.hypot(...expected.map((x,k)=>x-screenOf({...c,azimuth:45},world[i])[k])));
   }
   assert.deepEqual(outside(c,bounds,rect),[]);
 }
 near(screenOf(blendCam(cam,cam,.3),world[0]),screenOf(cam,world[0]));
 near(screenOf(lerpCam(cam,cam,.6),world[0]),screenOf(cam,world[0]));
 if(prior) {
   assert.throws(()=>blendCam(prior,cam,.5),/Cut between/);
   assert.throws(()=>lerpCam(prior,cam,.5),/Cut between/);
 }
 prior=cam;
}
assert.ok(observed/3>10,'test detects old stale projection');
for(const a of [NaN,Infinity,34,61]) assert.throws(()=>roomProjection(1,a));
assert.throws(()=>roomProjection(0,45));

const n=signalNetwork([[0,0,0],[10,0,0]],[{id:'a',path:[[10,0,0],[10,10,0]],delay:0},{id:'b',path:[[10,0,0],[20,0,0]],delay:3}],5,2);
assert.equal(n.split,10);
assert.deepEqual(n.at(9).trunk,[8,0,0]);
assert.deepEqual(n.at(10).branches[0].point,[10,0,0]);
assert.equal(n.at(14).branches[0].received,false);
assert.equal(n.at(15).branches[0].received,true);
assert.equal(n.at(17).branches[1].received,false);
assert.equal(n.at(18).branches[1].received,true);
assert.throws(()=>signalNetwork([[0,0,0],[10,0,0]],[{id:'a',path:[[0,1,0],[10,10,0]],delay:0}],5,2));
assert.throws(()=>signalNetwork([[0,0,0],[10,0,0]],[{id:'a',path:[],delay:0}],5,2),/finite world points/);
let received=-1, other=-1;
for(let f=0;f<signalFrames;f++) {
 const s=signalStudy(f);
 if(s.branches[0].received&&received<0)received=f;
 if(s.branches[1].received&&other<0)other=f;
 assert.ok(!s.branches[1].received||s.branches[0].received);
 assert.deepEqual(signalStudy(f),s);
}
assert.ok(received>60&&other-received===105&&other<signalFrames);
const destinations=new Map();
for(let f=0;f<majorityFrames;f++){
 const p=majorityPose(f);
 if(p.move===1)destinations.set(p.scene,p.hero.at[0]);
 if(p.move>0)assert.ok(p.look===1&&p.peers.every(s=>s.step===undefined));
 if(f<335)assert.equal(p.hero.at[0],16);
 assert.deepEqual(majorityPose(f),p);
}
assert.deepEqual([...destinations],[[0,6],[1,6],[2,18]]);
console.log('Fixed projections, negative anchor drift, causal signal arrivals and delayed group choice passed.');
