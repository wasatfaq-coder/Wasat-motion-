import {prepareGroundContact, sampleGroundContact, type GroundContactPlan} from './anatomy-ground-contact';
import {twoHandAction, type Grip, type PropFrame, type TwoHandState} from './anatomy-faceless-actions';
import {assertGripSolid, type GripSolid} from './anatomy-grip-solid';
import {add, ankleFor, bodyFrame, DIM, HAND_POSES, lerp3, lerpFingers, len, mul, solePoints, stand, sub, type Pose, type Side, type V3} from './rig';

export const PICK_CARRY_APPROACH = Object.freeze({
  reach:.55, grip:1.2, lift:1.48, carry:2.4, place:4.5, setDown:5.3, release:5.55, open:6.3, end:7,
});
const L_SWING = [2.45,3.24] as const;
const R_SWING = [3.45,4.25] as const;
type Phase = 'idle'|'reach'|'grip'|'lift'|'carry'|'place'|'set-down'|'release'|'open';
type SoleMode = 'sole'|'ball'|'air'|'heel';
const SIDES = ['L','R'] as const;
const ease = (x:number) => {const t = Math.max(0, Math.min(1,x)); return t*t*(3-2*t);};
const mix = (a:number,b:number,q:number) => a+(b-a)*q;
const ramp = (t:number,a:number,b:number) => ease((t-a)/(b-a));
const distance = (a:V3,b:V3) => len(sub(a,b));

export type PickCarryPlaceSpec = {
  origin:V3; // authored actor start, z = level floor
  yaw?:number;
  stride?:number; // total two-step progress, kit units
  restingGripHeight?:number; // z above floor at pickup
  placedGripHeight?:number; // z above floor at placement
  liftHeight?:number; // clearance above both rests
  seconds?:number; // uniformly retime this choreography
  solid:GripSolid;
  grips:Record<Side,Grip>; // contact locations on that same rendered solid
};
export type PickCarryPlaceSample = {
  phase:Phase;
  action:TwoHandState;
  feet:Record<Side,{mode:SoleMode; sole:ReturnType<typeof solePoints>; weight:number}>;
};

function label(t:number):Phase {
  const B=PICK_CARRY_APPROACH;
  if (t<B.reach) return 'idle';
  if (t<B.grip) return 'reach';
  if (t<B.lift) return 'grip';
  if (t<B.carry) return 'lift';
  if (t<B.place) return 'carry';
  if (t<B.setDown) return 'place';
  if (t<=B.release) return 'set-down';
  if (t<B.open) return 'release';
  return 'open';
}

/**
 * Authored level-floor work, not a gait estimator, physics simulation, or obstacle planner.
 * A single local prop transform drives both rigid hand targets. Author supports under its
 * bottom at pickup and set-down; independently inspect the actual drawn grip and depth.
 */
