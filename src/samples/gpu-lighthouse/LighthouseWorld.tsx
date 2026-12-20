import {SHADE} from '../../theme/anatomy';
import {COLORS as C} from '../../theme/tokens';

export type XY=readonly [number,number];
type Shape={p:readonly XY[];fill:string;id?:string};
const Q=(x:number,y:number):XY=>[x,y];
export const W=1000,H=600,COLS=38,ROWS=24,DX=W/COLS,DY=H/ROWS;
const shape=(fill:string,points:readonly XY[],id?:string):Shape=>({fill,p:points,id});
const rect=(x:number,y:number,w:number,h:number):XY[]=>[Q(x,y),Q(x+w,y),Q(x+w,y+h),Q(x,y+h)];
export const ROOF:readonly XY[]=[[395,204],[548,91],[734,204]];
const disk=(x:number,y:number,r:number)=>Array.from({length:36},(_,i)=>Q(x+r*Math.cos(i*Math.PI/18),y+r*Math.sin(i*Math.PI/18)));
const colors={water:C.wallLeft,near:C.fillDark,sand:C.floor,glass:C.inkSoft,metal:C.ink};
const stripes=Array.from({length:37},(_,i)=>{
 const x=(i*167+31)%990,y=342+(i*61)%226,l=16+(i*19)%72;
 return shape(i%3===0?C.fillLight:C.fillMid,[Q(x,y),Q(x+l,y-.6),Q(x+l-.8,y+1.6),Q(x,y+2.6)]);
});
const shingles=Array.from({length:7},(_,i)=>shape(C.inkSoft,
  [Q(407+i*15,197-i*10),Q(702-i*18,197-i*10),Q(706-i*18,198.8-i*10),Q(406+i*15,198.8-i*10)]));
