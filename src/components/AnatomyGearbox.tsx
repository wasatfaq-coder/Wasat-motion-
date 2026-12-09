import {COLORS as C} from '../theme/tokens';
import {anatomyProjection} from '../lib/anatomy';
import {extrude,iso,slabOf,type Plane,type Projection,type SolidPaths} from '../vendor/anatomy/iso-kit';
import {gearAngles,GEAR_DEMO_CENTER,GEAR_DEMO_INPUT as drive,GEAR_DEMO_OUTPUT as driven,type Spur} from '../lib/anatomy-spur-gear';

export const GEARBOX_PROJECTION:Projection={...anatomyProjection(54),origin:[169,396]};
export const GEARBOX_Z={base:13,thickness:23} as const;
const TOP=GEARBOX_Z.base+GEARBOX_Z.thickness;
const P=GEARBOX_PROJECTION;
const A=104,B=A+GEAR_DEMO_CENTER;
const nearest=(x:number)=>x.toFixed(5).replace(/\.?0+$/,'');
const path=(ps:Plane[])=>ps.map(([x,y],i)=>(i?'L':'M')+nearest(x)+' '+nearest(y)).join('')+'Z';
const shades=Array.from({length:4},(_,i)=>'var(--anatomy-shade-'+i+')');
const proj=(x:number,y:number,z:number)=>iso([x,y,z],P);
function planeTransform(x:number,y:number,z:number,deg=0){
 const a=deg*Math.PI/180,o=proj(x,y,z),u=proj(x+Math.cos(a),y+Math.sin(a),z),v=proj(x-Math.sin(a),y+Math.cos(a),z);
 return `matrix(${u[0]-o[0]} ${u[1]-o[1]} ${v[0]-o[0]} ${v[1]-o[1]} ${o[0]} ${o[1]})`;
}
const bolt=(x:number,y:number,n:number)=><g key={n} transform={'translate('+x+' '+y+')'}>
 <circle r="8" fill={C.fillDark} stroke={C.inkSoft} strokeWidth="1.7"/>
 <path d="M-3.5 0 0-3.5 3.5 0 0 3.5Z" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="1"/>
</g>;

export function gearboxSolidGeometry(spur:Spur,x:number,turn:number){
 const a=turn*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const ring:Plane[]=spur.points.map(([u,v])=>[x+u*c-v*s,u*s+v*c]);
 return {solid:extrude(ring,GEARBOX_Z.base,GEARBOX_Z.thickness,P,{convex:false}),
   front:path(ring.map(([u,v])=>proj(u,v,TOP)))};
}
/** Visible, colored side faces share each top edge with the tooth above them.
 * No translated silhouette or duplicate back contour is painted. */
