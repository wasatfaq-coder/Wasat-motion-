import {Assembly,G} from '../../src/lib/assembly';
import {anatomyProjection} from '../../src/lib/anatomy';
import {type BlueprintSheet,type Point3} from '../../src/lib/blueprint-sheet';
import {type TrajectoryDescriptor,type TranslationGroup} from '../../src/lib/blueprint-contact-trajectory';

const parts:BlueprintSheet['parts'] = [
  {id:'base',mount:'ground',purpose:'foundation',dimensions:[20,20,2]},
  {id:'rail',mount:'base',purpose:'support rail',dimensions:[16,4,1]},
  {id:'slider',mount:'rail',purpose:'moving head',dimensions:[3,3,2]},
  {id:'shaft',mount:'base',purpose:'hinge shaft',dimensions:[2,2,4]},
  {id:'bearing',mount:'shaft',purpose:'hinge sleeve',dimensions:[4,4,2]},
];
const point=(x:number,y:number,z:number):Point3=>[x,y,z];
const c=(id:string,fromPart:string,toPart:string,p:Point3,mode:BlueprintSheet['contacts'][number]['mode'],tolerance=.1)=>
  ({id,fromPart,toPart,fromPoint:p,toPoint:p,mode,tolerance});
export const sheet:BlueprintSheet={objectId:'trajectory-fixture',kind:'mechanism',units:'kit',bounds:{width:20,depth:20,height:12},
  sources:[{id:'one',view:'section',ref:'docs/test-fixture'}],parts,
  contacts:[c('rail-seat','rail','base',point(0,0,2),'seat'),c('rail-slide','slider','rail',point(-5,0,3),'slide'),
    c('shaft-seat','shaft','base',point(0,6,2),'seat'),c('bearing-axis','bearing','shaft',point(0,6,4),'hinge')]};
export const descriptor:TrajectoryDescriptor={sheet,
  bindings:parts.map(p=>({partId:p.id,solidName:'trajectory.'+p.id})),
  pointsAt:(p,id)=>{const a=sheet.contacts.find(c=>c.id===id)!;
    return id==='rail-slide'?{fromPoint:point(-5+10*p,0,3),toPoint:point(-5+10*p,0,3)}:{fromPoint:a.fromPoint,toPoint:a.toPoint};}};
type Fault='gap'|'sink'|'axis'|'interfere'|'detached'|'travel'|'floating';
export function build(phase:number,fault?:Fault){
  const atDefect=Math.abs(phase-.17)<1e-8;
  const a=new Assembly('trajectory',anatomyProjection(10),{role:'mechanism'});
  a.slab('base',{x:-10,y:-10,w:20,d:20,r:0},atDefect&&fault==='floating'?.5:0,2,{ground:true});
  a.slab('rail',{x:-8,y:-2,w:16,d:4,r:0},2,1);
  a.cyl('slider',-5+10*phase,fault==='travel'&&atDefect?.2:0,1.5,
    3+(atDefect&&fault==='gap'?.2:atDefect&&fault==='sink'?-.2:0),2,
    fault==='detached'&&atDefect?{piece:'slider',move:[.1,0,0]}:{});
  a.cyl('shaft',0,6,1,2,4);
  a.ring('bearing',0,2,atDefect&&fault==='interfere'?.8:1.04,2,
    G.frameAlong([atDefect&&fault==='axis'?.25:0,6,3],[0,0,1]));
  return a;
}
export const translations:TranslationGroup[]=[{id:'travel',kind:'translate',members:['slider'],guide:'rail',vector:[10,0,0]}];
export const stateSweep={rig:(phase:number)=>build(phase)};
export const contactTrajectory={rig:descriptor};

export const rotationDescriptor:TrajectoryDescriptor={...descriptor,
  sheet:{...sheet,parts:[...sheet.parts,{id:'handle',mount:'bearing',purpose:'off-axis visible rotational witness',dimensions:[.5,.5,1]}],
    contacts:[...sheet.contacts,c('handle-seat','handle','bearing',point(1.5,6,5),'seat')]},
  bindings:[...descriptor.bindings,{partId:'handle',solidName:'trajectory.handle'}],
  pointsAt:(p,id)=>{
    if(id!=='handle-seat')return descriptor.pointsAt!(p,id);
    const v=point(1.5*Math.cos(p*Math.PI/2),6+1.5*Math.sin(p*Math.PI/2),5);
    return {fromPoint:v,toPoint:v};
  }};
export const rotation={id:'turn',kind:'rotate' as const,members:['bearing','handle'],guide:'shaft',angleDeg:90,witness:'handle'};
export function buildRotation(phase:number,physicalPhase=phase){
  const a=build(phase);
  a.cyl('handle',1.5*Math.cos(physicalPhase*Math.PI/2),6+1.5*Math.sin(physicalPhase*Math.PI/2),.25,5,1);
  return a;
}
export const MECHANISM=build(0);
