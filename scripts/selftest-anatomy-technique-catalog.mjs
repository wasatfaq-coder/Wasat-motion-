import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';

const {ANATOMY_TECHNIQUES, anatomyTechniqueById, sampleAnatomyTechnique: sample} =
  await tsImport('../src/lib/anatomy-technique-catalog.ts', import.meta.url);
const {cascadeConfig, assertCascadeCausality, cascadePose} = await tsImport('../src/lib/anatomy-cascade.ts', import.meta.url);
const {cutawayConfig, cutawayState, cutawayFrameLayout, assertViewCutContinuity, assertReassemblyMatch} =
  await tsImport('../src/lib/anatomy-cutaway.ts', import.meta.url);

const ids = ANATOMY_TECHNIQUES.map((entry) => entry.id);
assert.equal(ids.length, 28);
assert.equal(new Set(ids).size, ids.length);
assert.throws(() => anatomyTechniqueById('unknown'), /Unknown Anatomy technique/);

for (const e of ANATOMY_TECHNIQUES) {
  assert.ok(e.purpose && e.when && e.avoid && e.verification);
  assert.ok(existsSync(new URL('../' + e.implementation, import.meta.url)), e.implementation);
  if ('existingExample' in e) assert.ok(existsSync(new URL('../' + e.existingExample, import.meta.url)), e.existingExample);
  assert.equal(e.fps, 60);
  for (const f of [-1, 0.5, e.frames]) assert.throws(() => sample(e.id, f), /outside/);
  const frames = [0, Math.floor(e.frames / 3), Math.floor(e.frames * 2 / 3), e.frames - 1];
  const baseline = frames.map((f) => sample(e.id, f));
  for (const i of [3, 0, 2, 1]) assert.deepEqual(sample(e.id, frames[i]), baseline[i], e.id + ' order dependent');
}

const trace = (id) => Array.from({length: anatomyTechniqueById(id).frames}, (_, f) => sample(id, f));
const cut = trace('shared-anchor-match-cut');
assert.equal(cut[0].fromOpacity, 1);
assert.equal(cut.at(-1).toOpacity, 1);
for (let i = 0; i < cut.length; i++) {
  const s = cut[i];
  assert.equal(s.fromOpacity + s.toOpacity, 1);
  assert.equal(s.fromOpacity * s.toOpacity, 0);
  if (i > 0) assert.ok(s.cx >= cut[i - 1].cx && s.cx - cut[i - 1].cx < 1);
}
const settled = trace('rigid-settle');
assert.equal(settled[0].main, 0);
assert.equal(settled.at(-1).main, 1);
settled.forEach((state, i) => {
  assert.equal(state.anticipation, 0);
  assert.ok(state.main >= 0 && state.main <= 1);
  if (i > 0) assert.ok(state.main >= settled[i - 1].main);
});
const signal = trace('causal-signal-contact');
const firstContact = signal.findIndex((s) => s.clamped);
const stamped = signal.findIndex((s) => s.stampDepth > 0);
const firstConfirmation = signal.findIndex((s) => s.interlockEngaged);
assert.ok(firstContact > signal[0].driveArrival && stamped >= firstContact && firstConfirmation > firstContact);
assert.ok(signal.slice(0, signal[0].driveArrival).every((s) => s.fraction === 0));
assert.ok(Math.abs(signal[firstContact].clampBottom - cascadeConfig.rig.stop) <= 0.5);
assertCascadeCausality(Array.from({length: cascadeConfig.frames}, (_, f) => cascadePose(f)));

const exploded = trace('explode-reassemble');
assert.ok(exploded[0].seated && exploded.at(-1).seated);
assert.deepEqual(exploded[0].lidOffset, exploded.at(-1).lidOffset);
assert.deepEqual(exploded[0].shroudOffset, exploded.at(-1).shroudOffset);
assert.ok(exploded.some((s) => s.lidOffset[2] > 0 && s.shroudOffset[1] > 0));
assert.ok(exploded.every((s) => s.lidOffset[0] === 0 && s.lidOffset[1] === 0 && s.shroudOffset[0] === 0 && s.shroudOffset[2] === 0));
assertReassemblyMatch(cutawayState(0), cutawayState(cutawayConfig.frames - 1));

for (const [boundary, oldAzimuth, newAzimuth] of [[cutawayConfig.viewCutIn, 45, 60], [cutawayConfig.viewCutOut, 60, 45]]) {
  const before = sample('fixed-view-cut', boundary - 1);
  const after = sample('fixed-view-cut', boundary);
  assert.deepEqual([before.azimuth, after.azimuth], [oldAzimuth, newAzimuth]);
  assert.ok(after.turns > before.turns);
  assertViewCutContinuity(cutawayFrameLayout(boundary - 1), cutawayFrameLayout(boundary));
}