function Walls({paths,close=0}:{paths:SolidPaths;close?:number}){
 return <g strokeLinejoin="round">
  {paths.shades.map((d,i)=>d?<path key={i} d={d} fill={shades[i]} stroke={shades[i]} strokeWidth=".42"/>:null)}
  <path d={paths.outline} fill="none" stroke={C.inkSoft} strokeWidth={1.85-.5*close}/>
 </g>;
}
function Solid({paths,face=C.fillMid}:{paths:SolidPaths;face?:string}){
 return <g>
  <Walls paths={paths}/>
  <path d={paths.top} fill={face} stroke={C.inkSoft} strokeWidth="1.85" strokeLinejoin="round"/>
 </g>;
}
const deck=slabOf({x:-30,y:-220,w:622,d:442,r:28},0,12,P,8);
const mounts=slabOf({x:-14,y:-200,w:589,d:402,r:18},12,2,P,6);
const slots=[0,60,120,180,240,300];
function Face({spur,center,d,turn,hero,close}:{spur:Spur;center:number;d:string;turn:number;hero:boolean;close:number}){
 const radius=spur.pitch,rim=radius-13;
 return <g strokeLinejoin="round" strokeLinecap="round">
  <path d={d} fill={C.fillLight} stroke={C.ink} strokeWidth={2.2-.75*close}/>
  <g transform={planeTransform(center,0,TOP+.002,turn)}>
   <circle r={rim} fill={C.fillMid} stroke={C.inkSoft} strokeWidth="1.35"/>
   <circle r={rim-5} fill={C.fillLight} stroke={C.inkSoft} strokeWidth=".7"/>
   {slots.map(a=><g key={a} transform={'rotate('+a+')'}>
     <path d={'M '+radius*.42+' -10 Q '+radius*.46+' -17 '+radius*.7+' -12 Q '+radius*.75+' 0 '+radius*.7+' 12 Q '+radius*.46+' 17 '+radius*.42+' 10Z'} fill={C.fillMid} stroke={C.inkSoft} strokeWidth="1.35"/>
     <path d={'M '+radius*.46+' -9 L '+radius*.67+' -8'} fill="none" stroke={C.fillDark} strokeWidth="2.1"/>
   </g>)}
   {Array.from({length:spur.teeth},(_,i)=><path key={i} d={'M'+(rim-3)+' 0H'+rim} transform={'rotate('+i*360/spur.teeth+')'} stroke={C.inkSoft} strokeWidth=".9"/>)}
   <circle r={radius*.25} fill={C.fillDark} stroke={C.ink} strokeWidth="2"/>
   <circle r={radius*.17} fill={C.fillLight} stroke={C.inkSoft} strokeWidth="1.55"/>
   <path d="M-8.5 -4.5-2 -8.5 6 -6.5 9 2 3 8-5.5 7-9 1Z" fill={C.fillDark} stroke={C.ink} strokeWidth="1.7"/>
   {hero?<path d={'M '+(radius*.62)+' 0 H '+(radius+1)} stroke={C.accent} strokeWidth="8"/>:
    <path d={`M ${radius*.52} -5 ${rim-19} -5 ${radius+2} 0 ${rim-19} 5 ${radius*.52} 5Z`}
      fill={C.ink} stroke={C.fillLight} strokeWidth="1.5"/>}
  </g>
 </g>;
}

export function AnatomyGearbox({open,turns,close=0}:{open:number;turns:number;close?:number}){
 const {input,output}=gearAngles(turns);
 const small=gearboxSolidGeometry(drive,A,input),large=gearboxSolidGeometry(driven,B,output);
 const coverX=-250*open,coverY=-125+24*open;
 const cover=slabOf({x:coverX-13,y:coverY,w:248,d:250,r:18},TOP+6,10,P,6);
 return <g strokeLinecap="round" strokeLinejoin="round">
  <Solid paths={deck}/><Solid paths={mounts} face={C.floor}/>
  <g transform={planeTransform(0,0,14.01)}>
   <path d="M1 -106H37M1 -93H37M503 178H547M503 188H547M503 198H547" stroke={C.inkSoft} strokeWidth="2"/>
   {[[0,-207],[560,-207],[561,205],[0,205]].map(([x,y],i)=>bolt(x,y,i))}
  </g>
  <Walls paths={small.solid} close={close}/>
  <Walls paths={large.solid} close={close}/>
  <Face center={A} spur={drive} d={small.front} turn={input} close={close} hero/>
  <Face center={B} spur={driven} d={large.front} turn={output} close={close} hero={false}/>
  {open<.995&&<g opacity={Math.min(1,(1-open)/.14)}>
   <Solid paths={cover} face={C.fillLight}/>
   <g transform={planeTransform(coverX,coverY,TOP+16.01)}>
    <path d="M12 52H215M12 196H215" stroke={C.inkSoft} strokeWidth="1.4"/>
    {Array.from({length:9},(_,i)=><rect key={i} x={34+19*i} y="93" width="8" height="48" rx="4" fill={C.fillMid} stroke={C.inkSoft} strokeWidth="1.2"/>)}
    {[[11,22],[214,22],[11,225],[214,225]].map(([x,y],i)=>bolt(x,y,i))}
   </g>
  </g>}
 </g>;
}
