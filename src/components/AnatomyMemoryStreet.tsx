import {SvgLabel} from './SvgCopy';
import {useId} from 'react';
import * as K from '../vendor/anatomy/iso-kit';
import {Kit} from '../lib/anatomy';
import {AnatomyFacelessActor} from './AnatomyFacelessActor';
import {FacelessGripSolid} from './FacelessGripSolid';
import {drawCharacter} from '../lib/character';
import {COLORS as C} from '../theme/tokens';
import {STREET_DIMENSIONS as sizes,STREET_PROJECTION as P,STREET_FRONT_Y,BAKERY_SIGN as sign,memoryWalkAt} from '../lib/anatomy-memory-walk';
import {STREET_COUNTER,STREET_COUNTER_TOP,STREET_TRAY,STREET_WINDOW as win,streetBakerAt} from '../lib/anatomy-street-baker';
import type {PropFrame} from '../lib/anatomy-faceless-actions';
import {solve,type V3} from '../lib/rig';

type Frame=ReturnType<typeof memoryWalkAt>;
const proj=(x:number,y:number,z:number)=>K.iso([x,y,z],P);
const path=(ps:V3[],closed=true)=>K.pathOf(ps.map(p=>K.iso(p,P)),closed);
const slab=(x:number,y:number,w:number,d:number,z:number,h:number,r=0)=>
 K.slabOf({x,y,w,d,r},z,h,P,5);
