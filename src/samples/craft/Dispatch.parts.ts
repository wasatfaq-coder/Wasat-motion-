import {anatomyProjection} from '../../lib/anatomy';
import {Assembly, G, K, Point3} from '../../lib/assembly';
import {linearMechanism} from '../../lib/mechanism-craft';
import plan from './dispatch.craft.json';
import keys from './Dispatch.parts.keys.json';

export const PROJECT = anatomyProjection(11);
const motion = linearMechanism(plan);
export const dispatchPoint = motion.position;
const lane = {a: 16, b: 45} as const;

export const DISPATCH_SECONDS = 12;
export const dispatchProgress = (seconds: number) => Math.min(1, Math.max(0, (seconds - 2.32) / (7.36 - 2.32)));

export function dispatchState(progress: number): Record<string, number> {
  const eased = (t: number) => {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
  };
  return {'lane-a': eased(progress / 0.9), 'lane-b': eased((progress - 0.1) / 0.9)};
}

function build(state?: Record<string, number>) {
  const object = new Assembly('dispatch', PROJECT, {role: 'mechanism', order: state ? [] : plan.motion.map((m) => m.id)});
  const slab = (id: string, home: Point3, w: number, d: number, h: number, c: K.SolidStyle = {}, r = 1.6) => {
    const [x, y, z] = motion.position(id, home, state);
    object.slab(id, {x,y,w,d,r}, z, h, {...c, ...motion.options(id, !!state), steps: 4, bevel: Math.min(0.55,h / 4)});
  };
  const bolt = (id: string, home: Point3, r = 1.7) => {
    const [x,y,z] = motion.position(id,home,state);
    const opts = motion.options(id, !!state);
    object.turned(id, [[0,r],[0.65,r],[0.88,r * .78],[0.88,0]], G.frameAlong([x,y,z],[0,0,1]), {
      ...opts, tone: 'mid', className: 'cl-dark',
      over: K.lineSvg(K.lineOnTop([x-r*.48,y],[x+r*.48,y],z+.89,PROJECT),{tone:'lo'}),
    });
  };
  slab('base',[0,0,0],124,68,5,{className:'cl-dark'},4);
  slab('nameplate',[43,2,5],33,4,.85,{className:'cl-mid'});
  for (const [id,y] of Object.entries(lane)) {
    slab(`bed-${id}`,[5,y-7,5],114,24,2.4,{},2.8);
    bolt(`pin-i-${id}`,[9,y-4.8,7.4],1.6);
    bolt(`pin-j-${id}`,[115,y-4.8,7.4],1.6);
    slab(`rail-${id}`,[13,y,7.4],96,7.8,2.8,{className:'cl-mid'},.75);
    slab(`guide-${id}`,[14,y+11,7.4],94,2.1,2.1,{className:'cl-dark'},.7);
    slab(`home-${id}`,[7,y-.9,7.4],6,10.2,4.7,{className:'cl-mid'});
    bolt(`home-pin-${id}`,[10,y+4,12.1]);
    slab(`dock-${id}`,[109.6,y-1.6,7.4],8,12,8.0,{className:'cl-mid'});
    bolt(`dock-pin-${id}`,[113.5,y+7.6,15.4],1.2);
    object.cyl(`socket-${id}`,113.5,y+2.7,2.35,15.4,1.35,{...motion.options(`socket-${id}`,!!state),className:'cl-dark'});
    object.turned(`lens-${id}`,[[0,1.8],[.9,1.65],[1.35,.8],[1.4,0]],G.frameAlong([113.5,y+2.7,16.75],[0,0,1]),{...motion.options(`lens-${id}`,!!state),tone:'mid',className:'cl-mid'});
    slab(`shoe-${id}`,[14.3,y-1.3,10.2],19.9,10.3,3.8,{className:'cl-dark'});
    slab(`tile-${id}`,[17.4,y-.2,14],11.5,8,2.8,{lit:true});
    slab(`clamp-${id}`,[29.4,y,14],3.7,6.6,1.6,{className:'cl-mid'},.9);
    bolt(`shoe-pin-${id}`,[16.0,y+3.4,14],1.0);
  }
  return object;
}

export const DISPATCH = build();
motion.assertBuilt(DISPATCH);
DISPATCH.applyKeys((keys as {DISPATCH?: Record<string, number>}).DISPATCH);
export const stateSweep = {dispatch: (p: number) => build(dispatchState(p))};
