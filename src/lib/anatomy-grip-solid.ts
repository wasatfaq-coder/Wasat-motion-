import {palmContact} from './anatomy-faceless-actions';
import type {PropFrame, TwoHandState} from './anatomy-faceless-actions';
import {add, dot, len, mul, sub, unit, lerp3} from './rig';
import type {Side, V3} from './rig';

export type GripBox = {id: string; min: V3; max: V3};
export type GripBar = {
  id: string; a: V3; b: V3; radius: number;
  support: {box: string; point: V3}; // point strictly inside both the cylindrical bar and its supporting box
};

/** Use these very boxes and cylinder endpoints to draw the prop; do not check a smaller proxy. */
export type GripSolid = {body: string; boxes: readonly GripBox[]; handles: Readonly<Record<Side, GripBar>>};
type Contact = {side: Side; handle: string; gap: number; endMargin: number; normalAlignment: number};

const SIDES = ['L', 'R'] as const;
const finite3 = (p: V3) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const squared = (a: V3) => dot(a, a);
const EPS = 1e-5;

/** Inverse of the authored propPoint(): translate back, then rotate through -yaw around Z. */
export function gripLocal(frame: PropFrame, p: V3): V3 {
  const [x,y,z] = sub(p, frame.position);
  const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw);
  return [x * c + y * s, -x * s + y * c, z];
}

function dirLocal(frame: PropFrame, dir: V3): V3 {
  const [x,y,z] = dir; const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw);
  return [x * c + y * s, -x * s + y * c, z];
}

type Bounds = Pick<GripBox, 'min' | 'max'>;

/** Exact minimum squared distance of a segment to an AABB. Splitting at slab planes makes distance quadratic. */
export function distanceToGripBox(a: V3, b: V3, bounds: Bounds): number {
  const d = sub(b,a);
  const cuts = [0,1];
  for (let i=0; i<3; i++)
    if (Math.abs(d[i]) > EPS)
      for (const plane of [bounds.min[i], bounds.max[i]]) {
        const t = (plane - a[i]) / d[i];
        if (t > 0 && t < 1) cuts.push(t);
      }
  cuts.sort((x,y) => x-y);
  let nearest = Infinity;
  for (let k=1; k<cuts.length; k++) {
    const low=cuts[k-1], high=cuts[k], mid=(low+high)*.5;
    let qa=0,qb=0;
    for (let i=0;i<3;i++) {
      const probe = a[i] + d[i]*mid;
      const bound = clamp(probe,bounds.min[i],bounds.max[i]);
      if (bound !== probe) {qa+=d[i]*d[i]; qb+=d[i]*(a[i]-bound);}
    }
    const t=qa ? clamp(-qb/qa,low,high) : mid;
    let d2=0;
    for (let i=0;i<3;i++) {const p=a[i]+d[i]*t; d2+=(p-clamp(p,bounds.min[i],bounds.max[i]))**2;}
    nearest=Math.min(nearest,d2);
  }
  return Math.sqrt(nearest);
}

/** Minimum axis distance for the part of a finger centerline between the end planes of a finite cylinder. */
function centerlineEntersBar(a: V3,b: V3,h: GripBar): boolean {
  const dir=unit(sub(h.b,h.a)), span=len(sub(h.b,h.a));
  const o=sub(a,h.a), delta=sub(b,a), z0=dot(o,dir), dz=dot(delta,dir);
  let low=0,high=1;
  if (Math.abs(dz)<EPS) {
    if (z0<=EPS || z0>=span-EPS) return false;
  } else {
    const t0=(EPS-z0)/dz,t1=(span-EPS-z0)/dz;
    low=Math.max(0,Math.min(t0,t1));high=Math.min(1,Math.max(t0,t1));
    if (high<low) return false;
  }
  const r0=sub(o,mul(dir,z0)), rd=sub(delta,mul(dir,dz));
  const vv=squared(rd), t=vv > EPS**2 ? clamp(-dot(r0,rd)/vv,low,high) : low;
  return squared(add(r0,mul(rd,t))) < (h.radius-EPS)**2;
}

function actualConnection(h: GripBar, box: GripBox): boolean {
  const p=h.support.point, dir=unit(sub(h.b,h.a)), span=len(sub(h.b,h.a));
  const relative=sub(p,h.a), axial=dot(relative,dir);
  return p.every((v,i)=>v>box.min[i]+EPS && v<box.max[i]-EPS) &&
    axial>EPS && axial<span-EPS && len(sub(relative,mul(dir,axial)))<h.radius-EPS;
}

function connectedToBody(boxes: readonly GripBox[], body: string): Set<string> {
  const seen=new Set<string>([body]);
  const part=(id:string)=>boxes.find(b=>b.id===id);
  for(const id of seen) {
    const a=part(id);
    if(!a)continue;
    for(const b of boxes) if(!seen.has(b.id) &&
      b.min.every((x,i)=>Math.min(a.max[i],b.max[i])-Math.max(a.min[i],x)>EPS)) seen.add(b.id);
  }
  return seen;
}