function W({x,y,w,d,z=0,h,r=0,light=false}:{x:number;y:number;w:number;d:number;z?:number;h:number;r?:number;light?:boolean}){
 return <Kit svg={K.solidSvg(slab(x,y,w,d,z,h,r),{tone:light?'mid':'hi',crease:'faint',className:light?'cl-mid':undefined})}/>;
}
const isoX=(x:number,y:number,z:number)=>{
 const o=proj(x,y,z),a=proj(x+1,y,z),b=proj(x,y,z-1);
 return `matrix(${a[0]-o[0]} ${a[1]-o[1]} ${b[0]-o[0]} ${b[1]-o[1]} ${o[0]} ${o[1]})`;
};
function Stonework({x,z,w,h,y}:{x:number;z:number;w:number;h:number;y:number}){
 return <g transform={isoX(x,y,z)} fill="none" stroke={C.inkSoft} strokeWidth=".4" opacity=".5">
  {Array.from({length:Math.floor(h/7)},(_,i)=><g key={i} transform={'translate(0 '+(4+i*7)+')'}>
   <path d={'M0 0H'+w}/>
   {Array.from({length:Math.floor(w/10)},(_,j)=>{
     const X=4+j*10+(i%2)*4;
     return X<w?<path key={j} d={'M'+X+' 0v5.9'}/>:null;
   })}
  </g>)}
 </g>;
}
function Door({x,y}:{x:number;y:number}){
 const w=sizes.doorWidth,h=sizes.doorHeight;
 return <g>
  <W x={x-1} y={y-1} w={w+2} d={6} h={1.5} r={.45}/>
  <g transform={isoX(x,y+.03,h)} stroke={C.inkSoft} strokeWidth=".8" strokeLinejoin="round">
   <rect x="0" y="0" width={w} height={h-1.5} fill={C.plateDark}/>
   <rect x="2" y="2" width={w-4} height={h-5.4} fill={C.fillMid}/>
   <rect x="6" y="8" width={w-12} height="38" rx="1.6" fill={C.wallRight}/>
   <path d={'M'+w/2+' 8v38M6 27h'+(w-12)} fill="none" strokeWidth=".62"/>
   <rect x="6" y="57" width={w-12} height={h-65} rx="1" fill={C.fillDark}/>
   <path d={'M'+(w-12)+' 51h7'} fill="none" stroke={C.ink} strokeWidth="1.65" strokeLinecap="round"/>
  </g>
 </g>;
}
function Neighbour({x,w,h}:{x:number;w:number;h:number}){
 const facade=STREET_FRONT_Y,y=facade-48;
 return <g>
  <W x={x-.65} y={y-.65} w={w+1.3} d={49.3} h={3}/>
  <W x={x} y={y} w={w} d={48} z={3} h={h-3}/>
  <W x={x-1} y={y-1} w={w+2} d={50} z={h-5} h={3}/>
  <W x={x-1.4} y={y-1.4} w={w+2.8} d={50.8} z={h-1} h={1.6}/>
  <Stonework x={x} z={30} y={facade+.01} w={w} h={26}/>
  <W x={x} y={facade-.1} w={w} d={.55} z={h-20} h={1.25} light/>
  <Door x={x+11} y={facade}/>
  {[52,78].filter(u=>u+19<w).map(u=><g key={u} transform={isoX(x+u,facade+.035,h-27)} stroke={C.inkSoft} strokeWidth=".7" fill={C.fillLight}>
   <path d="M0 30V8Q9 -6 18 8v22Z" fill={C.plateDark}/>
   <path d="M1.6 28.5V9Q9 -2.9 16.4 9v19.5Z" fill={C.wallRight}/>
   <path d="M9 3v26M1.6 16h14.8" fill="none"/>
   <path d="M-1 31H19V34H-1Z" fill={C.fillDark}/>
  </g>)}
 </g>;
}
function Ground(){
 return <g>
  <W x={-64} y={-65} w={312} d={117} z={-2.8} h={2.8} r={3} light/>
  <W x={-62} y={36} w={308} d={15} z={.02} h={.15} r={1} light/>
  <path d={path([[-62,36,.2],[246,36,.2]],false)} fill="none" stroke={C.ink} strokeWidth="1.3"/>
  <path d={path([[-62,41,.2],[246,41,.2]],false)} fill="none" stroke={C.inkSoft} strokeWidth=".55"/>
  {Array.from({length:27},(_,i)=>{
   const x=-58+i*11.4;
   return <path key={i} d={path([[x,1,.15],[x,34,.15]],false)} fill="none" stroke={C.inkSoft} strokeWidth=".42" opacity=".55"/>;
  })}
  {[6,16,26,33].map(y=><path key={y} d={path([[-62,y,.15],[246,y,.15]],false)} fill="none" stroke={C.inkSoft} strokeWidth=".4" opacity=".52"/>)}
  {Array.from({length:5},(_,i)=><path key={i} d={path([[149+i*4.4,42,.3],[152+i*4.4,42,.3],[152+i*4.4,50,.3],[149+i*4.4,50,.3]])} fill={C.fillLight}/>)}
 </g>;
}
const BAKERY_H=sizes.bakeryHeight;
function BakeryBack(){
 return <g>
  <W x={61} y={-55} w={113} d={48} h={.8}/>
  <W x={61} y={-55} w={113} d={3.7} z={.8} h={BAKERY_H-4}/>
  <W x={61} y={-52} w={4} d={45} z={.8} h={BAKERY_H-4}/>
  <W x={67} y={-46} w={55} d={5} z={30} h={2.5} r={1}/>
  <W x={67} y={-46} w={55} d={5} z={52} h={1.2} r={1}/>
  {[72,82,92,104,116].map((x,i)=><W key={x} x={x} y={-45} w={4.2} d={3.1} z={53.2} h={3+i%3} r={1.1} light/>)}
 </g>;
}
function BakeryFront(){
 return <g>
  <W x={61} y={-7.4} w={113} d={3} h={win.base}/>
  <W x={61} y={-7.4} w={113} d={3} z={win.top} h={BAKERY_H-win.top-5}/>
  <W x={win.right+.5} y={-7.4} w={173.5-win.right} d={3} z={win.base} h={win.top-win.base}/>
  <W x={170} y={-52} w={4} d={47.6} z={.8} h={BAKERY_H-5.8}/>
  <W x={61} y={-7.4} w={7} d={3} z={win.base} h={win.top-win.base}/>
  <W x={61} y={-55.5} w={114} d={49.5} z={BAKERY_H-5} h={3} r={.7}/>
  <W x={60.5} y={-55.8} w={115.2} d={50} z={BAKERY_H-2} h={2} r={.5}/>
  <W x={STREET_COUNTER.min[0]} y={STREET_COUNTER.min[1]} w={STREET_COUNTER.max[0]-STREET_COUNTER.min[0]} d={STREET_COUNTER.max[1]-STREET_COUNTER.min[1]}
   z={STREET_COUNTER.min[2]} h={STREET_COUNTER.max[2]-STREET_COUNTER.min[2]} r={1.5} light/>
  <W x={69} y={-9.5} w={1} d={20} z={39} h={.8}/>
  <W x={116} y={-9.5} w={1} d={20} z={39} h={.8}/>
  <Stonework x={62} z={28} y={-4.37} w={111} h={24}/>
  <W x={61} y={-8} w={113} d={4.15} z={win.top+17} h={1.4} light/>
  <Door x={128} y={-4.3}/>
 </g>;
}
function BakerySign(){
 const z=win.top+4;
 return <g>
  <W x={sign.x} y={sign.y} w={sign.w} d={sign.depth} z={z} h={sign.h} r={.32} light/>
  <g transform={isoX(sign.x,sign.y+sign.depth+.02,z+sign.h)} fill={C.ink} fontFamily="Rubik, system-ui, sans-serif">
   <circle cx="2.2" cy="5" r=".45"/><circle cx={sign.w-2.2} cy="5" r=".45"/>
   <SvgLabel purpose="object-marking" x={sign.w/2} y="7.45" textAnchor="middle" fontSize="6.75" fontWeight="760" letterSpacing=".50">ПЕКАРНЯ</SvgLabel>
  </g>
 </g>;
}
function Hatch({opening}:{opening:number}){
 const height=.8+(win.top-win.base-1.6)*(1-opening);
 const z=win.top-height;
 const width=win.right-67.6-.4;
 return <g>
  <W x={67.1} y={-6.2} w={1.5} d={.7} z={win.base} h={win.top-win.base-.6} light/>
  <W x={win.right-.5} y={-6.2} w={1.5} d={.7} z={win.base} h={win.top-win.base-.6} light/>
  <W x={67.6} y={-6.1} w={width} d={.9} z={z} h={height} light/>
  <g transform={isoX(68.4,-5.18,win.top-.14)} stroke={C.inkSoft} strokeWidth=".39" fill="none">
   {Array.from({length:20},(_,i)=>i*3.15+.9<height-.45?<path key={i} d={'M0 '+(i*3.15+.9)+'h'+(width-1.6)}/>:null)}
   {height>2.9&&<path d={'M22 '+(height-1.1)+'h7.8'} strokeWidth="1.15" strokeLinecap="round"/>}
  </g>
 </g>;
}
function Loaf({x,y,z,turn=0}:{x:number;y:number;z:number;turn?:number}){
 const spin=(u:number,v:number):K.Plane=>[x+u*Math.cos(turn)-v*Math.sin(turn),y+u*Math.sin(turn)+v*Math.cos(turn)];
 const plane=K.roundedPlan({x:-5.7,y:-2.65,w:11.4,d:5.3,r:2.55},6).map(([u,v])=>spin(u,v));
 const marks=[-2.8,.1,2.9].map(h=>[spin(h-1,-.84),spin(h+.74,.83)]);
 return <g>
  <Kit svg={K.solidSvg(K.extrude(plane,z,2.45,P,{bevel:.58}),{tone:'hi',crease:'mid'})}/>
  {marks.map(([a,b],i)=><path key={i} d={path([[...a,z+2.49],[...b,z+2.49]],false)} stroke={C.inkSoft}
    strokeWidth=".75" fill="none" strokeLinecap="round"/>)}
 </g>;
}
function Bread({frame}:{frame:PropFrame}){
 const [,y]=frame.position,z=frame.position[2]+STREET_TRAY.boxes[0].max[2];
 return <g>
  <FacelessGripSolid frame={frame} projection={P} solid={STREET_TRAY}/>
  <Loaf x={99} y={y+10.5} z={z} turn={-.2}/><Loaf x={82.1} y={y+10.6} z={z} turn={-.13}/>
  <Loaf x={91} y={y+15.0} z={z} turn={.14}/>
 </g>;
}
function BreadSteam({draw,at,frame}:{draw:number;at:number;frame:PropFrame}){
 const [,y]=frame.position,z=frame.position[2]+STREET_TRAY.boxes[0].max[2];
 const visible=Math.max(0,Math.min(1,(draw-.38)*2.2));
 return <g>
  {[82,91,100].map((x,i)=>{
   const [X,Y]=proj(x,y+12,z+2.7), a=Math.sin(at*4.8+i*.9)*.76;
   return <path key={x} d={`M${X} ${Y-1}q${-4+a} -2.4 -.5 -5t.3 -5.3`} fill="none" stroke={C.accent} strokeWidth=".88"
    strokeLinecap="round" opacity={visible*(.53+.25*Math.sin(at*3+i))}/>;
  })}
 </g>;
}
function Bench(){
 const x=-11,y=-2,width=sizes.benchWidth,depth=sizes.benchDepth,z=sizes.benchSeat;
 return <g>
  {[x+9,x+width-10].map(X=><g key={X}>
   {[y+.5,y+depth-2.8].map(Y=><W key={Y} x={X} y={Y} w={1.8} d={1.9} h={z-1} r={.35}/>)}
   <W x={X-1} y={y+.5} w={3.5} d={depth-1.3} z={z-1.7} h={1.3} r={.25}/>
   <W x={X+.45} y={y-.8} w={1.3} d={1.4} z={z-1.2} h={sizes.benchBack-z+1.1} r={.28}/>
  </g>)}
  {Array.from({length:4},(_,i)=><W key={i} x={x} y={y+i*depth/4} w={width} d={depth/4-.42} z={z-.9} h={.9} r={.56}/>)}
  {[sizes.benchBack-9,sizes.benchBack-4].map(z0=><W key={z0} x={x+1} y={y+.1} w={width-2} d={.9} z={z0} h={4} r={.55}/>)}
 </g>;
}
export function AnatomyMemoryStreet({state:s}:{state:Frame}){
 const id=useId().replace(/[^a-zA-Z0-9_-]/g,'')+'window';
 const still=s.hatch<.025;
 const baker=still?null:streetBakerAt(s.livedFrame);
 const opening=[[win.left,win.front,win.base],[win.right,win.front,win.base],[win.right,win.front,win.top],[win.left,win.front,win.top]] as V3[];
 // Only the torso is masked by the rear worktop edge. The original arms and fingers are separately sorted
 // by the same character painter and remain continuous out to the real, above-counter grip points.
 const rear=STREET_COUNTER.min[1];
 const aboveWorktop=[[54,rear,STREET_COUNTER_TOP],[132,rear,STREET_COUNTER_TOP],[132,rear,125],[54,rear,125]] as V3[];
 const actor=baker&&drawCharacter(baker.skeleton,P,{appearance:'baker',hat:'cap',accent:'none'});
 return <g>
  <defs><clipPath id={id}><path d={path(opening)}/></clipPath>
   <clipPath id={id+'Counter'}><path d={path(aboveWorktop)}/></clipPath></defs>
  <Ground/>
  <Neighbour x={-55} w={115} h={sizes.dwellingHeight}/>
  <BakeryBack/>
  {!still&&<path d={path(opening)} fill={C.plateDark}/>}
  <BakeryFront/>
  {baker&&s.hatch>.75&&<Bread frame={baker.prop}/>}
  {actor&&<g className="ns" clipPath={'url(#'+id+')'}>
   {actor.items.map((item,i)=><g key={item.name+'-'+i} clipPath={item.name==='torso'?'url(#'+id+'Counter)':undefined}>
    <Kit svg={item.svg}/>
   </g>)}
  </g>}
  {baker&&s.hatch>.75&&<BreadSteam draw={s.tray} at={s.livedFrame/60} frame={baker.prop}/>}
  <Hatch opening={s.hatch}/>
  <BakerySign/>
  <Neighbour x={176} w={68} h={sizes.neighborHeight}/>
  <Bench/>
  <AnatomyFacelessActor floorZ={0} projection={P} pivot={s.walker.root} skeleton={solve(s.walker)} outfit={{appearance:'pedestrian',hat:'none',accent:'none'}}/>
 </g>;
}