const zooms = trace('detail-zoom');
assert.equal(zooms[0].context, 1);
assert.ok(Math.abs(zooms.at(-1).context) < 1e-8);
assert.ok(zooms.at(-1).cam.zoom > zooms[0].cam.zoom);
zooms.forEach((p, i) => {
  assert.equal(p.cam.azimuth ?? 45, 45);
  assert.ok(Number.isFinite(p.cam.zoom));
  if (i > 0) assert.ok(p.cam.zoom + 1e-8 >= zooms[i - 1].cam.zoom);
});
for (const p of trace('sequential-peel')) {
  const v = Object.values(p);
  assert.ok(v.filter((x) => x > 0 && x < 1).length <= 1);
  assert.ok(v[0] >= v[1] && v[1] >= v[2]);
}
assert.deepEqual(sample('sequential-peel', 60), {cover: 1, shield: 1, panel: 1});

const semantic = trace('semantic-term-update');
for (const s of semantic) {
  const columns = s.find((t) => t.id === 'columns');
  assert.deepEqual(columns.layers, [{key: 'stable', value: '8', opacity: 1, lift: 0}]);
}
assert.deepEqual(semantic[0].find((t) => t.id === 'total').layers.map((l) => l.value), ['24']);
assert.deepEqual(semantic.at(-1).find((t) => t.id === 'total').layers.map((l) => l.value), ['32']);
for (const p of trace('exclusive-meaning-handover')) assert.ok(p.out * p.in === 0, 'old and new meaning overlap');
assert.deepEqual(sample('exclusive-meaning-handover', 0), {out: 1, in: 0});
assert.deepEqual(sample('exclusive-meaning-handover', 60), {out: 0, in: 1});

const front = trace('distance-front');
assert.deepEqual(front[0], {near: 0, far: 0});
assert.deepEqual(front.at(-1), {near: 1, far: 1});
assert.ok(front.some((p) => p.near > 0 && p.far === 0));
assert.ok(front.every((p) => p.near >= p.far));

const {boundedAnticipation, materialImpact, compliantFollower, compileTokenTransfer, compileConservedSplit,
  compileQueue, compileThreshold, compileFeedback} = await tsImport('../src/lib/anatomy-explanatory-motion.ts', import.meta.url);

const anticipation = trace('bounded-anticipation');
assert.equal(anticipation[0].travel, 20);
assert.equal(anticipation[12].travel, 12);
assert.equal(anticipation[20].travel, 20);
assert.ok(anticipation.every(s => s.travel >= 12 && s.travel <= 60));
assert.ok(anticipation.slice(48).every(s => s.travel === 60 && s.phase === 'held'));
assert.throws(() => boundedAnticipation(5, {start: 4, ready: 20, stop: 48, origin: 20,
  target: 60, lower: 13, upper: 60, preparation: 8}), /crosses a stop/);
assert.throws(() => boundedAnticipation(5, {start: 20, ready: 4, stop: 48, origin: 20,
  target: 60, lower: 0, upper: 60, preparation: 8}), /ordered frame/);
const impact = trace('elastic-contact-deformation');
assert.deepEqual(impact[0].scale, [1,1,1]);
assert.deepEqual(impact[15].scale, [1,1,1]);
assert.ok(impact[25].scale[2] < 0.9 && impact[25].scale[0] > 1);
assert.deepEqual(impact[35].scale, [1,1,1]);
for (const s of impact) {
  assert.ok(Math.abs(s.scale.reduce((a,b) => a*b, 1) - 1) < 1e-8);
  assert.ok(Math.abs(s.centerZ - 12*s.scale[2]/2 - s.bottom) < 1e-8);
}
assert.throws(() => materialImpact(15, {material: 'rigid', contact: 15, recover: 35,
  height: 12, floor: 0, compression: 0.18}), /elastic/i);
const followers = trace('compliant-lever-follow-through');
assert.ok(followers.slice(0, 34).every(s => s.follower === 0)); // command ends at 25; lag 8
assert.ok(followers[25].driver === Math.PI/3 && followers[25].follower === 0);
assert.ok(Math.abs(followers.at(-1).follower - Math.PI/3) < 1e-10);
followers.forEach((s, i) => {
  assert.ok(Math.abs(Math.hypot(s.tip[0]-s.pin[0], s.tip[1]-s.pin[1]) - 5) < 1e-8);
  assert.ok(s.follower <= s.driver + 1e-8);
  if (i) assert.ok(s.follower + 1e-8 >= followers[i-1].follower);
});
assert.throws(() => compliantFollower(5, {command: [4, 25], lagFrames: 8, followEnd: 62,
  pin: [10, 15], radius: 0, initialAngle: 0, targetAngle: Math.PI / 3}), /invalid/i);

