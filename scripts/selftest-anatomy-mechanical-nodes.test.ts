import assert from 'node:assert/strict';
import test from 'node:test';
import {Assembly,type Point3} from '../src/lib/assembly';
import {roomProjection} from '../src/lib/room-projection';
import {appendMechanicalNode,MECHANICAL_NODE_KINDS,verifyMechanicalNode,verifyMechanicalPortConnection,
  type MechanicalNodeKind,type MechanicalNodeSpec} from '../src/lib/anatomy-mechanical-nodes';

function build(kind:MechanicalNodeKind,phase:number,params:Record<string,number>={},origin:Point3=[0,0,0],scale=1,azimuth=45){
  const a=new Assembly('proof',roomProjection(8,azimuth),{role:'prop'});
  const spec:MechanicalNodeSpec={id:'node',kind,origin,scale,params};
  const node=appendMechanicalNode(a,spec,phase);
  return {a,node};
}
const close=(a:number,b:number)=>Math.abs(a-b)<1e-8;

test('all eleven real Assembly nodes: every integer pose at 60 fps, exact ports, contacts, inventory and lint',()=>{
  let poses=0;
  for(const kind of MECHANICAL_NODE_KINDS)for(let frame=0;frame<=60;frame++){
    const {a,node}=build(kind,frame/60);
    assert.deepEqual(verifyMechanicalNode(a,node),[],kind+' frame '+frame);
    assert.deepEqual(a.lint(),[],kind+' frame '+frame);
    const svg=a.svg();
    assert.ok(svg.includes('<path'),kind+' must produce painted geometry');
    for(const id of node.parts)assert.equal([...a.R.solids,...a.R.routes].filter((s:{name:string})=>s.name===id).length,1);
    poses++;
  }
  assert.equal(poses,671);
});

test('native geometry audit including settled paint order at rest, intermediate and ending poses',()=>{
  for(const kind of MECHANICAL_NODE_KINDS)for(const phase of [0,.5,1]){
    const {a,node}=build(kind,phase);
    a.settle();
    assert.deepEqual(verifyMechanicalNode(a,node),[]);
    const report=a.audit();
    assert.equal(report.failures,0,kind+' phase '+phase+' '+report.report);
  }
});

test('non-default sizes, origin, scale, view and motion are real geometry, not a hardcoded example',()=>{
  const fixtures:Record<MechanicalNodeKind,Record<string,number>>={
    'selector-gate':{travel:11},
    'balance-beam':{leftWeight:2.8,rightWeight:.6,arm:13,maxAngle:18},
    'eccentric-cam':{radius:6,eccentricity:4.7,turns:2.5},
    'belt-drive':{radius:5,spacing:18,thickness:.5,turns:2},
    'guided-gripper':{width:4.5,opening:5},
    'magazine':{count:7,travel:5,gap:1.2},
    'rotary-flap':{laneHalfWidth:3.8,length:16},
    'dial-indicator':{radius:7,range:40,startValue:39,endValue:12,ticks:8},
    'indexed-drum':{radius:5.8,startIndex:8,steps:5},
    'coil-spring':{radius:3.1,wireRadius:.21,height:14,compression:2.8,turns:2},
    'through-beam':{travel:15,tokenWidth:3},
  };
  for(const kind of MECHANICAL_NODE_KINDS)for(let frame=0;frame<=30;frame++){
    const {a,node}=build(kind,frame/30,fixtures[kind],[14,-22,3],.65,60);
    assert.deepEqual(verifyMechanicalNode(a,node),[],kind+' param frame '+frame);
    assert.deepEqual(a.lint(),[],kind+' param frame '+frame);
    assert.ok(node.ports.mount.point[2]===3);
  }
});

