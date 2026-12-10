import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {compileExplanationScore} from '../src/lib/anatomy-explanation-score.ts';
import {compileCueGraph} from '../src/lib/anatomy-cue-graph.ts';
import {gearScore,routeScore} from '../src/samples/AnatomyExplanationProductionSample.tsx';
import {memoryWalkAt,WALK_PLAN,WALK_DURATION,WALK_FIRST_START,WALK_SECOND_START,STREET_ADULT_HEIGHT,STREET_METER,STREET_PROJECTION,STREET_DIMENSIONS,STREET_FRONT_Y,BAKERY_SIGN,COUNTER} from '../src/lib/anatomy-memory-walk.ts';
import {DIM,cross,dot,len,solve,solePoints,sub,unit,walkPlan,walkProfile,walkTo} from '../src/lib/rig.ts';
import {drawCharacter} from '../src/lib/character.ts';
import {pedestrianPinna} from '../src/lib/anatomy-pinna.ts';
import {assertSpurEngagement,GEAR_DEMO_INPUT as drive,GEAR_DEMO_OUTPUT as driven,GEAR_DEMO_CENTER,gearAngles} from '../src/lib/anatomy-spur-gear.ts';
import {GEARBOX_PROJECTION,GEARBOX_Z,gearboxSolidGeometry} from '../src/components/AnatomyGearbox.tsx';
import {iso} from '../src/vendor/anatomy/iso-kit.ts';
import {foregroundDelta,inspectStaging} from './review-anatomy-staging.mjs';

const view={field:[0,0,350,410],visible:[{part:'shaft',box:[60,80,150,180]}]};
const follow={kind:'follow',part:'shaft',seconds:.5};
const cue=compileCueGraph([{id:'heard',seconds:3.64}],[{id:'motion',position:{at:'heard'},duration:.65}],6);
const base={fps:60,viewport:[64,439,924,1448],initial:{shaft:0},beats:[
 {id:'show',until:3,caption:['Start'],view,visibleResult:['shaft'],changes:[{channel:'shaft',to:.2,timing:{start:.6,end:1.75}}]},
 {id:'answer',until:6,caption:['Answer'],view:{...view,field:[30,30,225,230]},visibleResult:['shaft'],
  handoff:follow,changes:[{channel:'shaft',to:1,timing:cue.motion}]},
]};
const run=compileExplanationScore(base);
const fractional=structuredClone(base);
fractional.beats[0].changes[0].timing.start=.615;
const fractionalScore=compileExplanationScore(fractional);
assert.equal(fractionalScore.sample(fractionalScore.reviewFrames[0].frames[0]).state.shaft,0,
  'the before frame must precede an action starting between frames');