const arc = trace('anchored-pivot-arc');
for (const s of arc) {
  assert.ok(Math.abs(Math.hypot(s.inner[0]-s.pin[0], s.inner[1]-s.pin[1]) - 5) < 1e-8);
  assert.ok(Math.abs(Math.hypot(s.outer[0]-s.pin[0], s.outer[1]-s.pin[1]) - 20) < 1e-8);
  assert.ok(Math.abs(Math.hypot(s.outer[0]-s.inner[0], s.outer[1]-s.inner[1]) - 15) < 1e-8);
}
assert.ok(Math.abs(arc.at(-1).outer[0]-20) < 1e-8 && Math.abs(arc.at(-1).outer[1]-50) < 1e-8);
const layered = trace('causal-detail-overlap');
const onsets = [layered.findIndex(s=>s.event>0), ...[0,1,2].map(i=>layered.findIndex(s=>s.details[i]>0))];
assert.deepEqual(onsets, [6,14,22,30]);
assert.ok(layered.every(s => s.event >= s.details[0] && s.details[0] >= s.details[1] && s.details[1] >= s.details[2]));
assert.deepEqual(layered.at(-1), {event: 1, details: [1,1,1]});

const network = trace('branched-command');
assert.ok(network.slice(0,17).every(s=>s.branches.every(b=>b.point===null&&!b.received)));
assert.deepEqual(network[17].branches[0].point, [12,0,0]);
assert.ok(network.slice(0,23).every(s=>s.branches[1].point===null&&!s.branches[1].received));
assert.deepEqual(network[23].branches[1].point, [12,0,0]);
assert.equal(network.findIndex(s=>s.branches[0].received),25);
assert.equal(network.findIndex(s=>s.branches[1].received),39);
assert.ok(network.at(-1).branches.every(b=>b.received && b.point===null));
const contours = trace('same-landmarks-to-scheme');
assert.deepEqual(contours[0], [[0,0],[26,4],[22,16],[4,12]]);
assert.deepEqual(contours.at(-1), [[0,0],[24,0],[24,16],[0,16]]);
for (const p of contours)
  assert.ok(p.every((a,i)=>{
    const b=p[(i+1)%p.length], c=p[(i+2)%p.length];
    return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]) > 0;
  }), 'contour lost convex winding');

const pull = trace('context-pullout');
assert.deepEqual(pull[0], zooms.at(-1));
assert.deepEqual(pull.at(-1), zooms[0]);
assert.ok(pull.every((s,i)=>!i || s.context+1e-8>=pull[i-1].context && s.cam.zoom<=pull[i-1].cam.zoom+1e-8));
const inset = trace('anchored-inset');
assert.equal(inset[0].inset.opacity,0);
assert.equal(inset.at(-1).inset.opacity,1);
assert.ok(inset.slice(0,45).every(s=>s.inset.opacity===0));
for(const s of inset) {
  assert.deepEqual(s.inset.focus,[65,65]);
  assert.ok(Math.abs(s.inset.zoom - inset[0].inset.zoom)<1e-10);
  assert.deepEqual(s.inset.at,[s.x+s.scale*10,s.y+s.scale*10]);
}
const follow = trace('same-object-camera-follow');
const before = follow.filter(s=>s.beat==='bread-and-glance' && s.phase==='before');
const action = follow.filter(s=>s.beat==='bread-and-glance' && s.phase==='action');
assert.ok(before.length>2 && action.length>2);
assert.ok(before.at(-1).view.scale>before[0].view.scale);
assert.ok(before.every(s=>s.state.tray===0));
assert.ok(action.every(s=>s.view.scale===action[0].view.scale));
assert.ok(action.some(s=>s.state.tray>0));
const clocks = trace('matched-elapsed-comparison');
assert.deepEqual(clocks[0],[0,0]);
assert.deepEqual(clocks.at(-1),[6,6]);
assert.ok(clocks.some(s => s[0]===6 && s[1]===0));
assert.ok(clocks.every((s,i)=>s.every((t,j)=>t>=0 && t<=6+1e-8 && (!i||t>=clocks[i-1][j]))));
const recall = trace('evidence-replay');
for (const s of recall.filter(s=>s.beat==='remembered-incident')) {
  const prior=recall[s.livedFrame];
  assert.ok(s.livedFrame<840 && prior.beat!=='remembered-incident');
  for(const k of ['hatch','tray','look','walker']) assert.deepEqual(s[k],prior[k],k+' differs in replay');
}
const payoff = trace('held-visible-payoff');
assert.ok(payoff.slice(0,10).every(s=>s.phase==='before'&&s.progress===0));
assert.ok(payoff.slice(38,56).every(s=>s.phase==='result'&&s.progress===1));
assert.equal(payoff[56].phase,'end');

