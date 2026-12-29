import {A, type Assembly, type Item} from './assembly';
import {verifyBlueprintSeatsAtSnapshot, type SeatSolidBinding} from './blueprint-seat-contact';
import {validateBlueprintIntegrity, type BlueprintSheet, type BlueprintContactSpec, type Point3} from './blueprint-sheet';

export type TrajectoryDescriptor = {
  sheet: BlueprintSheet;
  bindings: readonly SeatSolidBinding[];
  /** Override only coordinates of a declared contact, never its identity or type. */
  pointsAt?: (phase: number, contactId: string) => {fromPoint: Point3; toPoint: Point3};
};
export type TranslationGroup = {id:string; kind:'translate'; members:string[]; guide:string; vector:Point3};
export type RotationGroup = {id:string; kind:'rotate'; members:string[]; guide:string; angleDeg:number; witness:string};
export type MotionGroup = TranslationGroup | RotationGroup;
export type TrajectoryReport = {
  status: 'pass' | 'fail'; checkedFrames: number; expectedFrames: number;
  contactIds: string[]; nonPhysicalFlowIds: string[]; issues: string[];
};

// Axis proof is limited intentionally to ordinary cylindrical shafts and rings
// (rectangular lathe profiles). It does not assert tooth meshing, threaded fit,
// arbitrary joints or world collision tests.
type Body = {name: string; kind: string; F: {o: Point3; a: Point3; u: Point3; v: Point3}; poly: number[][]; cut?: unknown};
const EPS = .001;
const sub = (a: Point3,b: Point3): Point3 => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add = (a: Point3,b: Point3): Point3 => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const dot = (a: Point3,b: Point3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const scale = (a: Point3,n: number): Point3 => [a[0]*n,a[1]*n,a[2]*n];
const norm = (a: Point3)=>Math.hypot(...a);
const cross=(a:Point3,b:Point3):Point3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const radial=(p:Point3,axis:Point3)=>sub(p,scale(axis,dot(p,axis)));
const rotate=(p:Point3,axis:Point3,angle:number)=>add(add(scale(p,Math.cos(angle)),scale(cross(axis,p),Math.sin(angle))),scale(axis,dot(axis,p)*(1-Math.cos(angle))));
const angleDelta=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const nearLine = (p: Point3,o: Point3,axis: Point3)=>norm(sub(sub(p,o),scale(axis,dot(sub(p,o),axis)))) <= EPS;
const valid = (p:Point3)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
function bodyProfile(s: Body) {
  if(s?.kind!=='body'||s.cut||!s.F||!valid(s.F.o)||!valid(s.F.a)||!valid(s.F.u)||!valid(s.F.v)||
    [s.F.a,s.F.u,s.F.v].some(v=>Math.abs(norm(v)-1)>EPS)||
    Math.abs(dot(s.F.a,s.F.u))+Math.abs(dot(s.F.a,s.F.v))+Math.abs(dot(s.F.u,s.F.v))>EPS||
    !Array.isArray(s.poly)||s.poly.length!==4||s.poly.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))) return null;
  const ss=[...new Set(s.poly.map(p=>p[0]))].sort((a,b)=>a-b),rr=[...new Set(s.poly.map(p=>p[1]))].sort((a,b)=>a-b);
  if(ss.length!==2||rr.length!==2||rr[0]<0||rr[1]-rr[0]<=EPS||ss[1]-ss[0]<=EPS||
    new Set(s.poly.map(p=>p.join('/'))).size!==4) return null;
  // Rectangle edges, not a self-crossing bow tie.
  if(s.poly.some((p,i)=>{const q=s.poly[(i+1)%4];return p[0]!==q[0]&&p[1]!==q[1];}))return null;
  return {s0:ss[0],s1:ss[1],r0:rr[0],r1:rr[1]};
}
function verifyAxis(c:BlueprintContactSpec, a:Body,b:Body):string|null {
  const pa=bodyProfile(a),pb=bodyProfile(b);
  if(!pa||!pb) return 'requires actual cylindrical body and bore profiles; other joints need a dedicated verifier';
  const shaft=pa.r0===0?{shape:a,p:pa}:pb.r0===0?{shape:b,p:pb}:null;
  const bore=pa.r0===0?{shape:b,p:pb}:{shape:a,p:pa};
  if(!shaft||bore.p.r0<=0) return 'joint needs one solid shaft and one hollow bearing';
  if(Math.abs(Math.abs(dot(shaft.shape.F.a,bore.shape.F.a))-1)>1e-6 ||
    !nearLine(shaft.shape.F.o,bore.shape.F.o,bore.shape.F.a) ||
    !nearLine(c.fromPoint,shaft.shape.F.o,shaft.shape.F.a) ||
    !nearLine(c.toPoint,bore.shape.F.o,bore.shape.F.a) || norm(sub(c.fromPoint,c.toPoint))>EPS)
    return 'joint axes or declared centre do not coincide';
  const gap = bore.p.r0-shaft.p.r1;
  if(gap < -EPS || gap > Math.min(c.tolerance??.25,.25)+EPS)
    return 'pin/ring radial interference or excessive clearance';
  const axis=shaft.shape.F.a, o=shaft.shape.F.o;
  const boreSpan=[bore.p.s0,bore.p.s1].map(s=>dot(sub(add(bore.shape.F.o,scale(bore.shape.F.a,s)),o),axis)).sort((x,y)=>x-y);
  const lo=Math.max(shaft.p.s0,boreSpan[0]),hi=Math.min(shaft.p.s1,boreSpan[1]),s=dot(sub(c.fromPoint,o),axis);
  if(hi-lo<=2*EPS||s<=lo+EPS||s>=hi-EPS)return 'no material axial overlap at the declared joint centre';
  // Test actual SDF in a plane inside the overlap: shaft centre is material,
  // both radial surfaces exist, and the bore is genuinely hollow.
  const centre=add(o,scale(axis,s)),delta=scale(shaft.shape.F.u,shaft.p.r1);
  if(!(A.sdf(shaft.shape,centre)<-EPS)||!(A.sdf(bore.shape,centre)>EPS)||
    Math.abs(A.sdf(shaft.shape,add(centre,delta)))>EPS||
    Math.abs(A.sdf(bore.shape,add(centre,scale(shaft.shape.F.u,bore.p.r0))))>EPS)
    return 'joint signed-distance witness disagrees with shaft or bore';
  return null;
}
function centre(shape:Body):Point3 {
  const b=A.boundsOf(shape);
  if(!valid(b?.min)||!valid(b?.max))throw Error('invalid solid bounds');
  return scale(add(b.min,b.max),.5);
}
function poseAnchor(shape:Body):Point3 {
  // For a turned body the axial centroid of its profile is invariant when the
  // body rotates; ball/box world centres are exact. A prism uses its actual
  // extruded polygon point mean, which is rotation-covariant (not an AABB).
  if(shape.kind==='body'||shape.kind==='prism'){
    if(!shape.F||!valid(shape.F.o)||!valid(shape.F.a)||!valid(shape.F.u)||!valid(shape.F.v)||!Array.isArray(shape.poly)||!shape.poly.length)
      throw Error('missing local geometry for rotational witness');
    const F=shape.F, mean=(i:number)=>shape.poly.reduce((sum,p)=>sum+p[i],0)/shape.poly.length;
    if(shape.kind==='body')return add(F.o,scale(F.a,mean(0)));
    const prism=shape as Body&{s0:number;s1:number};
    return add(add(add(F.o,scale(F.a,(prism.s0+prism.s1)/2)),scale(F.u,mean(0))),scale(F.v,mean(1)));
  }
  if(shape.kind==='ball'||shape.kind==='box'){
    const o=(shape as Body&{o:Point3}).o;if(valid(o))return o;
  }
  throw Error('unsupported rotational witness solid kind '+shape.kind);
}
function exactSolids(assembly:Assembly, bindings:readonly SeatSolidBinding[], parts: Set<string>) {
  const out = new Map<string,Body>();
  const names = new Set<string>();
  if(!Array.isArray(assembly?.R?.solids)||!Array.isArray(assembly?.R?.items))throw Error('pose must return actual recorded Assembly');
  for(const binding of bindings) {
    if(!parts.has(binding.partId)||out.has(binding.partId)||typeof binding.solidName!=='string'||!binding.solidName||
        names.has(binding.solidName))throw Error('missing, reused or unregistered trajectory solid: '+binding.solidName);
    names.add(binding.solidName);
    const hits=assembly.R.solids.filter((s:Body)=>s.name===binding.solidName);
    if(hits.length!==1)throw Error('trajectory solid must resolve exactly once: '+binding.solidName);
    const owner=assembly.R.items.filter((i:Item)=>i.shapes.includes(hits[0]));
    if(owner.length!==1||typeof owner[0].svg!=='string'||!owner[0].svg.trim()||
      !Array.isArray(owner[0].move)||owner[0].move.some((v:number)=>v!==0)||
      (hits[0].move??[]).some((v:number)=>v!==0))throw Error('trajectory requires one drawable rebuilt solid, no unapplied SVG travel: '+binding.solidName);
    out.set(binding.partId,hits[0]);
  }
  return out;
}
/** Rebuild the actual Assembly at EVERY integer authored frame, not just endpoint
 * samples. Contact coordinates are world-space local witnesses. No report here
 * proves the rendered pixels, sub-frame collisions, or unsupported contact modes.
 */
