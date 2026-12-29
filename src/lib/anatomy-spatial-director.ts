import {A, type Assembly, type Point3} from './assembly';
import {artView, type Bounds} from './anatomy-art';
import {iso} from '../vendor/anatomy/iso-kit';
import {SAFE, ZONES} from '../theme/layout';

// Shared geometry witnesses for authored Assembly scenes. Never silently omit a part.
// This adapter deliberately accepts only stationary-in-recorder (already posed) solids.
export type RecordedSolid = {name: string; kind: string; move?: Point3; piece?: string; cut?: unknown; [key: string]: unknown};
export type SolidBounds = {min: Point3; max: Point3};
export function posedSolids(assembly: Assembly): RecordedSolid[] {
  const solids = assembly.R.solids as RecordedSolid[];
  if (!solids.length || assembly.R.routes.length || new Set(solids.map(s=>s.name)).size !== solids.length)
    throw Error('Spatial director requires unique posed solids, no unconverted routes');
  for (const s of solids) {
    if (!['prism','body','ball','box'].includes(s.kind) || s.cut || s.piece || s.move?.some(v=>v!==0))
      throw Error('Unsupported or unposed spatial solid: '+s.name);
    solidBounds(s);
  }
  return solids;
}
export function solidBounds(s: RecordedSolid): SolidBounds {
  const b = A.boundsOf(s) as SolidBounds;
  if (![...b.min,...b.max].every(Number.isFinite) || b.min.some((v,i)=>v>=b.max[i]))
    throw Error('Invalid solid bounds: '+s.name);
  return b;
}
export function corners({min,max}: SolidBounds): Point3[] {
  return [min[0],max[0]].flatMap(x=>[min[1],max[1]].flatMap(y=>[min[2],max[2]].map(z=>[x,y,z] as Point3)));
}
export type CameraEnvelopes=Readonly<Record<string,SolidBounds>>;
export function drawingBounds(solids: readonly RecordedSolid[], project: (p: Point3)=>readonly [number,number],envelopes:CameraEnvelopes={}): Bounds {
  if (!solids.length) throw Error('Missing shot geometry');
  const points=solids.flatMap(s=>{
    const actual=solidBounds(s),envelope=envelopes[s.name];
    if(!envelope)return corners(actual);
    if(![...envelope.min,...envelope.max].every(Number.isFinite)||actual.min.some((v,i)=>v<envelope.min[i]-1e-6)||
      actual.max.some((v,i)=>v>envelope.max[i]+1e-6))throw Error('Pose escaped authored camera envelope: '+s.name);
    return corners(envelope);
  }).map(project);
  if (!points.every(p=>p.every(Number.isFinite))) throw Error('Invalid projected bounds');
  return [Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),
    Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
}
const dot=(a:Point3,b:Point3)=>a.reduce((n,x,i)=>n+x*b[i],0);
const add=(a:Point3,b:Point3,t:number):Point3=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t];
/** A conservative surface-visibility check. Ray march actual recorder SDFs,
 * including the owner's nearer surface. Uncertain / exhausted march hides the
 * annotation rather than claiming that a floating point denotes a real part. */
export function visibleSurface(solids: readonly RecordedSolid[], owner: string, point: Point3, towardCamera: Point3) {
  const target=solids.find(s=>s.name===owner);
  if (!target || !point.every(Number.isFinite) || Math.abs(Math.hypot(...towardCamera)-1)>1e-6 ||
      Math.abs(A.sdf(target,point))>0.005) return false;
  const max=Math.max(...solids.flatMap(s=>corners(solidBounds(s))).map(p=>dot(p,towardCamera)))-dot(point,towardCamera)+0.1;
  // Go from camera to target: a nearer surface must never be treated as the anchor.
  let t=max;
  for(let i=0;i<512 && t>0.012;i++){
    const p=add(point,towardCamera,t);
    const d=Math.min(...solids.map(s=>A.sdf(s,p) as number));
    if(!Number.isFinite(d)||d<0.003) return false;
    t-=Math.min(t,Math.max(0.002,d*0.72));
  }
  return t<=0.012;
}
/** Framing solves the exact posed geometry within the safe band, using the
 * existing Anatomy art camera. A fixed world-sized margin prevents breathing
 * while a working part rotates; detail fit may omit contextual solids only by
 * explicit name. */
export function svgSpatialView(assembly: Assembly, required: readonly string[], detail: number,envelopes:CameraEnvelopes={}) {
  if (!Number.isFinite(detail)||detail<0||detail>1) throw Error('Invalid shot progress');
  const solids=posedSolids(assembly);
  if(!required.length||new Set(required).size!==required.length) throw Error('Missing/duplicate shot subjects');
  const subjects=required.map(name=>{
    const s=solids.find(s=>s.name===name);
    if(!s) throw Error('Unknown shot subject: '+name);
    return s;
  });
  const project=(p:Point3)=>iso(p,assembly.P);
  const overall=drawingBounds(solids,project,envelopes), focus=drawingBounds(subjects,project,envelopes);
  // Interpolate bounds, not unrelated pixel positions; all required subjects
  // remain inside every intermediate fitted rectangle.
  const blend=(i:number)=>overall[i]+(focus[i]-overall[i])*detail;
  const b:Bounds=[blend(0),blend(1),blend(2),blend(3)];
  const padded:Bounds=[b[0]-4,b[1]-4,b[2]+4,b[3]+4];
  const view=artView(padded,0.84,ZONES.graphicsTop+90);
  const toScreen=(p:Point3):[number,number]=>{
    const [x,y]=project(p);
    return [view.x+view.scale*(x-(padded[0]+padded[2])/2),view.y+view.scale*(y-view.focus)];
  };
  return {view, toScreen, solids, bounds:padded, towardCamera:A.cameraBasis(assembly.P).V as Point3};
}
export function calloutAnchor(solids: readonly RecordedSolid[], owner:string, point:Point3, towardCamera:Point3,
  project:(p:Point3)=>readonly [number,number]) {
  if(!visibleSurface(solids,owner,point,towardCamera)) return null;
  const [x,y]=project(point);
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<SAFE.left+12||x>1080-SAFE.right-12||
    y<ZONES.graphicsTop+100||y>ZONES.graphicsBottom-12) return null;
  return {x,y};
}
