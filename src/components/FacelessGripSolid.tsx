import * as K from '../vendor/anatomy/iso-kit';
import {disc,frameAlong} from '../vendor/anatomy/lathe.mjs';
import {COLORS as C} from '../theme/tokens';
import {propPoint,PropFrame} from '../lib/anatomy-faceless-actions';
import type {GripBox,GripSolid} from '../lib/anatomy-grip-solid';
import {add,mul,sub,V3} from '../lib/rig';
type P=[number,number];

/** Draw the SAME closed boxes and finite handles that the validator inspected.
 * Small surface engravings may be drawn separately; do not hide contact behind a proxy. */
export function FacelessGripSolid({frame,projection,solid}:{frame:PropFrame;projection:K.Projection;solid:GripSolid}){
 const depth=(p:V3)=>K.depthOf(propPoint(frame,p),projection);
 const iso=(p:V3)=>K.iso(propPoint(frame,p),projection) as P;
 const drawBox=(b:GripBox)=>{
   const [x,y,z]=b.min,[X,Y,Z]=b.max;
   const corners=[[x,y,Z],[x,Y,Z],[X,Y,Z],[X,y,Z],[x,y,z],[x,Y,z],[X,Y,z],[X,y,z]] as V3[];
   const q=corners.map(iso),poly=(i:number[])=>K.pathOf(i.map(j=>q[j]),true);
   const nearX=depth([X,(y+Y)/2,Z])>depth([x,(y+Y)/2,Z]),nearY=depth([(x+X)/2,Y,Z])>depth([(x+X)/2,y,Z]);
   const shell=b.id===solid.body||b.id==='rim';
   return <g data-grip-box={b.id} stroke={C.ink} strokeWidth={shell?3.1:2.1} strokeLinejoin="round">
     <path d={poly(nearY?[1,2,6,5]:[0,3,7,4])} fill={shell?C.inkSoft:C.fillDark}/>
     <path d={poly(nearX?[2,3,7,6]:[0,1,5,4])} fill={shell?C.plateDark:C.inkSoft}/>
     <path d={poly([0,1,2,3])} fill={shell?C.fillLight:C.fillDark}/>
   </g>;
 };
 const pieces=solid.boxes.map(b=>({id:b.id,r:depth(mul(add(b.min,b.max),.5)),element:drawBox(b)}));
 for(const h of Object.values(solid.handles)){
   const a=propPoint(frame,h.a),v=sub(propPoint(frame,h.b),a);
   const d=Math.hypot(...v),F=frameAlong(a,v);
   const svg=K.solidSvg(disc(0,d,h.radius,F,projection),{tone:'hi',crease:'none'});
   pieces.push({id:h.id,r:depth(mul(add(h.a,h.b),.5)),element:<g data-grip-handle={h.id} dangerouslySetInnerHTML={{__html:svg}}/>});
 }
 return <>{pieces.sort((a,b)=>a.r-b.r).map(q=><g key={q.id}>{q.element}</g>)}</>;
}
