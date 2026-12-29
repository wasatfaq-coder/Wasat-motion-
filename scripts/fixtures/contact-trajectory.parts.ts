import {Assembly,G} from '../../src/lib/assembly';
import {anatomyProjection} from '../../src/lib/anatomy';
import {type BlueprintSheet,type Point3} from '../../src/lib/blueprint-sheet';
import {type TrajectoryDescriptor,type TranslationGroup,type ScrewGroup} from '../../src/lib/blueprint-contact-trajectory';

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
type Fault='gap'|'sink'|'axis'|'interfere'|'detached'|'travel'|'floating'|'reshape';
export function build(phase:number,fault?:Fault){
  const atDefect=Math.abs(phase-.17)<1e-8;
  const a=new Assembly('trajectory',anatomyProjection(10),{role:'mechanism'});
  a.slab('base',{x:-10,y:-10,w:20,d:20,r:0},atDefect&&fault==='floating'?.5:0,2,{ground:true});
  a.slab('rail',{x:-8,y:-2,w:16,d:4,r:0},2,1);
  a.cyl('slider',-5+10*phase,fault==='travel'&&atDefect?.2:0,atDefect&&fault==='reshape'?1.65:1.5,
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

// Cylindrical thread envelope with a material marker mounted to a moving nut:
// prove lead/rotation and fit, not the unmodelled helical thread surface.
export function screwRig(lead:number,angleDeg=720){
  const axis=[0,0,1] as const;
  const p=(phase:number)=>{
    const a=phase*angleDeg*Math.PI/180,z=5+lead*phase*angleDeg/360;
    return {z,handle:[1.5*Math.cos(a),1.5*Math.sin(a),z+2] as Point3};
  };
  const makeContact=(id:string,fromPart:string,toPart:string,point:Point3,mode:'seat'|'pin')=>
    ({id,fromPart,toPart,fromPoint:point,toPoint:point,mode,tolerance:.1});
  const sheet:BlueprintSheet={objectId:'screw-kinematic-fixture',kind:'mechanism',units:'kit',
    bounds:{width:20,depth:20,height:15},sources:[{id:'one',view:'section',ref:'docs/blueprint-contact-trajectory.md'}],
    parts:[{id:'base',mount:'ground',purpose:'foundation',dimensions:[20,20,2]},
      {id:'shaft',mount:'base',purpose:'cylindrical lead envelope',dimensions:[2,2,10]},
      {id:'nut',mount:'shaft',purpose:'coaxial collar',dimensions:[4,4,2]},
      {id:'marker',mount:'nut',purpose:'off-axis material witness',dimensions:[.4,.4,1]}],
    contacts:[makeContact('shaft-seat','shaft','base',[0,0,2],'seat'),
      makeContact('nut-pin','nut','shaft',[0,0,6],'pin'),
      makeContact('marker-seat','marker','nut',p(0).handle,'seat')]};
  const descriptor:TrajectoryDescriptor={sheet,
    bindings:sheet.parts.map(part=>({partId:part.id,solidName:'screw-rig.'+part.id})),
    pointsAt:(phase,id)=>{
      const state=p(phase),point=id==='nut-pin'?([0,0,state.z+1] as Point3):
        id==='marker-seat'?state.handle:sheet.contacts[0].fromPoint;
      return {fromPoint:point,toPoint:point};
    }};
  const screw:ScrewGroup={id:'screw-motion',kind:'screw',members:['nut','marker'],guide:'shaft',angleDeg,lead,witness:'marker'};
  function build(phase:number,resize=false,badClearance=false){
    const state=p(phase),atFault=Math.abs(phase-.17)<1e-8;
    const a=new Assembly('screw-rig',anatomyProjection(10),{role:'mechanism'});
    a.slab('base',{x:-10,y:-10,w:20,d:20,r:0},0,2,{ground:true});
    a.cyl('shaft',0,0,1,2,10);
    a.ring('nut',0,2,badClearance&&atFault?.8:1.04,resize&&atFault?2.2:2,G.frameAlong([0,0,state.z],axis));
    a.cyl('marker',state.handle[0],state.handle[1],.2,state.handle[2],1);
    return a;
  }
  return {descriptor,screw,build};
}

const defaultScrew=screwRig(1.25);
export const screwStateSweep={rig:(phase:number)=>defaultScrew.build(phase)};
export const screwContactTrajectory={rig:defaultScrew.descriptor};
export const SCREW_MECHANISM=defaultScrew.build(0);