const tokens = trace('conserved-token-transfer');
assert.deepEqual(tokens[0].map(t=>[t.id,t.area,t.position]),[['first','source',[0,0]],['second','source',[0,5]]]);
assert.deepEqual(tokens.at(-1).map(t=>[t.id,t.area,t.position]),[['first','destination',[15,20]],['second','destination',[20,20]]]);
for(const frame of tokens) {
  assert.deepEqual(frame.map(t=>t.id),['first','second']);
  for(const [i,t] of frame.entries()) {
    const [x,y]=t.position;
    assert.ok(i===0 ? (y===0||x===15) : (y===5||x===20));
    if(t.area!=='transit') assert.deepEqual(t.position,(t.area==='source'?tokens[0]:tokens.at(-1))[i].position);
  }
}
assert.throws(()=>compileTokenTransfer([{id:'first',path:[[0,0],[0,0]],window:[0,1]}]),/degenerate/i);
assert.throws(()=>compileTokenTransfer([{id:'first',path:[[0,0],[1,1]],window:[0,4]},
  {id:'first',path:[[1,1],[2,2]],window:[6,8]}]),/duplicate/i);
const quantities=trace('conserved-quantity-split');
assert.equal(quantities[0].source,100);
assert.deepEqual(quantities.at(-1),{source:0,branches:[{id:'left',transit:0,arrived:60},{id:'right',transit:0,arrived:40}]});
assert.ok(quantities.every(s=>Math.abs(s.source+s.branches.reduce((a,b)=>a+b.transit+b.arrived,0)-100)<1e-8));
assert.ok(quantities.slice(0,30).every(s=>s.branches[0].arrived===0));
assert.ok(quantities.slice(0,50).every(s=>s.branches[1].arrived===0));
assert.throws(()=>compileConservedSplit(100,[{id:'a',share:.6,window:[0,4]},{id:'b',share:.5,window:[4,8]}]),/summing/);
const jobs=trace('one-capacity-fifo');
assert.deepEqual(jobs[9].map(j=>j.status),['service','waiting','not-arrived']);
assert.deepEqual(jobs[18].map(j=>j.status),['done','service','waiting']);
assert.deepEqual(jobs[30].map(j=>j.status),['done','done','service']);
assert.equal(jobs.findIndex(s=>s[2].status==='done'),47);
assert.ok(jobs.every(s=>s.filter(j=>j.status==='service').length<=1));
assert.ok(jobs.every((s,i)=>s.every(j=>j.status!=='done'||i>=j.end)));
assert.throws(()=>compileQueue([{id:'a',arrives:0,serviceFrames:0}]),/invalid/i);
const thresholdTrace=trace('accumulation-threshold-actuator');
assert.ok(thresholdTrace.slice(0,35).every(s=>!s.reached&&s.progress===0));
assert.deepEqual(thresholdTrace[35],{value:6,reached:true,progress:0});
assert.deepEqual(thresholdTrace[53],{value:6,reached:true,progress:1});
assert.ok(!compileThreshold([{frame:3,amount:2}],5,4)(90).reached);
assert.throws(()=>compileThreshold([{frame:3,amount:-2}],5,4),/invalid/i);
const feedbackTrace=trace('bounded-negative-feedback');
assert.ok(feedbackTrace.every((s,i)=>s.value<=s.target && (!i||s.value>=feedbackTrace[i-1].value)));
assert.ok(feedbackTrace.slice(0,8).every(s=>s.value===2&&s.measured===2));
assert.deepEqual(feedbackTrace[24],{cycle:1,measured:6,error:4,value:6,target:10,held:false});
assert.deepEqual(feedbackTrace[96],{cycle:4,measured:9.5,error:.5,value:9.5,target:10,held:true});
assert.throws(()=>compileFeedback({initial:2,goal:10,gain:2,cycleFrames:24,cycles:4}),/invalid/i);

console.log(`Anatomy technique catalogue: ${ids.length} executable examples, exact endpoint/causality checks and out-of-order probes passed.`);
