import type {ReactNode} from 'react';
import {COLORS as C} from '../theme/tokens';

type P=readonly [number,number];
export type Witness={id:string;point:P;box:{x:number;y:number;width:number;height:number};leader?:P};

// One source point and one enlarged drawing of its state. A witness is optional:
// the board, chart or cutaway itself still carries the story without the callout.
export function PhoneWitness({spec,opacity=1,marked=false,children}:{
  spec:Witness;opacity?:number;marked?:boolean;children:(center:P)=>ReactNode;
}){
 const {id,point:[px,py],box:{x,y,width,height},leader}=spec;
 const pane=[x+width/2,y+height/2] as const, to=leader??[pane[0],y];
 const ink=marked?C.accent:C.inkSoft;
 return <g opacity={opacity} data-witness={id}>
   <path d={`M${px} ${py}L${to[0]} ${to[1]}`} fill="none" stroke={C.bg} strokeWidth="8"/>
   <path d={`M${px} ${py}L${to[0]} ${to[1]}`} fill="none" stroke={ink} strokeWidth="3.1" strokeDasharray="7 7"/>
   <circle cx={px} cy={py} r="10" fill={C.bg} stroke={ink} strokeWidth="3.4"/>
   <rect x={x} y={y} width={width} height={height} rx="13" fill={C.fillLight} stroke={ink} strokeWidth="3.4"/>
   {children(pane)}
 </g>;
}
