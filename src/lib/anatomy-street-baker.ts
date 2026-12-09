import {twoHandAction,type Grip,type PropFrame} from './anatomy-faceless-actions';
import type {GripBar,GripSolid} from './anatomy-grip-solid';
import {stand,type Pose,type Side,type V3} from './rig';

export const STREET_WINDOW={left:67,right:127,base:38,top:100,front:-5} as const;
export const STREET_COUNTER_TOP=39;
export const STREET_COUNTER={min:[66,-22,STREET_COUNTER_TOP-2],max:[128,11,STREET_COUNTER_TOP]} satisfies {min:V3;max:V3};
const SLIDE_START=10.08,SLIDE_END=11.60;
const arm=(side:Side,y:number):GripBar=>({id:'tray-bar-'+side,a:[0,y-1.6,-1.15],b:[0,y+1.6,-1.15],
 radius:1.15,support:{box:'tray-bracket-'+side,point:[-.72,y,-2.015]}});
export const STREET_TRAY:GripSolid={
 body:'bread-tray',
 handles:{L:arm('L',10),R:arm('R',-10)},
 boxes:[
  {id:'bread-tray',min:[7.3,-17,-5.35],max:[18.5,17,-3.77]},
  {id:'tray-front-rim',min:[17.85,-16.8,-3.98],max:[18.68,16.8,-3.16]},
  ...(['L','R'] as const).flatMap(side=>{
   const y=side==='L'?10:-10;
   return [
    {id:'tray-bracket-'+side,min:[-1.35,y-.8,-5.30] as V3,max:[-.65,y+.8,-1.99] as V3},
    {id:'tray-runner-'+side,min:[-1.35,y-.8,-5.30] as V3,max:[8.1,y+.8,-4.95] as V3},
   ];
  })
 ]
};
const heading=Math.PI/2;
const grip=(y:number):Grip=>({point:[0,y,0],forward:[1,0,0],palmNormal:[0,0,-1]});
const prop=(y:number):PropFrame=>({position:[92,y,44.4],yaw:heading});
const ease=(q:number)=>{const a=Math.max(0,Math.min(1,q));return a*a*(3-2*a);};
export const BAKER_FLOOR:V3=[92,-31.6,0];
function actor(t:number):Pose{
 const phase=ease((t-SLIDE_START)/(SLIDE_END-SLIDE_START));
 const base=stand(BAKER_FLOOR,heading);
 return {...base,root:[92,base.root[1]+6.2*phase,base.root[2]-2.45],lean:.08+.13*phase,
  footL:[base.footL[0],base.footL[1]+6.3,base.footL[2]],
  footR:[base.footR[0],base.footR[1]-3.45,base.footR[2]],
  handL:[82,-26,53],handR:[102,-26,53],
  headPitch:-.09-.10*phase};
}

const slide=twoHandAction({reachAt:8.83,contactAt:9.78,reactAt:SLIDE_START,initial:prop(-20),grips:{L:grip(10),R:grip(-10)},
 keys:[{time:SLIDE_END,to:prop(-4.5),beat:'insert'}]},actor);

export function streetBakerAt(frame:number){
 return slide.sample(frame/60);
}