test('kinematic and causal invariant tests use independent formulas and conditions',()=>{
  for(let f=0;f<=60;f++){
    const phase=f/60;
    const gate=build('selector-gate',phase).node.state;
    assert.ok(gate.passage===0||gate.opening===1);
    if(gate.passage>0)assert.ok(gate.gateY+6<-1.5);
    assert.equal(gate.tokenX,-2+10*gate.passage);
    const mag=build('magazine',phase,{count:6,travel:4}).node.state;
    assert.equal(mag.count,6);assert.ok(close(mag.leadX,4*phase));
    const grip=build('guided-gripper',phase,{width:2,opening:4}).node;
    assert.ok(close(grip.state.gap,2+8*(1-phase)));
    assert.equal(grip.contacts.filter(c=>c.mode==='clamp').length,phase===1?2:0);
    const cam=build('eccentric-cam',phase,{radius:4,eccentricity:1.5}).node.state;
    assert.ok(close(cam.shoeX,4+1.5*Math.cos(2*Math.PI*phase)));assert.equal(cam.stroke,3);
    const tilt=build('balance-beam',phase,{leftWeight:2.5,rightWeight:.6}).node.state;
    assert.ok(phase===0?tilt.angle===0:tilt.angle>0);
    const belt=build('belt-drive',phase).node.state;
    assert.equal(belt.outputAngle,belt.angle);assert.equal(belt.ratio,1);
    assert.ok(belt.pathTravel>=0&&belt.pathTravel<belt.pathLength);
    const flap=build('rotary-flap',phase).node.state;
    assert.ok(flap.passage===0||close(flap.angle,Math.PI/2));
    const dial=build('dial-indicator',phase,{range:40,startValue:5,endValue:35}).node.state;
    assert.ok(close(dial.value,5+30*phase));assert.ok(close(dial.angle,-.75*Math.PI+dial.value/40*1.5*Math.PI));
    const gapPose=build('magazine',phase,{count:5,travel:3,gap:1}),gapMagazine=gapPose.node;
    assert.deepEqual(verifyMechanicalNode(gapPose.a,gapMagazine),[]);
    const advance=phase*7;
    assert.ok(close(gapMagazine.state.leadX,Math.max(0,advance-4)));
    assert.equal(gapMagazine.contacts.filter(c=>/item-\d+-advance/.test(c.id)).length,Math.min(5,Math.floor(advance+1e-8)+1));
    const drum=build('indexed-drum',phase,{startIndex:9,steps:3}).node;
    if(drum.state.turn>0&&drum.state.turn<1)assert.equal(drum.state.unlocked,1);
    if(!drum.state.unlocked)assert.equal(drum.contacts.filter(c=>c.id==='index-lock').length,1);
    assert.ok(Number.isInteger(drum.state.index));
    if(phase===1)assert.equal(drum.state.index,2);
    const spring=build('coil-spring',phase).node.state;
    assert.ok(close(spring.wireLength,spring.initialWireLength));
    assert.ok(close(spring.height,12-3*phase));
    assert.ok(spring.minimumPitch>2*spring.wireRadius);
    const sensor=build('through-beam',phase,{travel:12,tokenWidth:2}).node.state;
    const blocked=Math.abs(12*(phase-.5))<=1+1e-8;
    assert.equal(sensor.blocked,blocked?1:0);assert.equal(sensor.beamClear,blocked?0:1);
  }
  const drumDrawing=build('indexed-drum',.25).a.R.items.find((i:{name:string})=>i.name==='proof.node.wheel').svg as string;
  const marks=[...drumDrawing.matchAll(/<path data-drum-index="(\d)" d="([^"]+)"/g)];
  assert.deepEqual(marks.map(m=>Number(m[1])),Array.from({length:10},(_,i)=>i));
  assert.equal(new Set(marks.map(m=>m[2])).size,10,'ten distinct engraved decimal patterns');
  assert.equal(build('balance-beam',1,{leftWeight:2,rightWeight:2}).node.state.angle,0);
  assert.ok(build('balance-beam',1,{leftWeight:1,rightWeight:3}).node.state.angle<0);
});

test('compatible ports are witnessed on opposing material surfaces; reject fake coincident coordinates, gap and reversed normals',()=>{
  const a=new Assembly('joined',roomProjection(8),{role:'prop'});
  a.slab('pad',{x:-20,y:-20,w:40,d:40,r:0},0,3,{ground:true});
  const node=appendMechanicalNode(a,{id:'mounted',kind:'selector-gate',origin:[0,0,3]},0);
  const from={part:'joined.pad',point:[0,0,3] as Point3,normal:[0,0,1] as Point3};
  assert.deepEqual(verifyMechanicalPortConnection(a,from,node.ports.mount),[]);
  assert.notDeepEqual(verifyMechanicalPortConnection(a,{...from,point:[0,0,3.2]},node.ports.mount),[]);
  assert.notDeepEqual(verifyMechanicalPortConnection(a,{...from,normal:[0,0,-1]},node.ports.mount),[]);
  assert.notDeepEqual(verifyMechanicalPortConnection(a,{...from,point:[99,99,3]},{...node.ports.mount,point:[99,99,3]}),[]);
  assert.notDeepEqual(verifyMechanicalPortConnection(a,{...from,normal:[0,0,2]},node.ports.mount),[]);
});

test('negative regressions: false/deleted contacts, ports, components, geometry, motion, duplicate namespace and invalid dimensions',()=>{
  const {a,node}=build('eccentric-cam',.17);
  let broken=structuredClone(node);
  broken.contacts.pop();assert.notDeepEqual(verifyMechanicalNode(a,broken),[]);
  broken=structuredClone(node);broken.contacts[0].point=[50,50,50];assert.notDeepEqual(verifyMechanicalNode(a,broken),[]);
  broken=structuredClone(node);delete broken.ports.output;assert.notDeepEqual(verifyMechanicalNode(a,broken),[]);
  broken=structuredClone(node);broken.parts.pop();assert.notDeepEqual(verifyMechanicalNode(a,broken),[]);
  broken=structuredClone(node);broken.state.shoeX=100;assert.notDeepEqual(verifyMechanicalNode(a,broken),[]);
  broken=structuredClone(node);broken.phase=.8;assert.notDeepEqual(verifyMechanicalNode(a,broken),[]);
  const body=a.R.solids.find((s:{name:string})=>s.name==='proof.node.eccentric');
  body.F.o[0]+=.2;assert.notDeepEqual(verifyMechanicalNode(a,node),[]);
  assert.throws(()=>appendMechanicalNode(a,{id:'node',kind:'eccentric-cam',origin:[0,0,0]},.1),/Duplicate/);
  assert.throws(()=>build('eccentric-cam',.1,{radius:3,eccentricity:3}),/Out of range/);
  assert.throws(()=>build('belt-drive',.1,{spacing:3}),/Out of range/);
  assert.throws(()=>build('magazine',.1,{count:2.5}),/Out of range/);
  assert.throws(()=>build('magazine',.1,{unregistered:1}),/Unknown/);
  assert.throws(()=>build('guided-gripper',-1),/phase/);
  assert.throws(()=>build('selector-gate',.1,{},[0,0,NaN]),/origin/);
  const spring=build('coil-spring',.4);
  spring.a.R.items.splice(spring.a.R.items.findIndex((i:{route?:string})=>i.route==='proof.node.coil'),1);
  assert.notDeepEqual(verifyMechanicalNode(spring.a,spring.node),[], 'missing rendered wire segment cannot pass');
  const sensor=build('through-beam',.5); sensor.node.state.beamClear=1;
  assert.notDeepEqual(verifyMechanicalNode(sensor.a,sensor.node),[], 'forged clear optical axis cannot pass');
});
