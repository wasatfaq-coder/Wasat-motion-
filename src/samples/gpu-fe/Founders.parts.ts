import {anatomyProjection} from '../../lib/anatomy';
import {Assembly, G, K, Point3} from '../../lib/assembly';
import {FE_FACE} from '../../theme/fe-materials';
import keys from './Founders.parts.keys.json';

// MSI Founders drawing: 269 × 111 × 40 mm; ratios ~2.42:1 and .36:1.
// Body trimmed in normalized illustration units, external mounting tabs extend outside it.
export const PROJ = {...anatomyProjection(15), azimuth: 122};
export const CUT_Y=44;
export const DIE:Point3=[65.4,43,8.35];
export const VRAM:Point3=[94.1,50.9,6.95];
export const FAN:Point3=[130,37,21.5];
export const PORT:Point3=[-2.23,31,9];
export const FIN:Point3=[69,CUT_Y,19.5];
const FAN_R=22.5;
type Pose={cover:number;cooler:number};
const shifts={cover:[0,-14,38] as Point3,cooler:[0,-16,27] as Point3};
const silver={className:'fe-silver'}, dark={className:'fe-black'}, dim={className:'fe-gray'}, gold={className:'fe-foil'};
const part=(name:string)=>name.replace('founders.','');
export const sliceNames=/^(?:backplate-|pcb$|substrate$|die$|thermal-contact$|vapor-chamber$|sink-foot$|sink-fin-)/;
export const coverPart=(name:string)=>part(name).startsWith('shroud-');
export const fixedPass=(name:string)=>!coverPart(name);
export const sectionOmit=(name:string)=>!sliceNames.test(part(name));

const path3=(points:Point3[])=>K.pathOf(points.map(p=>K.iso(p,PROJ)),true);
const topMark=(points:K.Plane[],z:number,fill:string)=>`<path d="${path3(points.map(([x,y])=>[x,y,z]))}" fill="${fill}"/>`;
export const platedPad = (name:string) => /^edge-(?:contact|short)-/.test(part(name));
const pciPads = [
  ...Array.from({length:11},(_,i)=>({id:`edge-short-${i}`,x:26.25+i*.49,w:.26})),
  ...Array.from({length:71},(_,i)=>({id:`edge-contact-${i}`,x:35.3+i*.704,w:.32})),
];
export const pcbPadFace = () => pciPads.map(({x,w}) =>
  topMark([[x,73.2],[x+w,73.2],[x+w,77.4],[x,77.4]],5.33,FE_FACE.foil)).join('');
const ink=FE_FACE.black;
const side=(p:[number,number][],fill:string,x=-2.21)=>`<path d="${path3(p.map(([y,z])=>[x,y,z]))}" fill="${fill}"/>`;
const rect=(y:number,z:number,w:number,h:number):[number,number][]=>[[y,z],[y+w,z],[y+w,z+h],[y,z+h]];
const polygonCircle=(cx:number,cy:number,r:number,n=24):K.Plane[]=>Array.from({length:n},(_,i)=>[cx+r*Math.cos(i*2*Math.PI/n),cy+r*Math.sin(i*2*Math.PI/n)]);
const polar=(r:number,a:number):K.Plane=>[FAN[0]+r*Math.cos(a),FAN[1]+r*Math.sin(a)];