const wallLines=[0,1,2,3,4,5,6].flatMap((n)=>{
  const y=370+n*14;return [shape(C.plateDark,[Q(262+n*5,y),Q(811-n*7,y),Q(815-n*7,y+1.8),Q(261+n*5,y+2)]),
    ...[0,1,2,3,4].map(j=>shape(C.plateDark,rect(353+j*87+(n%2)*18,y,2,13)))];
});
const coast:readonly Shape[]=[
 shape(C.fillLight,rect(0,0,W,H),'sky'),
 shape(C.fillMid,disk(799,99,49),'sun'),
 shape(C.wallLeft,[Q(0,202),Q(124,147),Q(231,168),Q(348,216),Q(461,196),Q(582,226),Q(723,199),Q(835,224),Q(1000,190),Q(1000,318),Q(0,318)]),
 shape(C.fillMid,[Q(0,244),Q(117,211),Q(208,233),Q(335,247),Q(511,230),Q(755,248),Q(1000,234),Q(1000,329),Q(0,329)]),
 shape(colors.water,rect(0,267,W,333)),
 shape(C.fillMid,[Q(0,274),Q(1000,275),Q(1000,304),Q(0,289)]),
 shape(C.fillDark,[Q(0,473),Q(221,487),Q(369,511),Q(567,506),Q(746,539),Q(1000,531),Q(1000,600),Q(0,600)]),
 ...stripes,
 shape(C.inkSoft,[Q(263,390),Q(285,446),Q(389,478),Q(783,465),Q(860,421),Q(812,383)]),
 shape(C.fillDark,[Q(256,351),Q(298,424),Q(436,457),Q(794,440),Q(855,385),Q(807,338)]),
 ...wallLines,
 shape(C.wallLeft,[Q(266,350),Q(406,323),Q(737,322),Q(833,347),Q(862,389),Q(710,422),Q(408,430),Q(292,402)],'terrace'),
 shape(C.inkSoft,[Q(76,407),Q(126,412),Q(158,401),Q(149,416),Q(96,425)]),
 shape(C.fillLight,[Q(118,384),Q(118,410),Q(147,404)]),
 shape(C.inkSoft,rect(117,382,3,28)),
 shape(C.fillLight,[Q(789,487),Q(870,487),Q(927,482),Q(942,483),Q(905,489),Q(846,492)]),
];
export function inside(x:number,y:number,p:readonly XY[]){
 let hit=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++){const [xi,yi]=p[i],[xj,yj]=p[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit;}
 return hit;
}
const pointString=(p:readonly XY[])=>p.map(x=>x.join(',')).join(' ');
// Orthographic yaw around the tower axis. The side walls, windows and
// overhanging roof all share a projection; samples use the same polygons.
export const camera=(p:number)=>{
 const angle=p*Math.PI/5;
 return (x:number,y:number,depth:number):XY=>
  [554+(x-554)*Math.cos(angle)-depth*Math.sin(angle)-86*p,y];
};
function buildView(p:number){
 const project=camera(p);
 const shapes=[...coast];
 const add=(fill:string,points:readonly XY[],id?:string)=>shapes.push(shape(fill,points,id));
 function panel(x:number,y:number,w:number,h:number,z:number,fill:string,id?:string){
  add(fill,rect(x,y,w,h).map(([a,b])=>project(a,b,z)),id);
 }
 function block(x:number,y:number,w:number,h:number,z:number,fill:string,side:string){
  add(side,[project(x+w,y,z),project(x+w,y,-z),project(x+w,y+h,-z),project(x+w,y+h,z)]);
  panel(x,y,w,h,z,fill);
 }
 block(440,368,228,22,114,C.inkSoft,C.plateDark);
 block(455,252,198,116,99,SHADE.s0,SHADE.s1);
 panel(461,258,186,106,99,C.fillLight,'tower');
 for(const y of [281,310,339])panel(461,y,186,2,99,C.fillDark);
 for(const x of [477,606]){
  panel(x,287,26,38,99,C.inkSoft);
  panel(x+4,291,18,26,99,C.wallLeft);
  panel(x-4,324,34,4,99,C.ink);
 }
 panel(530,300,49,68,99,C.ink,'door');
 panel(536,306,37,62,99,C.inkSoft);
 panel(562,336,6,6,99,C.fillLight);
 for(let i=0;i<4;i++)block(515-i*7,368+i*8,79+i*14,8,121+i*10,C.inkSoft,C.ink);
 block(414,208,280,54,112,C.plateDark,C.ink);
 for(let i=0;i<5;i++){
  const x=421+i*55;
  panel(x,214,47,39,112,i===2?C.fillLight:C.fillDark);
  panel(x+4,217,5,28,112,C.fillLight);
 }
 block(395,260,318,15,142,C.inkSoft,C.plateDark);
 panel(397,261,315,4,142,C.fillLight);
 for(let i=0;i<=12;i++)panel(397+i*26,240,4,21,142,C.ink);
 panel(395,239,318,4,142,C.ink);
 const peak=project(548,91,0), a=project(395,204,147), b=project(734,204,147);
 const back=project(734,204,-147);
 add(SHADE.s0,[peak,b,back]);
 for(const depth of [-145,-72,0,72,143]){
  const end=project(734,204,depth);
  add(C.inkSoft,[peak,end,project(734,204,depth+4)]);
 }
 add(C.fillDark,[a,peak,b],'roof');
 for(const shingle of shingles)add(shingle.fill,shingle.p.map(([x,y])=>project(x,y,147*(y-91)/113)));
 for(const x of [436,485,611,675]){
  const end=project(x,204,147);
  add(C.inkSoft,[peak,end,[end[0]+3,204]]);
 }
 block(387,203,353,10,151,C.plateDark,C.ink);
 panel(545,54,6,38,0,C.ink);
 add(C.inkSoft,[project(550,55,0),project(597,64,0),project(550,75,0)]);
 return shapes.map(s=>({...s,l:Math.min(...s.p.map(x=>x[0])),r:Math.max(...s.p.map(x=>x[0])),
 t:Math.min(...s.p.map(x=>x[1])),b:Math.max(...s.p.map(x=>x[1]))}));
}
export const SHAPES=buildView(0);
export const viewAt=(pan:number)=>pan===0?SHAPES:buildView(pan);
export function sampleView(shapes:ReturnType<typeof buildView>,x:number,y:number){
 for(let i=shapes.length-1;i>=0;i--){
  const z=shapes[i];if(x<z.l||x>z.r||y<z.t||y>z.b)continue;
  if(inside(x,y,z.p))return z.fill;
 }
 return C.fillLight;
}
export const sourceColor=(x:number,y:number,pan=0)=>sampleView(viewAt(pan),x,y);
export const CELLS=Array.from({length:COLS*ROWS},(_,i)=>{
 const col=i%COLS,row=Math.floor(i/COLS),x=col*DX,y=row*DY;
 return {i,col,row,x,y,fill:sourceColor(x+DX/2,y+DY/2)};
});
export const PATCH={col:20,row:5} as const;
export const PINCELLS=CELLS.filter(c=>c.col>=PATCH.col&&c.col<PATCH.col+3&&c.row>=PATCH.row&&c.row<PATCH.row+3);
export const PIXEL_ANCHOR:XY=[(PATCH.col+1.5)*DX,(PATCH.row+1.5)*DY];

export const World=({id,pan=0,mesh=0,focus=0}:{id:string;pan?:number;mesh?:number;focus?:number})=>{
 const view=viewAt(pan);
 return <g>
  <defs><clipPath id={'world-'+id}><rect width={W} height={H} rx="13"/></clipPath></defs>
  <g clipPath={`url(#world-${id})`}>
   <rect width={W} height={H} fill={C.fillLight}/>
   <g>
    {view.map((s,i)=><polygon key={i} points={pointString(s.p)} fill={s.fill}/>)}
    {mesh>.003&&<g opacity={mesh}>
      <polygon points={pointString(ROOF)} fill="none" stroke={C.ink} strokeWidth="4"/>
      <path d="M482 140L505 204l43-113 40 113 51-57m-157-7-11 64m117 0 93-30" fill="none" stroke={C.fillLight} strokeWidth="3"/>
      {ROOF.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="5" fill={C.accent}/>)}
    </g>}
   </g>
   {focus>.003&&<rect opacity={focus} x={PATCH.col*DX} y={PATCH.row*DY} width={DX*3} height={DY*3} rx="3" fill="none" stroke={C.accent} strokeWidth="6"/>}
  </g>
 </g>;
};