export function verifyBlueprintContactTrajectory(descriptor:TrajectoryDescriptor,frameCount:number,build:(phase:number)=>Assembly,motions:readonly MotionGroup[]=[]):TrajectoryReport {
  const report:TrajectoryReport={status:'fail',checkedFrames:0,expectedFrames:frameCount,contactIds:[],nonPhysicalFlowIds:[],issues:[]};
  const {sheet,bindings,pointsAt}=descriptor??{};
  try{
    report.issues.push(...validateBlueprintIntegrity(sheet));
    if(!Number.isSafeInteger(frameCount)||frameCount<2||frameCount>10800)report.issues.push('trajectory requires 2..10800 exact frames');
    if(!Array.isArray(bindings)||typeof build!=='function'||pointsAt!==undefined&&typeof pointsAt!=='function')report.issues.push('invalid pose builder or bindings');
    if(report.issues.length)return report;
    const contacts=sheet.contacts.filter(c=>c.mode!=='flow');
    report.nonPhysicalFlowIds=sheet.contacts.filter(c=>c.mode==='flow').map(c=>c.id);
    // Flow is not a physical attachment and cannot cover a support.
    if(!contacts.length){report.issues.push('no actual physical contacts declared');return report;}
    for(const part of sheet.parts)if(part.mount!=='ground'&& !contacts.some(c=>
      (c.fromPart===part.id&&c.toPart===part.mount)||(c.toPart===part.id&&c.fromPart===part.mount)))
      report.issues.push('no physical mount witness for '+part.id+' -> '+part.mount);
    if(report.issues.length)return report;
    const partIds=new Set(sheet.parts.map(p=>p.id));
    if(!Array.isArray(motions)||motions.some(g=>!g||!partIds.has(g.guide)||
      !Array.isArray(g.members)||!g.members.length||g.members.includes(g.guide)||new Set(g.members).size!==g.members.length||g.members.some((m:string)=>!partIds.has(m))||
      (g.kind==='translate'?(!valid(g.vector)||norm(g.vector)<=EPS):
      g.kind==='rotate'?(!Number.isFinite(g.angleDeg)||Math.abs(g.angleDeg)<EPS||Math.abs(g.angleDeg)>=180*(frameCount-1)||
        !g.members.includes(g.witness)):true))){
      report.issues.push('missing exact trajectory binding or travel for every motion member and guide');return report;
    }
    for(const g of motions.filter((m):m is RotationGroup=>m.kind==='rotate')){
      if(!contacts.some(c=>['hinge','pin'].includes(c.mode)&&((c.fromPart===g.guide&&g.members.includes(c.toPart))||
        (c.toPart===g.guide&&g.members.includes(c.fromPart))))){
        report.issues.push('rotating group '+g.id+' missing shaft-bearing axis contact');return report;
      }
    }
    const home = new Map<string,Point3>();
    const rotations = new Map<string,{o:Point3;axis:Point3;members:Point3[];previous:number;angle:number}>();
    if(bindings.length!==partIds.size){report.issues.push('trajectory bindings must cover every blueprint part');return report;}
    const issue=(frame:number,id:string,problem:string)=>{if(report.issues.length<50)report.issues.push('frame '+frame+' / '+id+': '+problem);};
    for(let frame=0;frame<frameCount;frame++){
      const phase=frame/(frameCount-1);
      try{
        const assembly=build(phase);
        const byPart=exactSolids(assembly,bindings,partIds);
        for(const part of sheet.parts.filter(p=>p.mount==='ground')){
          const shape=byPart.get(part.id);
          if(!shape||!valid(A.boundsOf(shape).min)||Math.abs(A.boundsOf(shape).min[2])>EPS)
            issue(frame,part.id,'ground mount is not on declared ground plane');
        }
        for(const group of motions.filter((m):m is TranslationGroup=>m.kind==='translate')){
          const names=[group.guide,...group.members];
          const positions=names.map(n=>centre(byPart.get(n)!));
          if(frame===0)names.forEach((n,i)=>home.set(n,positions[i]));
          const deltas=positions.map((p,i)=>sub(p,home.get(names[i])!));
          if(norm(deltas[0])>EPS)issue(frame,group.id,'guide drifts');
          const movement=deltas[1], share=dot(movement,group.vector)/dot(group.vector,group.vector);
          if(!Number.isFinite(share)||share<-EPS||share>1+EPS||norm(sub(movement,scale(group.vector,share)))>EPS||
            deltas.slice(2).some(d=>norm(sub(d,movement))>EPS))
            issue(frame,group.id,'moving group fails declared rigid translation or axis');
          if(frame===frameCount-1&&norm(sub(movement,group.vector))>EPS)issue(frame,group.id,'full declared travel not reached');
        }
        for(const group of motions.filter((m):m is RotationGroup=>m.kind==='rotate')){
          const guide=byPart.get(group.guide)!;
          if(!bodyProfile(guide))throw Error('rotate guide must be actual cylindrical shaft or bore: '+group.guide);
          const origin=guide.F.o,axis=guide.F.a;
          const values=group.members.map(n=>sub(poseAnchor(byPart.get(n)!),origin));
          if(frame===0)rotations.set(group.id,{o:origin,axis,members:values,previous:0,angle:0});
          const old=rotations.get(group.id)!;
          if(norm(sub(origin,old.o))>EPS||norm(sub(axis,old.axis))>EPS)issue(frame,group.id,'rotation guide axis drifts or flips');
          const w=group.members.indexOf(group.witness);
          const u=radial(old.members[w],axis),v=radial(values[w],axis);
          if(norm(u)<.1||norm(v)<.1){issue(frame,group.id,'rotation requires a visible off-axis material witness');continue;}
          const delta=Math.atan2(dot(cross(u,v),axis),dot(u,v));
          const advance=angleDelta(delta,old.previous);
          if(Math.abs(advance)>=Math.PI-EPS)issue(frame,group.id,'rotation crosses ambiguous half-turn in one frame');
          old.angle+=advance;old.previous=delta;
          if(old.members.some((p,i)=>norm(sub(rotate(p,old.axis,delta),values[i]))>EPS))
            issue(frame,group.id,'rotating group fails common angle, radius or axial coherence');
          if(frame===frameCount-1&&Math.abs(old.angle-group.angleDeg*Math.PI/180)>EPS)
            issue(frame,group.id,'full declared visible angular travel not reached');
        }
        const atFrame=sheet.contacts.map(c=>pointsAt?{...c,...pointsAt(phase,c.id),id:c.id,mode:c.mode,fromPart:c.fromPart,toPart:c.toPart,tolerance:c.tolerance}:{...c});
        const poseSheet={...sheet,contacts:atFrame};
        const problems=validateBlueprintIntegrity(poseSheet);
        problems.forEach(p=>issue(frame,'blueprint',p));
        if(problems.length)continue;
        const seatSheet={...sheet,contacts:atFrame.filter(c=>c.mode==='seat'||c.mode==='slide').map(c=>({...c,mode:'seat' as const}))};
        if(seatSheet.contacts.length){
          const seats=verifyBlueprintSeatsAtSnapshot(seatSheet,assembly,bindings);
          if(seats.status!=='pass')seats.issues.forEach(p=>issue(frame,'seat/slide',p));
        }
        for(const c of atFrame.filter(c=>c.mode==='hinge'||c.mode==='pin')){
          const a=byPart.get(c.fromPart),b=byPart.get(c.toPart);
          const failure=a&&b?verifyAxis(c,a,b):'invalid shaft/bearing binding';
          if(failure)issue(frame,c.id,failure);
        }
        report.checkedFrames++;
      }catch(error){issue(frame,'pose',String(error));}
    }
    if(!report.issues.length&&report.checkedFrames===frameCount){report.status='pass';report.contactIds=contacts.map(c=>c.id);}
  }catch(error){report.issues.push(String(error));}
  return report;
}