assert.equal(run.sample(180).view.scale,run.sample(179).view.scale,'same actor across camera handoff');
assert.equal(run.sample(204).state.shaft,.2,'the camera move does not trigger the action');
assert.equal(run.sample(218).state.shaft,.2,'pronunciation anchor starts the change, not the cut');
assert.ok(run.sample(227).state.shaft>.2);
assert.equal(run.sample(270).state.shaft,1);
assert.deepEqual(run.sample(227),run.sample(227),'deterministic seeking');
assert.throws(()=>run.sample(-1),/outside/);
const second=(p)=>({ ...base, beats:[base.beats[0],{...base.beats[1],...p}] });
assert.throws(()=>compileExplanationScore(second({handoff:{...follow,part:'new-object'}})),/same registered part/);
assert.throws(()=>compileExplanationScore(second({view:{...view,visible:[{part:'shaft',box:[61,80,150,180]}]}})),/same world bounds/);
assert.throws(()=>compileExplanationScore(second({handoff:{kind:'cut',answerTo:'unrelated'}})),/previous beat/);
assert.throws(()=>compileExplanationScore(second({changes:[]})),/caption alone/);
assert.throws(()=>compileExplanationScore(second({changes:[{channel:'shaft',to:.2,timing:cue.motion}]})),/observable action delta/);
assert.throws(()=>compileExplanationScore(second({changes:[{channel:'shaft',to:1,timing:{start:3.1,end:4}}]})),/camera settles/);
assert.throws(()=>compileExplanationScore(second({changes:[{channel:'shaft',to:1,timing:{start:4.7,end:5.94}}]})),/see the result/);
assert.throws(()=>compileExplanationScore(second({view:{...view,visible:[{part:'shaft',box:[1,1,2,2]}]}})),/too small/);
for(const score of [gearScore,routeScore]){
 for(const w of score.reviewFrames){
  const [a,b,c]=w.frames;
  assert.ok(a<b&&b<c);
  assert.deepEqual(score.sample(a).view,score.sample(c).view,'diagnostic ROI stable at focus');
  assert.equal(score.sample(b).phase,'action');
  assert.equal(score.sample(c).phase,'result');
  assert.notDeepEqual(score.sample(a).state,score.sample(c).state);
 }
}
assert.equal(gearAngles(1).input,360);
assert.equal(gearAngles(1).output-gearAngles(0).output,-180);
const realFrames=Array.from({length:gearScore.totalFrames},(_,frame)=>gearAngles(gearScore.sample(frame).state.turn));
const fullPitch=Array.from({length:720},(_,i)=>gearAngles(i/(drive.teeth*720)));
const measured=assertSpurEngagement(drive,driven,[...realFrames,...fullPitch]);
assert.equal(measured.samples,1560);
assert.ok(measured.closest>0&&measured.widest<.08,'small clearance but no interpenetration throughout the engaged flank');
assert.throws(()=>assertSpurEngagement(drive,driven,[gearAngles(0,10)]),/interpenetration/);
assert.throws(()=>assertSpurEngagement(drive,driven,[gearAngles(0)],GEAR_DEMO_CENTER+3),/gap/);
const origin=iso([0,0,0],GEARBOX_PROJECTION);
const axes=[[1,0,0],[0,1,0],[0,0,1]].map(p=>iso(p,GEARBOX_PROJECTION).map((v,i)=>v-origin[i]));
for(const a of axes)assert.ok(Math.abs(Math.hypot(...a)-1)<1e-8,'same unit scale in all isometric directions');
for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)
 assert.ok(Math.abs(axes[i][0]*axes[j][0]+axes[i][1]*axes[j][1]+.5)<1e-8,'120° between each pair of projected axes');
const z0=iso([0,0,GEARBOX_Z.base],GEARBOX_PROJECTION),z1=iso([0,0,GEARBOX_Z.base+GEARBOX_Z.thickness],GEARBOX_PROJECTION);
assert.ok(Math.abs(z0[0]-z1[0])<1e-8&&Math.abs(z0[1]-z1[1]-23)<1e-8,'physical thickness is projected along Z');
const gearSurface=gearboxSolidGeometry(drive,104,gearAngles(.06).input);
assert.ok(gearSurface.front.length>100&&!gearSurface.front.includes('undefined'));
assert.ok(gearSurface.solid.shades.filter(Boolean).length>=3,'side faces use the extruded solid and multiple light-normal buckets');
assert.ok(Math.abs(walkPlan(WALK_PLAN).T-WALK_DURATION)<1e-8,'the two walks share a real six-second plan');
assert.equal(memoryWalkAt(Math.round(WALK_FIRST_START*60)).walker.root[0],memoryWalkAt(Math.round(WALK_SECOND_START*60)).walker.root[0]);
assert.equal(memoryWalkAt(180).tray,0,'the routine walk does not show the cue');
assert.ok(memoryWalkAt(655).tray>0&&memoryWalkAt(655).look>0,'the revealed real prop triggers the glance');
const remembered=memoryWalkAt(894),lived=memoryWalkAt(remembered.livedFrame);
assert.deepEqual(remembered.walker,lived.walker,'recall replays the original camera subject and pose instead of an icon');
assert.equal(remembered.tray,lived.tray);
assert.deepEqual(remembered.scored.view,lived.scored.view,'recall retains the same close shot');
assert.ok(Math.abs(STREET_DIMENSIONS.benchSeat/STREET_ADULT_HEIGHT-.45/1.75)<1e-9,'the seat is at adult knee scale, not model height');
assert.ok(Math.abs(STREET_DIMENSIONS.doorHeight/STREET_METER-2.08)<1e-9);
assert.ok(STREET_DIMENSIONS.doorHeight>STREET_ADULT_HEIGHT&&STREET_DIMENSIONS.bakeryHeight>1.75*STREET_ADULT_HEIGHT);
assert.ok(STREET_DIMENSIONS.dwellingHeight>STREET_DIMENSIONS.doorHeight+STREET_DIMENSIONS.benchBack);
assert.ok(BAKERY_SIGN.z>=COUNTER.hingeZ+10&&BAKERY_SIGN.y+BAKERY_SIGN.depth>STREET_FRONT_Y,
 'the volumetric sign is mounted in front of the fascia, entirely above the shutter');