export type GripSolidReport = {ok: boolean; held: boolean; contacts: readonly Contact[]; errors: readonly string[]};

/** Preflight for authored closed box parts and finite round handle bars. Conservative finger skin capsules
 * on boxes (may reject a very close corner); only centerline penetration on bars, so wrapping/tangent skin is not
 * mistaken for body collision. Confirms palm-face tangent, real span and across-palm axis per side. Does not
 * claim simulation of friction, grip pressure, the exact finger mesh, or unregistered prop geometry. */
export function inspectGripSolid(state: TwoHandState, solid: GripSolid): GripSolidReport {
  const errors: string[] = [], contacts: Contact[] = [];
  const held=state.contact.L && state.contact.R;
  if (state.contact.L !== state.contact.R) errors.push('Held prop requires two simultaneous hands');
  const ids = new Set<string>();
  for (const box of solid.boxes) {
    if (!box.id || ids.has(box.id) || !finite3(box.min) || !finite3(box.max) || box.min.some((n,i)=>n>=box.max[i]))
      errors.push('Closed prop solids require unique IDs and finite positive box dimensions');
    ids.add(box.id);
  }
  for (const side of SIDES) {
    const h=solid.handles?.[side];
    if (!h?.id || ids.has(h.id) || !finite3(h.a) || !finite3(h.b) || len(sub(h.a,h.b))<2 ||
        !Number.isFinite(h.radius) || h.radius<=EPS) errors.push(`${side} requires a distinct, finite physical handle bar`);
    if (h?.id) ids.add(h.id);
  }
  if (errors.length) return {ok:false,held,contacts,errors};
  if (!solid.boxes.some(b=>b.id===solid.body)) errors.push('Closed prop requires an identified main body box');
  const connected=connectedToBody(solid.boxes,solid.body);
  for (const side of SIDES) {
    const h=solid.handles[side], support=h.support;
    const box=solid.boxes.find(b=>b.id===support?.box);
    if (!support || !box || !finite3(support.point) || !connected.has(box.id) || !actualConnection(h,box))
      errors.push(`${side} handle ${h.id} has no physical connection to the closed body`);
  }
  for (const side of SIDES) {
    const hand=state.skeleton.hand[side], h=solid.handles[side], p=gripLocal(state.prop,palmContact(hand));
    const axis=unit(sub(h.b,h.a)), span=len(sub(h.b,h.a)), along=dot(sub(p,h.a),axis);
    const radial=sub(p,add(h.a,mul(axis,along)));
    const gap=len(radial)-h.radius, endMargin=Math.min(along,span-along);
    const normalAlignment=dot(dirLocal(state.prop,hand.n),mul(unit(radial),-1));
    if (state.contact[side]) {
      contacts.push({side,handle:h.id,gap,endMargin,normalAlignment});
      if (Math.abs(gap)>.085 || endMargin<.6 || normalAlignment<.92 || Math.abs(dot(dirLocal(state.prop,hand.side),axis))<.92)
        errors.push(`${side} palm does not meet the supported surface of ${h.id}`);
    }

    // Finger geometry matches character.ts drawHand: three tapered strokes and their short rounded extensions.
    const addCapsule = (a:V3,b:V3,r:number,end:number,finger:string) => {
      const u=unit(sub(b,a));
      const from=gripLocal(state.prop,sub(a,mul(u,r*.35)));
      const to=gripLocal(state.prop,add(b,mul(u,end*.45)));
      for (const box of solid.boxes)
        if (distanceToGripBox(from,to,box)<r-EPS) errors.push(`${side} ${finger} intersects closed solid ${box.id}`);
      for (const which of SIDES) if (centerlineEntersBar(from,to,solid.handles[which]))
        errors.push(`${side} ${finger} centerline enters handle ${solid.handles[which].id}`);
    };
    hand.chain.forEach((finger,i) => {
      for (let j=0;j<3;j++)
        addCapsule(finger[j],finger[j+1],hand.radii[i]*(1-j*.1), hand.radii[i]*(.92-j*.1), `finger ${i+1} segment ${j+1}`);
    });
    const thumbPad = gripLocal(state.prop, sub(hand.knuckle[0],mul(hand.fwd,.6)));
    for (const box of solid.boxes)
      if (distanceToGripBox(thumbPad,thumbPad,box)<1.45-EPS) errors.push(`${side} thumb pad intersects closed solid ${box.id}`);
    // Catch a palm swallowed by a closed case even where all curls happen outside it.
    for (const box of solid.boxes) {
      const center=gripLocal(state.prop,lerp3(hand.wrist,add(hand.wrist,mul(hand.fwd,6.6)),.5));
      if (center.every((n,i)=>n>box.min[i]+EPS && n<box.max[i]-EPS)) errors.push(`${side} palm is inside closed solid ${box.id}`);
    }
  }
  return {ok:errors.length===0,held,contacts,errors};
}

export function assertGripSolid(state: TwoHandState, solid: GripSolid): GripSolidReport {
  const r=inspectGripSolid(state,solid);
  if (!r.ok) throw new Error('Faceless grip geometry: '+r.errors.join('; '));
  return r;
}
