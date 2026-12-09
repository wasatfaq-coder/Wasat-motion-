import {anatomyProjection} from '../../lib/anatomy';
import {Assembly,K,Point3} from '../../lib/assembly';
import {FE_FACE} from '../../theme/fe-materials';
import raw from './GpuBench.parts.keys.json';

const keys=raw as Record<string,Record<string,number>>;
const metal={className:'fe-silver'}, dark={className:'fe-black'}, grey={className:'fe-gray'}, brass={className:'fe-foil'};
export const BP={...anatomyProjection(20),azimuth:119,elevation:40};
export const BP_SIZE:[number,number]=[230,173];
const r=(x:number,y:number,w:number,d:number,rr=1)=>({x,y,w,d,r:rr});
export const CPU_ORIGIN:Point3=[69,51,13.2];
export const CPU_OUT:Point3=[90,61,2.1];
export const SLOT:Point3=[122,122.4,8.9];
export const BOARD=new Assembly('motherboard',BP,{role:'secondary'});
const mark=(pts:Point3[],fill:string)=>`<path d="${K.pathOf(pts.map(p=>K.iso(p,BP)),true)}" fill="${fill}"/>`;
const traces=Array.from({length:7},(_,i)=>{
  const o=i*.9;
  return K.lineSvg(K.pathOf([[89,64+o,2.03],[103,64+o,2.03],[126+o,88,2.03],[126+o,114,2.03]].map(p=>K.iso(p as Point3,BP))),{tone:'lo'});
}).join('');
BOARD.slab('substrate',r(0,0,...BP_SIZE,4),0,2,{...dark,ground:true,over:traces});
for(const [i,[x,y]] of [[7,8],[220,8],[7,165],[220,165]].entries()){
  BOARD.cyl('mount-land-'+i,x,y,3.8,2,.8,brass);
  BOARD.cyl('mount-screw-'+i,x,y,1.85,2.8,.85,grey);
}
BOARD.slab('socket-bed',r(47,30,44,43,3),2,3,dark);
BOARD.slab('socket-insulator',r(49,32,40,39,2),5,1.7,grey);
BOARD.slab('chip-carrier',r(50.5,33.5,37,36,1.5),6.7,1.5,dark);
BOARD.extruded('heat-spreader',[[53,35],[85,35],[85,41],[87,42.5],[87,59.7],[85,61.3],[85,67],[53,67],[53,61],[51.8,59],[51.8,43],[53,41]],
  8.2,4.7,{...metal,over:mark([[54,36,12.92],[84,36,12.92],[84,66,12.92],[54,66,12.92]],FE_FACE.silvery)});
BOARD.slab('socket-latch',r(91,34,2,34,.5),2,4.8,metal);
for(let i=0;i<7;i++){
  const y=25+i*8.5;
  BOARD.slab('cpu-vrm-coil-'+i,r(34,y,8,6),2,4.5,grey);
  BOARD.slab('cpu-vrm-driver-'+i,r(27.8,y,5.1,6),2,1.6,dark);
  BOARD.cyl('cpu-vrm-can-'+i,44,y+2,1.6,2,3,metal);
}
for (const [j,x] of [158,171,184,197].entries()){
  BOARD.slab('memory-rail-'+j,r(x,23,5.1,74,.7),2,4.3,dark);
  BOARD.slab('memory-end-a-'+j,r(x-.6,22,6.3,4,.4),6.3,2.0,metal);
  BOARD.slab('memory-end-b-'+j,r(x-.6,94,6.3,4,.4),6.3,2.0,metal);
  BOARD.slab('memory-contact-'+j,r(x+2,29,.9,59,.25),6.3,.3,brass);
}
BOARD.slab('pcie-bed',r(47,115,131,15,1.5),2,1.6,grey);
BOARD.slab('pcie-wall-rear',r(47,115,131,3.1,.55),3.6,4.9,dark);
BOARD.slab('pcie-wall-front',r(47,127,131,3,.55),3.6,4.9,dark);
BOARD.slab('pcie-index',r(74,118.2,3.4,8.6,.6),3.6,3.7,grey);
BOARD.slab('pcie-left-cap',r(47,118.2,2.9,8.6,.45),3.6,4.9,dark);
BOARD.slab('pcie-lock',r(175,118.2,3,8.6,.4),3.6,4.9,metal);
for(let i=0;i<30;i++){
  const x=i<6?50.2+i*3.35:79.4+(i-6)*4;
  BOARD.slab('pcie-contact-'+i,r(x,121.2,1.2,2.3,.2),3.6,.85,brass);
}
for(const [i,y] of [21,44,68,90,115,141].entries()){
  const w=i===4?15:19;
  BOARD.slab('io-shell-'+i,r(8,y,w,12,1),2,9.5,metal);
  BOARD.slab('io-insert-'+i,r(9,y+3,w-2,6,.45),11.5,.75,dark);
}
for(let i=0;i<10;i++){
  const x=52+i*12;
  BOARD.slab('south-chip-'+i,r(x,147+(i%2)*4,4.7,3.6,.6),2,1.55,i%3?grey:dark);
}
BOARD.applyKeys(keys.BOARD);

