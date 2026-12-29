import {buildCutawayAssembly,cutawayConfig,cutawayState} from './anatomy-cutaway';
import {calloutAnchor,svgSpatialView,type CameraEnvelopes,type SolidBounds} from './anatomy-spatial-director';
import type {Point3} from './assembly';

export const revealFrames=cutawayConfig.frames;
export const focusParts=['cutaway.gear.in','cutaway.gear.out','cutaway.hub.in','cutaway.hub.out','cutaway.index.pin','cutaway.index.cap'] as const;
const dims=cutawayConfig.dims;
const ring=(at:readonly [number,number],r:number,z0:number,z1:number):SolidBounds=>({min:[at[0]-r,at[1]-r,z0],max:[at[0]+r,at[1]+r,z1]});
// Authored rotational envelopes eliminate camera jitter from tooth/cap phase.
// Every current pose must fit; the director rejects a bad enclosure.
export const revealEnvelopes:CameraEnvelopes={
  'cutaway.gear.in':ring(dims.driveCenter,cutawayConfig.driveGear.tip+0.002,dims.gearZ,dims.gearZ+dims.gearH),
  'cutaway.gear.out':ring(dims.drivenCenter,cutawayConfig.drivenGear.tip+0.002,dims.gearZ,dims.gearZ+dims.gearH),
  'cutaway.index.pin':ring(dims.drivenCenter,dims.indexRadius+dims.indexPinR,dims.gearZ+dims.gearH,dims.gearZ+dims.gearH+dims.indexPinH),
  'cutaway.index.cap':ring(dims.drivenCenter,dims.indexRadius+dims.indexCapR,dims.gearZ+dims.gearH+dims.indexPinH-dims.indexCapR,dims.gearZ+dims.gearH+dims.indexPinH+dims.indexCapR)
};
export const easeBetween=(f:number,a:number,b:number)=>{
  const t=Math.max(0,Math.min(1,(f-a)/(b-a)));
  return t*t*t*(10+t*(-15+6*t));
};
/** Retains the same mechanical phase, named seats, and working gear throughout
 * reveal, detail, angle cut and reassembly. Camera never drives physics. */
export function revealScore(frame:number){
  const state=cutawayState(frame);
  // Reserve the extreme close-up for the exposed mechanism, then restore context.
  const detail=easeBetween(frame,285,375)-easeBetween(frame,620,672);
  const [x,y]=state.indexPinTip;
  const anchor:Point3=[x,y,dims.gearZ+dims.gearH+dims.indexPinH+dims.indexCapR]; // actual top of round index cap
  return {state,detail,anchor,owner:'cutaway.index.cap',phase:state.chapter};
}
export function revealGeometry(frame:number){
  const score=revealScore(frame);
  const built=buildCutawayAssembly(score.state);
  return {...score,...built};
}
export function revealSvg(frame:number){
  const built=revealGeometry(frame);
  const shot=svgSpatialView(built.assembly,focusParts,built.detail,revealEnvelopes);
  const pin=frame>=375&&frame<=490&&built.state.cutOpen>0.95&&built.state.lidOpen>0.95?
    calloutAnchor(shot.solids,built.owner,built.anchor,shot.towardCamera,shot.toScreen):null;
  return {...built,...shot,pin};
}
