import type {ReactNode} from 'react';
import {COLORS as C} from '../theme/tokens';

export type DemoPoint=readonly [number,number];
type Project<P>={f:(p:P)=>DemoPoint;tr:string};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export function progressAt(seconds:number,start:number,end:number){
  if(!(end>start)) throw new Error('Demonstration needs an ordered interval');
  const x=clamp((seconds-start)/(end-start));return x*x*(3-2*x);
}

// Pairs differ by construction at exactly one property. Both feed the same renderer.
export function compareOne<S extends object,K extends keyof S>(subject:S,key:K,after:S[K]){
  if(Object.is(subject[key],after)) throw new Error('The comparison does not change anything');
  return {key,before:{...subject},after:{...subject,[key]:after}};
}

export type Comparison<D>={before:D;current:D;move:number;settled:boolean};
export function OneVariable<D>({pair,t,start,end,blend,children}:{
  pair:{before:D;after:D};t:number;start:number;end:number;
  blend:(a:D,b:D,p:number)=>D;children:(s:Comparison<D>)=>ReactNode;
}){
  const move=progressAt(t,start,end);
  return <>{children({before:pair.before,current:move===0?pair.before:move===1?pair.after:blend(pair.before,pair.after,move),move,settled:move===1})}</>;
}

// The same model-space point is projected at both scales. Action overlays are children
// of the enlarged SVG clip, not independently positioned pictures.
export function LiveSection<P>({id,registration,wide,detail,crop,bend,open,accent=0,children}:{
  id:string;registration:P;wide:Project<P>;detail:Project<P>;
  crop:{x:number;y:number;width:number;height:number};bend?:DemoPoint;open:number;accent?:number;
  children:(s:{point:DemoPoint;transform:string;open:number})=>ReactNode;
}){
  const [a,b]=wide.f(registration),[x,y]=detail.f(registration),clip=`${id}-live-section`;
  return <g opacity={clamp(open)}>
    <defs><clipPath id={clip} clipPathUnits="userSpaceOnUse"><rect {...crop} rx="22"/></clipPath></defs>
    <path d={`M${a} ${b}${bend?`L${bend[0]} ${bend[1]}`:''}L${x} ${y}`} fill="none" stroke={C.inkSoft} strokeWidth="3" strokeDasharray="8 8" opacity=".8"/>
    <circle cx={a} cy={b} r="25" fill="none" stroke={C.inkSoft} strokeWidth="3"/>
    <g clipPath={`url(#${clip})`}>{children({point:[x,y],transform:detail.tr,open:clamp(open)})}</g>
    {accent>0&&<circle cx={x} cy={y} r={13+7*accent} fill="none" stroke={C.accent} strokeWidth="4" opacity={accent}/>}
  </g>;
}

// One calculation, one state; the mechanism and result receive the identical value.
export function SameEvent<S>({t,state,mechanism,result,link}:{
  t:number;state:(seconds:number)=>S;mechanism:(s:S)=>ReactNode;result:(s:S)=>ReactNode;link?:(s:S)=>ReactNode;
}){
  const shared=state(t);
  return <>{link?.(shared)}{mechanism(shared)}{result(shared)}</>;
}