export function founders(partial?:Pose, section=false) {
  const obj=new Assembly('founders',PROJ,{role:'hero',order:partial?[]:['cover','cooler']});
  const place=(p:Point3,piece?:keyof Pose):Point3=>p.map((v,k)=>v+(partial&&piece?partial[piece]*shifts[piece][k]:0)) as Point3;
  const mover=(p?:keyof Pose)=>!partial&&p?{piece:p,move:shifts[p]}:{};
  const slab=(name:string,p:Point3,w:number,d:number,h:number,style:K.SolidStyle&{over?:string}={},piece?:keyof Pose,ground=false)=>{
    const [x,y,z]=place(p,piece);
    const depth=section&&sliceNames.test(name)?Math.min(d,CUT_Y-y):d;
    if(depth>0) obj.slab(name,{x,y,w,d:depth,r:Math.min(w,depth)*.13},z,h,{...style,...mover(piece),ground,steps:3,bevel:Math.min(h*.18,.28)});
  };
  const top=(name:string,p:Point3,r:number,h:number,style:K.SolidStyle&{over?:string}={},piece?:keyof Pose)=>{
    const [x,y,z]=place(p,piece);
    obj.cyl(name,x,y,r,z,h,{...style,...mover(piece),bevel:Math.min(h*.2,.28)});
  };
  const poly=(name:string,r:K.Plane[],z:number,h:number,c:K.SolidStyle&{over?:string}={},piece?:keyof Pose)=>{
    const [dx,dy,dz]=place([0,0,z],piece);
    obj.extruded(name,r.map(([x,y])=>[x+dx,y+dy]),dz,h,{...c,...mover(piece)});
  };
  const bolt=(name:string,p:Point3,r:number,piece?:keyof Pose,style=silver)=>{
    const [x,y,z]=place(p,piece);
    const cross=K.lineSvg(K.lineOnTop([x-r*.45,y],[x+r*.45,y],z+.59,PROJ),{tone:'lo'})
      +K.lineSvg(K.lineOnTop([x,y-r*.45],[x,y+r*.45],z+.59,PROJ),{tone:'lo'});
    obj.turned(name,[[0,r],[.37,r],[.58,.81*r],[.58,0]],G.frameAlong([x,y,z],[0,0,1]),{...style,...mover(piece),over:cross});
  };
  // Two-piece backplate, dark PCB and its keyed gold edge tongue.
  slab('backplate-io',[1,3,0],101,66,2.4,dark,undefined,true);
  slab('backplate-fan',[102.25,3,0],70.65,66,2.4,dark,undefined,true);
  if(section) slab('pcb',[0,2,2.4],174,70,2.8,dark);
  else poly('pcb',[[0,2],[168,2],[174,7],[174,67],[169,72],[86,72],[86,78],[35,78],[35,72],[32,72],[32,78],[26,78],[26,72],[0,72]],2.4,2.8,dark);
  for(const p of pciPads) slab(p.id,[p.x,73.2,5.2],p.w,4.2,.12,gold);
  // Visible GPU package (GP104) and eight distinct facing memory packages.
  slab('substrate',[52.2,31,5.2],26.4,24,1.35,dim);
  slab('die',[60.1,37.4,6.55],10.6,11.2,1.8,{lit:true});
  [[48.2,6.6,9,7.7],[60.1,6.6,9,7.7],[72.0,6.6,9,7.7],[30.5,23.8,9,8.3],[30.5,36.5,9,8.3],[89.6,23.8,9,8.3],[89.6,35.6,9,8.3],[89.6,47.4,9,8.3]].forEach(([x,y,w,d],i)=>{
    const z=5.2;
    slab(`memory-${i}`,[x,y,z],w,d,1.75,{...dark,over:K.lineSvg(K.lineOnTop([x+w*.21,y+d*.6],[x+w*.68,y+d*.6],z+1.76,PROJ),{tone:'lo'})});
  });
  // Eight exposed plated mounting holes. Don't fill them with decorative heads in the bare-board view.
  [[45.3,21],[65.1,21],[84.3,21],[45.3,43],[84.3,43],[45.3,64.9],[65.1,64.9],[84.3,64.9]].forEach(([x,y],i)=>{
    obj.ring(`mount-hole-${i}`,0,.28,.74,1.53,G.frameAlong([x,y,5.2],[0,0,1]),gold);
  });
  for (const [j,x] of [19,26,34,41,97,163,167].entries()) {
    slab(`resistor-far-${j}`,[x,8,5.2],2.65,1.45,.72,dim);
    slab(`resistor-near-${j}`,[x,63,5.2],2.65,1.45,.72,dim);
    for(const [k,dx] of [[0,0],[1,2.1]]) slab(`resistor-ends-${j}-${k}`,[x+dx,63,5.92],.48,1.45,.21,silver);
  }
  // Regulator row outside the fin footprint. The side mockup does not assert exact pad coordinates.
  for(let i=0;i<6;i++){
    const y=10+i*8.15;
    slab(`choke-${i}`,[107,y,5.2],5,4.35,2.48,dim);
    slab(`mosfet-${i}`,[102.2,y+.45,5.2],2.65,3.35,1.32,dark);
  }
  for(const [i,y] of [15.2,30.8,42.5,56.2].entries()) {
    top(`capacitor-base-${i}`,[157.5,y,5.2],2.08,.38,dark);
    top(`capacitor-can-${i}`,[157.5,y,5.58],1.82,3.8,silver);
  }
  // Rear dual-slot bracket. Visible port mouths are polygons on the actual x-facing metal; roofed sockets are separate solids.
  const dp=[6,20,34,48];
  const frontPort=(i:number,y:number)=>{
    const co:[number,number][]=i===1?[[y+1,7],[y+8,7],[y+9.1,8.25],[y+9.1,11],[y,11],[y,8.25]]:[[y,7],[y+9,7],[y+9,10.2],[y+8,11],[y,11]];
    return side(rect(y-.7,6.2,10.4,5.7),FE_FACE.gray)+side(co,ink)+side(rect(y+1.7,8.4,5.8,.47),FE_FACE.silvery);
  };
  const vents=Array.from({length:6},(_,i)=>12+i*7.7).flatMap((y,i)=>[13.3,18.3,23.1].flatMap((z,j)=>{
    if(y>=35&&z>=13.3) return [];
    return [side([[y,z],[y+4.9,z+(i+j)%2*2.7],[y+4.9,z+((i+j)%2?0:3.1)]],FE_FACE.black)];
  })).join('');
  const dvi=side(rect(36.8,15.1,23.6,8.5),FE_FACE.gray)+side(rect(40,16.3,17.4,6.2),FE_FACE.black)
    +Array.from({length:24},(_,i)=>side(rect(41.1+(i%8)*1.56,17.1+Math.floor(i/8)*1.48,.65,.56),FE_FACE.silver)).join('')
    +side(rect(55.45,17.2,.65,3.5),FE_FACE.silver);
  slab('rear-bracket',[-2.2,1.8,2.4],2.2,71.2,24.3,{...silver,over:dp.map((y,i)=>frontPort(i,y)).join('')+vents+dvi});
  dp.forEach((y,i)=>slab(i===1?'hdmi-housing':`displayport-housing-${i}`,[0,y-.4,5.2],11,10.2,6.9,silver));
  slab('dvi-housing',[0,36.4,12.1],12.2,24.3,9.1,dim);
  // Metal slot ears are part of the mounting bracket, not bright blocks on the PCB.
  slab('bracket-retainer',[-2.2,.2,26.7],9.5,2.7,1.7,silver);
  slab('power-socket',[147,4.5,5.2],15,7,8.1,dark);
  for(let r=0;r<2;r++)for(let c=0;c<4;c++){
    const x=148.0+c*3.4,y=5.2+r*2.8;
    slab(`power-terminal-${r}-${c}`,[x,y,13.3],2.05,1.85,.30,dim);
  }
  // Vapor chamber under the black fins; fins run longitudinally toward the exhaust.
  slab('thermal-contact',[60.65,37.8,8.35],9.5,10.4,.38,{lit:true},'cooler');
  slab('vapor-chamber',[47,11,8.73],49.9,51,2.55,silver,'cooler');
  slab('sink-foot',[21,11,11.28],77.4,51,1.38,dark,'cooler');
  for(let i=0;i<29;i++) slab(`sink-fin-${i}`,[22,11.3+i*1.76,12.66],75.5,.87,7.22,dark,'cooler');
  // Radial blower with a low disk, a densely curved impeller and a machined center cap.
  top('fan-bearing-mount',[130,37,5.2],4.2,3.15,dark);
  top('fan-seat',[130,37,8.35],23.3,.6,dark);
  top('fan-shaft',[130,37,8.95],4.6,5.25,dark);
  top('fan-disk',[130,37,14.2],21.28,1.0,dark);
  top('fan-body',[130,37,15.2],11.13,3.65,dark);
  for(let i=0;i<43;i++){
    const a=2*Math.PI*i/43;
    poly(`fan-vane-${i}`,[polar(13.2,a),polar(16.8,a+.042),polar(20.8,a+.099),polar(21.05,a+.133),polar(17.2,a+.086),polar(13.2,a+.043)],15.2,4.15,dim);
  }
  top('fan-hub-metal',[130,37,18.85],8.3,2.4,{...silver,over:topMark(polygonCircle(130,37,5.9),21.255,FE_FACE.silvery)});
  top('fan-hub-brush',[130,37,21.25],5.65,.32,{...silver,over:topMark([[130,37],[135,36.1],[131,32.2]],21.58,FE_FACE.textLight)});
  // Dark carrier with two continuous side rails; styling in silver and graphite is attached to the named shell panels.
  poly('frame-far',[[0,2],[170,2],[173,5],[0,5]],5.2,16.2,dark);
  poly('frame-near',[[0,66.8],[172.9,66.8],[172.9,70.6],[0,70.6]],5.2,16.2,dark);
  poly('frame-tail',[[170,5],[174,7.5],[174,66.65],[170,66.65]],5.2,16.2,dark);
  slab('frame-corner-brace',[14,26,5.2],6.1,6.8,16.3,dark);
  slab('window-support-2',[16.7,48,5.2],4.7,4.8,16.22,dark);
  slab('fan-inlet-bridge-far',[127,5,20.0],6,9.6,1.4,dark);
  slab('fan-inlet-bridge-near',[127,59.4,20.0],6,7.4,1.4,dark);
  // Asymmetric angular metal shell, real-sized heatsink window and dark faceted band around the inlet.
  const z=21.4,h=2.3,face=z+h+.005;
  poly('shroud-end',[[0,2],[19,5],[26.35,18],[24,36],[26.35,54],[18.5,67],[0,70.6]],z,h,{...silver,
    over:topMark([[0,2],[18,10],[13,35],[0,44]],face,FE_FACE.silvery)+topMark([[0,44],[13,35],[17,61],[0,70.6]],face,FE_FACE.shade)},'cover');
  poly('shroud-window-far',[[19,5],[88,3.1],[109,13.4],[99,20],[27.2,18.1]],z,h,{...silver,
    over:topMark([[19,5],[68,4.15],[42,11],[27.2,18.1]],face,FE_FACE.silvery)+topMark([[88,3.1],[109,13.4],[99,20],[82,14]],face,FE_FACE.gray)},'cover');
  poly('shroud-window-near',[[27.2,54.1],[100.5,52.4],[112,61],[91,69.8],[18.7,67]],z,h,{...silver,
    over:topMark([[18.7,67],[48,61],[67,65],[91,69.8]],face,FE_FACE.shade)+topMark([[66,65],[100.5,52.4],[112,61],[91,69.8]],face,FE_FACE.silvery)},'cover');
  // Four trim facets wrap the inlet, but leave the actual aperture open. The circular lip is segmented below.
  const cuts=Array.from({length:4},(_,i)=>Math.PI*(32/180+i/2));
  for(const [i,t] of cuts.entries()){
    const polyline:K.Plane[]=[];
    for(let k=0;k<=9;k++)polyline.push(polar(24.6,t+.0007+k*(Math.PI/2-.0014)/9));
    for(let k=9;k>=0;k--)polyline.push(polar(FAN_R,t+.0007+k*(Math.PI/2-.0014)/9));
    poly(`shroud-inlet-dark-${i}`,polyline,z,h,dark,'cover');
    const lip:K.Plane[]=[];
    for(let k=0;k<=10;k++)lip.push(polar(23.3,t+.0007+k*(Math.PI/2-.0014)/10));
    for(let k=10;k>=0;k--)lip.push(polar(FAN_R+.13,t+.0007+k*(Math.PI/2-.0014)/10));
    poly(`shroud-metal-lip-${i}`,lip,z+h,.52,silver,'cover');
  }
  const corner = (name:string,points:K.Plane[],split:K.Plane[])=>poly(`shroud-${name}`,points,z,h,{...dark,over:topMark(split,face,FE_FACE.shade)},'cover');
  corner('far-corner',[[96,3.3],[155,3.2],[148.7,9.6],[138,11.1],[121,11.2],[110,17],[101.8,20.05],[111.1,13.65]],[[96,3.3],[121,9],[110,17],[111.1,13.65]]);
  corner('near-corner',[[103.7,54.8],[110,56.6],[117,61.4],[139,63],[150,63.8],[156,69.7],[95.0,69.8],[114.8,61.8]],[[115.1,62.1],[126,66],[95.7,69.7]]);
  const tip:K.Plane[]=[[155,3.2],[168.7,2.1],[174,8.2],[174,65.9],[168.4,70.6],[156.2,69.7],[156.5,55],[159,37],[156.4,20]];
  poly('shroud-tail',tip,z,h,{...silver,over:topMark([[155,3.2],[168.7,2.1],[164,17],[156.4,20]],face,FE_FACE.shade)
    +topMark([[156.5,55],[174,65.9],[168.4,70.6],[156.2,69.7]],face,FE_FACE.gray)
    +topMark([[159,37],[174,30],[174,47],[159,46]],face,FE_FACE.silvery)},'cover');
  // Six recessed screw heads match the visible window trim and the shell's end.
  for(const [i,p] of ([[31,12,23.7],[84,11,23.7],[33,62,23.7],[86,61,23.7],[164,13,23.7],[164,61,23.7]] as Point3[]).entries()) bolt(`shroud-screw-${i}`,p,.97,'cover',dim);
  return obj;
}
const FOUNDERS=founders();
const SECTION=founders({cover:0,cooler:0},true);
FOUNDERS.applyKeys((keys as {FOUNDERS?:Record<string,number>}).FOUNDERS);
export const foundersAssembly=()=>FOUNDERS;
export const sectionSvg=()=>SECTION.svg({},{hide:sectionOmit});
