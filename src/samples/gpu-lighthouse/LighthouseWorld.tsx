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
const posts=Array.from({length:10},(_,i)=>shape(colors.metal,rect(413+i*31,252,4,30)));
const stair=Array.from({length:10},(_,i)=>shape(i%2?C.inkSoft:C.fillDark,[Q(586+i*15,391+i*6),Q(660+i*15,391+i*6),Q(659+i*15,394+i*6),Q(585+i*15,394+i*6)]));
export const SHAPES:readonly Shape[]=[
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
 shape(C.inkSoft,[Q(508,364),Q(641,358),Q(703,390),Q(584,407),Q(495,390)]),
 shape(C.floor,[Q(462,269),Q(639,270),Q(671,374),Q(517,393),Q(436,372)],'tower'),
 shape(C.fillDark,[Q(574,271),Q(639,270),Q(671,374),Q(573,388)],'tower-side'),
 shape(C.ink,rect(581,307,23,61),'door'),
 shape(C.wallLeft,rect(585,312,15,51)),
 shape(C.fillLight,rect(594,333,5,5)),
 ...stair,
 shape(C.inkSoft,[Q(419,234),Q(713,234),Q(737,255),Q(713,275),Q(419,275),Q(401,254)],'lantern-balcony'),
 shape(C.wallLeft,[Q(423,243),Q(709,243),Q(721,253),Q(711,260),Q(434,260),Q(418,252)]),
 ...posts,
 shape(C.ink,rect(407,248,314,5)),
 shape(C.inkSoft,[Q(447,202),Q(693,201),Q(686,253),Q(451,252)],'lantern'),
 shape(C.fillLight,[Q(465,208),Q(513,208),Q(513,245),Q(467,245)]),
 shape(C.floor,[Q(523,208),Q(573,208),Q(573,245),Q(523,245)]),
 shape(C.fillLight,[Q(583,208),Q(644,208),Q(644,245),Q(583,245)]),
 shape(C.wallLeft,[Q(654,208),Q(681,208),Q(676,244),Q(654,244)]),
 shape(C.plateDark,[Q(387,203),Q(740,203),Q(737,213),Q(392,213)]),
 shape(C.fillDark,ROOF,'roof'),
 shape(C.plateDark,[Q(548,91),Q(734,204),Q(652,204),Q(604,173)]),
 ...shingles,
 shape(C.ink,rect(543,80,10,10)),shape(C.ink,rect(547,60,3,22)),
 shape(C.fillLight,[Q(547,61),Q(581,67),Q(548,76)]),
 shape(C.inkSoft,[Q(76,407),Q(126,412),Q(158,401),Q(149,416),Q(96,425)]),
 shape(C.fillLight,[Q(118,384),Q(118,410),Q(147,404)]),
 shape(C.inkSoft,rect(117,382,3,28)),
 shape(C.fillLight,[Q(789,487),Q(870,487),Q(927,482),Q(942,483),Q(905,489),Q(846,492)]),
];
const bounds=SHAPES.map(s=>({l:Math.min(...s.p.map(x=>x[0])),r:Math.max(...s.p.map(x=>x[0])),
 t:Math.min(...s.p.map(x=>x[1])),b:Math.max(...s.p.map(x=>x[1]))}));
export function inside(x:number,y:number,p:readonly XY[]){
 let hit=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++){const [xi,yi]=p[i],[xj,yj]=p[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit;}
 return hit;
}
const pointString=(p:readonly XY[])=>p.map(x=>x.join(',')).join(' ');
export const camera=(p:number)=>({x:-p*142,y:-p*36,s:1+p*.15});
export function sourceColor(x:number,y:number,pan=0){
 const t=camera(pan),a=(x-t.x)/t.s,b=(y-t.y)/t.s;
 for(let i=SHAPES.length-1;i>=0;i--){
  const z=bounds[i];if(a<z.l||a>z.r||b<z.t||b>z.b)continue;
  if(inside(a,b,SHAPES[i].p))return SHAPES[i].fill;
 }
 return C.fillLight;
}
export const CELLS=Array.from({length:COLS*ROWS},(_,i)=>{
 const col=i%COLS,row=Math.floor(i/COLS),x=col*DX,y=row*DY;
 return {i,col,row,x,y,fill:sourceColor(x+DX/2,y+DY/2)};
});
export const PATCH={col:20,row:5} as const;
export const PINCELLS=CELLS.filter(c=>c.col>=PATCH.col&&c.col<PATCH.col+3&&c.row>=PATCH.row&&c.row<PATCH.row+3);
export const PIXEL_ANCHOR:XY=[(PATCH.col+1.5)*DX,(PATCH.row+1.5)*DY];

export const World=({id,pan=0,mesh=0,focus=0}:{id:string;pan?:number;mesh?:number;focus?:number})=>{
 const t=camera(pan);
 return <g>
  <defs><clipPath id={'world-'+id}><rect width={W} height={H} rx="13"/></clipPath></defs>
  <g clipPath={`url(#world-${id})`}>
   <rect width={W} height={H} fill={C.fillLight}/>
   <g transform={`translate(${t.x} ${t.y}) scale(${t.s})`}>
    {SHAPES.map((s,i)=><polygon key={i} points={pointString(s.p)} fill={s.fill}/>)}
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