export function createPickCarryPlace({
  origin, yaw=0, stride=16, restingGripHeight=48.5, placedGripHeight=48.5, liftHeight=5,
  seconds=PICK_CARRY_APPROACH.end, solid, grips,
}:PickCarryPlaceSpec) {
  if (!Array.isArray(origin)||origin.length!==3||![...origin,yaw,stride,restingGripHeight,placedGripHeight,liftHeight,seconds].every(Number.isFinite)||
      stride<12||stride>19||restingGripHeight<44||restingGripHeight>52||placedGripHeight<44||placedGripHeight>52||
      liftHeight<2||liftHeight>8||seconds<4||seconds>15)
    throw new Error('Pick/carry/place needs finite authored level-floor reach, moderate two-step stride and duration');
  const start:V3=[...origin], {f,l}=bodyFrame(yaw), floorZ=start[2], B=PICK_CARRY_APPROACH;
  const point=(x:number,y:number,z:number):V3=>add(add(add(start,mul(f,x)),mul(l,y)),[0,0,z]);
  const carrier = structuredClone(solid);
  const lowest = Math.min(...carrier.boxes.map(box=>box.min[2]),
    ...SIDES.map(side=>Math.min(carrier.handles[side].a[2],carrier.handles[side].b[2])-carrier.handles[side].radius));
  if (!Number.isFinite(lowest) || Math.min(restingGripHeight,placedGripHeight)+lowest<=0)
    throw new Error('Pick/carry/place prop must have both bottom rests strictly above the level floor');
  const route=Object.fromEntries(SIDES.map(side=>{
    const left=side==='L';
    const y=(left?1:-1)*DIM.hip;
    return [side,{swing:left?L_SWING:R_SWING, v0:point(left?1.6:-1.6,y,0),v1:point(stride+(left?-1.6:1.6),y,0)}];
  })) as Record<Side,{swing:readonly [number,number];v0:V3;v1:V3}>;
  const track=(side:Side):GroundContactPlan['stances'][Side]=>{
    const {swing,v0,v1}=route[side];
    return [{xy:[v0[0],v0[1]],yaw,t:[0,swing[0]]},{xy:[v1[0],v1[1]],yaw,t:[swing[1],B.end]}];
  };
  const stances={L:track('L'),R:track('R')};
  const footing=prepareGroundContact({floorZ,stances,maxShift:1.7,maxLean:.035,swingClearance:3.1,swingPitch:.035,transferSeconds:.18});
  if (!footing.ok) throw new Error('Invalid authored footing: '+footing.reason);
  const contactPlan=footing.plan;
  const raised=Math.max(restingGripHeight,placedGripHeight)+liftHeight;
  const frame=(x:number,z:number):PropFrame=>({position:point(x+17.1,0,z),yaw});

  function feetAt(t:number) {
    const x=stride*ramp(t,B.carry,B.place);
    const dip=1.5 + 2.0*(ramp(t,.08,.54)-ramp(t,B.lift,B.carry)) +
      2.1*(ramp(t,B.place,B.setDown)-ramp(t,B.release,B.open));
    const base=stand(point(x,0,0),yaw);
    const arming=ramp(t,.28,.59);
    const settle=1-ramp(t,6.65,B.end);
    const forward=ramp(t,.41,.70)*(1-ramp(t,B.open,6.65));
    const height= t < B.carry ? restingGripHeight : placedGripHeight;
    const handZ=height+(t<B.grip?6.6:8.8);
    const armed=t<B.grip?arming:settle;
    const readyHand=(side:Side)=>{
      const sign=side==='L'?1:-1;
      const neutral=t<B.grip?point(x+1.6,sign*13.8,DIM.rootZ+1.0):(side==='L'?base.handL:base.handR);
      // The wrist rises beside the body, then advances towards its own handle.
      // No backwards wind-up; raising the hand and opening the fingers are separate.
      const offset=t<B.grip?-1.5:-5;
      const across=t<B.grip?sign*15.75:sign*14;
      const up=lerp3(neutral,point(x+offset,across,height+2.6),armed);
      return lerp3(up,point(x+11.8,sign*8,handZ),forward);
    };
    const aim=t<B.grip?0:armed*.65+forward*.35;
    const stancePose:Pose={...base,root:add(base.root,[0,0,-dip]),lean:.025+.105*armed,
      handL:readyHand('L'),handR:readyHand('R'),
      aimL:{dir:f,k:aim},aimR:{dir:f,k:aim},
      fingersL:lerpFingers(base.fingersL,HAND_POSES.open,armed),
      fingersR:lerpFingers(base.fingersR,HAND_POSES.open,armed),
    };
    const ground=sampleGroundContact(contactPlan,stancePose,t);
    if (!ground.ok) throw new Error('Pick/carry/place footing: '+ground.reason);
    const mode:Record<Side,SoleMode>={L:'sole',R:'sole'};
    for (const side of SIDES) {
      const {swing:[a,b],v0,v1}=route[side];
      if (t<=a||t>=b) continue;
      const p=(t-a)/(b-a), airborne=ground.feet[side];
      const off=-.24, heel=.18;
      let pitch=airborne.pitch, ankle=airborne.ankle, toe=0;
      if (p<=.17) {
        mode[side]='ball';
        pitch=off*ease(p/.17);
        ankle=ankleFor(v0,yaw,pitch);
        toe=-pitch; // flatten the toe segment while the ball stays fixed
      } else if (p<.35) {
        mode[side]='air';
        const k=ease((p-.17)/.18);
        ankle=lerp3(ankleFor(v0,yaw,off),airborne.ankle,k);
        pitch=mix(off,airborne.pitch,k);
        toe=-off*(1-k);
      } else if (p<=.65) {
        mode[side]='air';
      } else if (p<.83) {
        mode[side]='air';
        const k=ease((p-.65)/.18);
        ankle=lerp3(airborne.ankle,ankleFor(v1,yaw,heel),k);
        pitch=mix(airborne.pitch,heel,k);
      } else {
        mode[side]='heel';
        pitch=heel*(1-ease((p-.83)/.17));
        ankle=ankleFor(v1,yaw,pitch);
      }
      if (mode[side]==='air') {
        const points=solePoints(ankle,yaw,pitch,toe);
        const low=Math.min(points.heel[2],points.ball[2],points.tip[2]);
        if (low<floorZ) ankle=add(ankle,[0,0,floorZ-low]);
      }
      if (side==='L') Object.assign(ground.pose,{footL:ankle,pitchL:pitch,toeL:toe});
      else Object.assign(ground.pose,{footR:ankle,pitchR:pitch,toeR:toe});
    }
    return {pose:ground.pose,mode,weights:ground.supportWeights};
  }

  const choreography=twoHandAction({
    initial:frame(0,restingGripHeight),grips,reachAt:B.reach,contactAt:B.grip,reactAt:B.lift,
    keys:[
      {time:B.carry,to:frame(0,raised),beat:'lift'},
      {time:B.place,to:frame(stride,raised),beat:'carry'},
      // The existing rigid-grip solver's straight non-turning transfer is our downward placement.
      {time:B.setDown,to:frame(stride,placedGripHeight),beat:'insert'},
    ],
    release:{at:B.release,end:B.open},
  },t=>feetAt(t).pose);

  function sample(time:number):PickCarryPlaceSample {
    if (!Number.isFinite(time)||time<0||time>seconds) throw new Error('Pick/carry/place time outside authored duration');
    const t=time/seconds*B.end;
    const grounded=feetAt(t);
    const action=choreography.sample(t);
    assertGripSolid(action,carrier);
    const sk=action.skeleton;
    const feet=Object.fromEntries(SIDES.map(side=>{
      const want=side==='L'?sk.pose.footL:sk.pose.footR;
      if (!sk.reached[`leg${side}`] || distance(want,sk.ankle[side])>1e-4)
        throw new Error(`Pick/carry/place ${side}: rolled foot outside rig reach at ${t.toFixed(3)}s`);
      const points=solePoints(sk.ankle[side],sk.foot[side].yaw,sk.foot[side].pitch,sk.foot[side].toe);
      if (Object.values(points).some(point=>point[2]<floorZ-1e-5))
        throw new Error(`Pick/carry/place ${side}: sole penetrates floor`);
      return [side,{mode:grounded.mode[side],sole:points,weight:grounded.weights[side]}];
    })) as PickCarryPlaceSample['feet'];
    return {phase:label(t),action,feet};
  }
  function preflight(fps=60) {
    if (!Number.isFinite(fps)||fps<=0||fps>240) throw new Error('Pick/carry/place requires a valid fps');
    for(let i=0;i<Math.ceil(fps*seconds);i++) sample(i/fps);
    for(const cue of [...Object.values(B),...L_SWING,...R_SWING]) sample(cue===B.end?seconds:cue/B.end*seconds);
  }
  return {sample,preflight,seconds,floorZ,
    restTop:floorZ+restingGripHeight+lowest, destinationTop:floorZ+placedGripHeight+lowest,
    routeLength:stride, marks:Object.fromEntries(Object.entries(B).map(([k,v])=>[k,v/B.end*seconds])) as Record<keyof typeof B,number>};
}