for(let f=840;f<932;f++)assert.equal(memoryWalkAt(f+1).livedFrame-memoryWalkAt(f).livedFrame,1,'the replay does not repeat or skip poses');
const sequence=[];
const oldSequence=[];
for(let frame=405;frame<804;frame++){
 const t=Math.max(0,Math.min(6.34,frame/60-WALK_SECOND_START));
 sequence.push({s:solve(memoryWalkAt(frame).walker),d:walkProfile(t,WALK_PLAN).D});
 oldSequence.push({s:solve(walkTo(t,{...WALK_PLAN,smoothMotion:false}))});
}
function maxAcceleration(frames,joint,side){
 let max=0;
 for(let f=2;f<frames.length;f++){
   const v0=sub(frames[f-1].s[joint][side],frames[f-2].s[joint][side]);
   const v1=sub(frames[f].s[joint][side],frames[f-1].s[joint][side]);
   max=Math.max(max,len(sub(v1,v0)));
 }
 return max;
}
for(const side of ['L','R']){
 for(let frame=0;frame<810;frame++){
  const s=solve(memoryWalkAt(frame).walker);
  assert.ok(s.reached['leg'+side]&&s.reached['arm'+side],`frame ${frame}: ${side} anatomical limb stays within reach`);
  for(const [a,b,expected] of [['hip','knee',DIM.thigh],['knee','ankle',DIM.shin],['shoulder','elbow',DIM.upper],['elbow','wrist',DIM.fore]]){
   assert.ok(Math.abs(len(sub(s[a][side],s[b][side]))-expected)<1e-7,`frame ${frame}: ${side} ${a}-${b} bone length`);
  }
  const a=s.foot[side];
  const sole=solePoints(s.ankle[side],a.yaw,a.pitch,a.toe);
  for(const [name,world] of Object.entries(sole))assert.ok(world[2]>-1e-7,`frame ${frame}: ${side} ${name} stays above pavement`);
  assert.ok(Math.abs(len(sub(sole.tip,sole.ball))-3.2)<1e-7,'toe keeps its length under pitch');
  const k=side==='L'?1:-1;
  const ear=pedestrianPinna(s.head,s.headUp,s.headFwd,k,s.pose.pinnaFlex);
  const neutralEar=pedestrianPinna(s.head,s.headUp,s.headFwd,k,0);
  assert.deepEqual(ear.center,neutralEar.center,'elastic ear pivot never slides off the skin');
  const front=unit(cross(cross(s.headUp,s.headFwd),s.headUp));
  const lateral=unit(cross(s.headUp,front));
  assert.ok(Math.abs(dot(sub(ear.center,s.head),lateral)-k*(DIM.head-.08))<1e-7,'ear follows the head laterally');
  assert.ok(Math.abs(dot(sub(ear.center,s.head),front)+.22)<1e-7,'ear follows the head when it turns');
  assert.ok(Math.abs(dot(ear.normal,ear.up))<1e-7&&Math.abs(dot(ear.normal,ear.forward))<1e-7);
  const radial=dot(sub(ear.center,s.head),ear.normal);
  assert.ok(radial-ear.thickness/2<DIM.head*.966&&radial+ear.thickness/2>DIM.head*.966,'ear is attached to the skull while its surface remains visible');
  const ys=ear.contour.map(p=>p[1]),earHeight=Math.max(...ys)-Math.min(...ys);
  assert.ok(earHeight>2.6&&earHeight<3.3&&ear.creases.length===3,'natural-sized helix, cartilage folds and lobule');
 }
 assert.ok(maxAcceleration(oldSequence,'wrist',side)>5,'the previous boundary snap is detected');
 for(const name of ['wrist','elbow','ankle','knee'])
  assert.ok(maxAcceleration(sequence,name,side)<.8,`${side} ${name} has no sudden per-frame jump in this six-second walk`);
 let planted=0;
 for(let f=1;f<sequence.length;f++){
  const old=sequence[f-1],next=sequence[f];
  const phase=q=>{const d=(q.d/WALK_PLAN.stride-(side==='L'?0:1))/2;return d-Math.floor(d);};
  if(old.d<=0||next.d>=walkPlan(WALK_PLAN).end||![old,next].every(q=>phase(q)>.16&&phase(q)<.44))continue;
  const sole=q=>{const a=q.s.foot[side];return solePoints(q.s.ankle[side],a.yaw,a.pitch,a.toe);};
  const a=sole(old),b=sole(next);
  for(const point of ['heel','ball','tip'])assert.ok(len(sub(a[point],b[point]))<1e-7,`a planted ${point} does not slide when smoothing swing`);
  planted++;
 }
 assert.ok(planted>50,'sampled many planted frames');
}
for(const frame of [27,181,615,664,707,899]){
 const drawn=drawCharacter(solve(memoryWalkAt(frame).walker),STREET_PROJECTION,{appearance:'pedestrian'});
 const names=drawn.items.map(i=>i.name);
 for(const side of ['L','R']){
  for(const part of ['trouser-cloth','jacket-sleeve','hand','shoe']){
   const item=drawn.items.find(i=>i.name===part+side);
   assert.ok(item?.shapes.length&&item.svg.includes('<path'),`${side} ${part} painted as true volume`);
  }
  assert.ok(!names.includes('knee'+side)&&!names.includes('forearm'+side),'no exposed legacy hinge shapes on the clothes');
 }
 assert.equal(drawn.items.find(i=>i.name==='head').shapes.length,4,'head consists of the skull, hair and two ears only');
 assert.doesNotMatch(drawn.svg,/<image\b|NaN|Infinity/);
}
const before=Buffer.alloc(360*640,230),captionOnly=Buffer.from(before);
captionOnly.fill(12,0,360*30);
assert.equal(foregroundDelta(before,captionOnly,[29,90,170,170]).fraction,0);
captionOnly.fill(12,360*94+20,360*94+100);
assert.ok(foregroundDelta(before,captionOnly,[29,90,170,170]).meanLuma>0);
const tmp=mkdtempSync(join(tmpdir(),'wasat-explanation-render-'));
try {
 const mp4=(name,y)=>{
  const file=join(tmp,name+'.mp4');
  execFileSync('ffmpeg',['-hide_banner','-v','error','-f','lavfi','-i','color=c=white:size=360x640:rate=60',
   '-vf',`drawbox=x=110:y=${y}:w=37:h=64:color=black:t=fill:enable='gte(n,2)'`,
   '-c:v','libx264','-preset','ultrafast','-threads','1','-frames:v','8',file]);
  return file;
 };
 const metadata={version:1,totalFrames:8,fps:60,beats:[{beat:'move',frames:[1,3,7],witnesses:[{part:'object',box:[270,594,588,900]}]}]};
 const actual=await inspectStaging(mp4('contact',210),metadata);
 assert.equal(actual.status,'legacy-diagnostic-only');
 assert.equal(actual.beats[0].visibleMotion,true);
 assert.equal(actual.visualApproval,false);
 const onlyCaption=mp4('caption-only',80);
 assert.equal((await inspectStaging(onlyCaption,metadata)).beats[0].visibleMotion,false);
 const bogus={...metadata,beats:[{...metadata.beats[0],witnesses:[{part:'fake',box:[270,220,588,420]}]}]};
 await assert.rejects(inspectStaging(onlyCaption,bogus),/not the title\/subtitle band/);
}finally{rmSync(tmp,{recursive:true,force:true});}
console.log('Explanation score: voice-linked action, same-part staging, legible witness, two stories, 810 gait frames, attached ears, painted limbs and real region exclusion checked.');