export const DP={...anatomyProjection(19),azimuth:112,elevation:11};
export const DISPLAY=new Assembly('display',DP,{role:'secondary'});
DISPLAY.slab('base-plate',r(47,65,86,33,5),0,4,{...dark,ground:true});
DISPLAY.slab('base-insert',r(54,73,71,16,2),4,2.1,grey);
DISPLAY.slab('neck',r(80,77,18,8,1.7),6.1,30,dark);
DISPLAY.slab('mount',r(66,75,47,13,2.2),36.1,11,grey);
DISPLAY.slab('lower-rib',r(10,78,157,8,1.5),47.1,3.2,dark);
DISPLAY.slab('case-back',r(0,78,178,10,2.5),50.3,102,grey);
DISPLAY.slab('case-front',r(1,88,176,3.0,1.15),52.3,98,dark);
for(let i=0;i<14;i++)DISPLAY.slab('speaker-rib-'+i,r(14+i*10.8,91.02,6.7,.45,.18),53.5,1.1,grey);
for(const [i,[x,z]] of [[8,57],[168,57],[8,146],[168,146]].entries()){
  DISPLAY.slab('frame-fastener-'+i,r(x,91.02,1.55,.65,.25),z,1.45,metal);
}
DISPLAY.slab('status-lens',r(158,91.03,5,.85,.25),56,1.5,grey);
DISPLAY.applyKeys(keys.DISPLAY);
export const PANEL_TOP:Point3=[8,91.8,144];
export const PANEL_RIGHT:Point3=[170,91.8,144];
export const PANEL_BOTTOM:Point3=[8,91.8,62];

export const LP={...anatomyProjection(15),azimuth:107,elevation:30};
export const LIGHT_STAND=new Assembly('optical-stand',LP,{role:'secondary'});
LIGHT_STAND.slab('table',r(-77,-41,154,112,4),0,5,{...grey,ground:true});
LIGHT_STAND.slab('carrier',r(-63,-19,126,69,2),5,4,metal);
for(const [i,[x,y]] of [[-60,-30],[61,-30],[-60,59],[61,59]].entries()){
  LIGHT_STAND.cyl('foot-screw-'+i,x,y,2,5,1.6,metal);
}
for(const [i,y] of [-14,34].entries()){
  LIGHT_STAND.slab('post-'+i,r(-7,y,14,7,1.2),9,29,dark);
  LIGHT_STAND.cyl('thrust-cap-'+i,0,y+3.5,3.1,38,2.2,metal);
  for(const [j,x] of [-11,11].entries()){
    LIGHT_STAND.cyl(`post-bolt-${i}-${j}`,x,y+3.5,1.95,9,2,brass);
  }
}
for(let i=0;i<13;i++) LIGHT_STAND.slab('scale-inlay-'+i,r(-49+i*8,54,1.1,3.5,.25),5,.45,i%4===0?dark:metal);
LIGHT_STAND.applyKeys(keys.LIGHT_STAND);
