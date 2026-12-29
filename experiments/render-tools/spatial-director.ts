import {BoxGeometry, BufferGeometry, Color, Euler, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Quaternion, Shape, SphereGeometry, Vector2, Vector3} from 'three';
import {drawingBounds,solidBounds,type RecordedSolid,type CameraEnvelopes} from '../../src/lib/anatomy-spatial-director';
import type {Point3 as AnatomyPoint,Frame} from '../../src/lib/assembly';
import {SHADE} from '../../src/theme/anatomy';
import {COLORS} from '../../src/theme/tokens';
import {checkRect,type FixedView,type Point3,type Rect} from './layers';

/** A proper right handed change of basis: Anatomy z-up and Three y-up.
 * All meshes, bounds, lights, and anchors use the same mapping. */
export const world=(p:AnatomyPoint):Point3=>[-p[0],p[2],p[1]];
const vector=(p:AnatomyPoint)=>new Vector3(...world(p));
export const towardModel=(view:FixedView):AnatomyPoint=>{
  const v=new Vector3(0,0,1).applyQuaternion(new Quaternion().setFromEuler(new Euler(...view.rotation,'XYZ')).invert());
  return [-v.x,v.z,v.y];
};

export function fitSpatialShot(rect:Rect,solids:readonly RecordedSolid[],subjectNames:readonly string[],rotation:Point3,detail:number,envelopes:CameraEnvelopes={}):FixedView {
  checkRect(rect);
  if(!rotation.every(Number.isFinite)||!Number.isFinite(detail)||detail<0||detail>1||
    !subjectNames.length||new Set(subjectNames).size!==subjectNames.length) throw Error('Invalid spatial shot');
  const required=subjectNames.map(name=>{
    const s=solids.find(p=>p.name===name);if(!s)throw Error('Missing spatial subject '+name);return s;
  });
  const e=new Euler(...rotation,'XYZ');
  const project=(point:AnatomyPoint):[number,number]=>{
    const p=vector(point).applyEuler(e);return [p.x,p.y];
  };
  const full=drawingBounds(solids,project,envelopes),target=drawingBounds(required,project,envelopes);
  const b=full.map((v,i)=>v+(target[i]-v)*detail);
  const margin=1.6;
  return {rotation,zoom:Math.min((rect.width-36)/(b[2]-b[0]+2*margin),(rect.height-36)/(b[3]-b[1]+2*margin)),
    offset:[-(b[0]+b[2])/2,-(b[1]+b[3])/2,0]};
}

type ProfileSolid=RecordedSolid & {F:Frame;poly:[number,number][];s0:number;s1:number};
function poseMatrix(F:Frame) {
  return new Matrix4().makeBasis(vector(F.u),vector(F.v),vector(F.a)).setPosition(vector(F.o));
}
/** Convert the SAME recorded posed geometry used in SVG, not an approximate
 * replacement. Only supported shapes, no silent fallback. */
export function meshForSolid(s:RecordedSolid):BufferGeometry {
  solidBounds(s);
  let g:BufferGeometry;
  if(s.kind==='prism'){
    const p=s as ProfileSolid;
    const shape=new Shape(p.poly.map(([x,y])=>new Vector2(x,y)));
    g=new ExtrudeGeometry(shape,{depth:p.s1-p.s0,bevelEnabled:false});
    g.translate(0,0,p.s0);g.applyMatrix4(poseMatrix(p.F));
  } else if(s.kind==='body'){
    const p=s as ProfileSolid;
    const profile=p.poly.filter((v,i)=>i===0||v.some((n,k)=>n!==p.poly[i-1][k]));
    g=new LatheGeometry(profile.map(([h,r])=>new Vector2(r,h)),64);
    // Lathe uses Y for axial height and +X/+Z for the radial plane.
    g.rotateX(Math.PI/2);g.applyMatrix4(poseMatrix(p.F));
  } else if(s.kind==='ball'){
    const p=s as RecordedSolid & {o:AnatomyPoint;r:number};
    g=new SphereGeometry(p.r,32,20);g.translate(...world(p.o));
  } else if(s.kind==='box'){
    const p=s as RecordedSolid & {o:AnatomyPoint;axes:[AnatomyPoint,AnatomyPoint,AnatomyPoint];half:AnatomyPoint};
    g=new BoxGeometry(2*p.half[0],2*p.half[1],2*p.half[2]);
    g.applyMatrix4(poseMatrix({o:p.o,u:p.axes[0],v:p.axes[1],a:p.axes[2]}));
  } else throw Error('No spatial mesh converter for '+s.name);
  g.computeBoundingBox();
  return g;
}

/** Directional four-tone material from the existing Anatomy palette. Light
 * improves the exposed face during a close-up; neither physics nor accent
 * ownership changes. Per-face colour is exact, with no arbitrary RGB lighting. */
export function shadeGeometry(g:BufferGeometry,active:boolean,light:Point3):BufferGeometry{
  const result=g.index?g.toNonIndexed():g.clone();
  const normal=result.getAttribute('normal');
  const color:number[]=[];
  const l=new Vector3(...light).normalize();
  const palette=active?[SHADE.litShade,COLORS.accent,COLORS.accent,COLORS.accent]:
    [SHADE.s0,SHADE.s1,SHADE.s2,SHADE.top];
  for(let i=0;i<normal.count;i+=3){
    const n=new Vector3().fromBufferAttribute(normal,i).add(new Vector3().fromBufferAttribute(normal,i+1)).add(new Vector3().fromBufferAttribute(normal,i+2)).normalize();
    const d=n.dot(l);
    const t=Math.max(0,Math.min(3,(d+1)*1.5));
    const k=Math.floor(t);
    const c=new Color(palette[k]).lerp(new Color(palette[Math.min(3,k+1)]),t-k);
    color.push(c.r,c.g,c.b,c.r,c.g,c.b,c.r,c.g,c.b);
  }
  result.setAttribute('color',new Float32BufferAttribute(color,3));
  return result;
}
