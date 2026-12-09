import {COLORS} from '../../theme/tokens';

export const WORLD_W=1000,WORLD_H=640,COLS=40,ROWS=26;
export const DX=WORLD_W/COLS,DY=WORLD_H/ROWS;
export type XY=[number,number];
type Shape={p:XY[];color:string;edge?:string;part?:string};
const Q=(x:number,y:number):XY=>[x,y];
const d=(list:XY[])=>list.map(([x,y])=>`${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
const poly=(c:string,p:XY[],part?:string):Shape=>({p,color:c,part});
export const MOUNTAIN:Shape[]=[
  poly(COLORS.fillDark,[Q(0,325),Q(200,121),Q(382,340)],'left-ridge'),
  poly(COLORS.wallLeft,[Q(200,121),Q(284,251),Q(175,223)],'left-slope'),
  poly(COLORS.inkSoft,[Q(284,251),Q(382,340),Q(256,351)],'left-shadow'),
  poly(COLORS.fillDark,[Q(260,340),Q(526,99),Q(673,333)],'mountain'),
  poly(COLORS.fillLight,[Q(526,99),Q(598,211),Q(503,180)],'lit-crest'),
  poly(COLORS.inkSoft,[Q(598,211),Q(673,333),Q(508,364)],'shadow-slope'),
  poly(COLORS.wallLeft,[Q(596,337),Q(775,206),Q(934,344)],'rear-ridge'),
  poly(COLORS.fillDark,[Q(775,206),Q(920,302),Q(934,344)],'rear-slope'),
  poly(COLORS.inkSoft,[Q(846,351),Q(987,179),Q(1000,356)],'far-ridge'),
];
// Shared vector geometry. The screen renderer and the buffer sampler both use this exact scene graph.
const circle=(x:number,y:number,r:number,n=44)=>Array.from({length:n},(_,i)=>Q(x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)));
const bez=(a:XY,b:XY,c:XY,e:XY,n=18)=>Array.from({length:n},(_,i)=>{
  const t=(i+1)/n,u=1-t;return Q(u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*e[0],u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*e[1]);
});
const road:XY[]=[Q(440,379),...bez(Q(440,379),Q(538,364),Q(555,365),Q(580,369)),...bez(Q(580,369),Q(528,399),Q(530,409),Q(570,425)),
  ...bez(Q(570,425),Q(638,471),Q(641,487),Q(595,510)),...bez(Q(595,510),Q(537,567),Q(491,598),Q(458,640)),Q(157,640),
  ...bez(Q(157,640),Q(370,549),Q(425,527),Q(470,504)),...bez(Q(470,504),Q(551,467),Q(538,448),Q(509,432)),...bez(Q(509,432),Q(464,410),Q(455,398),Q(440,379))];
const forest=Array.from({length:22},(_,i)=>({x:((i*149+19)%1020)-10,y:377+((i*83+11)%178),s:.32+((i*3+4)%8)*.111}))
  .filter(p=>p.x<420+(520-p.y)*1.01 || p.x>654-(520-p.y)*.46).sort((a,b)=>a.y-b.y)
  .flatMap(({x,y,s})=>[
    poly(COLORS.inkSoft,[Q(-5,0),Q(5,0),Q(5,-74),Q(-5,-74)].map(([a,b])=>Q(x+a*s,y+b*s))),
    poly(COLORS.bgDark,[Q(0,-110),Q(-27,-61),Q(-17,-61),Q(-36,-27),Q(-22,-27),Q(-43,-4),Q(43,-4),Q(22,-27),Q(36,-27),Q(17,-61),Q(27,-61)].map(([a,b])=>Q(x+a*s,y+b*s))),
    poly(COLORS.plateDark,[Q(0,-110),Q(0,-4),Q(43,-4),Q(22,-27),Q(36,-27),Q(17,-61),Q(27,-61)].map(([a,b])=>Q(x+a*s,y+b*s))),
  ]);
const stripe=(a:XY,b:XY,w:number)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]);const nx=(b[1]-a[1])/l*w,ny=(a[0]-b[0])/l*w;return [Q(a[0]+nx,a[1]+ny),Q(b[0]+nx,b[1]+ny),Q(b[0]-nx,b[1]-ny),Q(a[0]-nx,a[1]-ny)];};
const SHAPES:Shape[]=[
  poly(COLORS.accent,circle(739,111,52),'sun'),
  ...[[Q(52,142),Q(265,142)],[Q(410,168),Q(549,168)],[Q(798,152),Q(949,152)]].map(([a,b])=>poly(COLORS.fillLight,stripe(a,b,2.4))),
  poly(COLORS.fillDark,[Q(0,369),Q(138,299),Q(218,347),Q(367,274),Q(512,334),Q(701,284),Q(1000,344),Q(1000,640),Q(0,640)]),
  ...MOUNTAIN,
  poly(COLORS.inkSoft,[Q(0,385),...bez(Q(0,385),Q(195,328),Q(272,348),Q(419,358)),...bez(Q(419,358),Q(570,373),Q(830,344),Q(1000,347)),Q(1000,640),Q(0,640)]),
  poly(COLORS.plateDark,[Q(0,437),...bez(Q(0,437),Q(194,392),Q(282,374),Q(382,423)),Q(562,372),Q(923,399),Q(1000,380),Q(1000,640),Q(0,640)]),
  poly(COLORS.fillDark,road,'road'),
  ...[[Q(492,385),Q(538,440)],[Q(558,476),Q(474,542)],[Q(419,574),Q(314,624)]].map(([a,b])=>poly(COLORS.fillLight,stripe(a,b,3))),
  ...forest,
  poly(COLORS.ink,[Q(0,604),Q(108,562),Q(180,640),Q(0,640)]),
  poly(COLORS.ink,[Q(1000,515),Q(864,640),Q(1000,640)]),
];
const bounds=SHAPES.map(s=>({a:Math.min(...s.p.map(x=>x[0])),b:Math.max(...s.p.map(x=>x[0])),c:Math.min(...s.p.map(x=>x[1])),d:Math.max(...s.p.map(x=>x[1]))}));
export const inside=(x:number,y:number,p:XY[])=>{
  let hits=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){const [xi,yi]=p[i],[xj,yj]=p[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hits=!hits;}
  return hits;
};
const z=(n:number)=>Math.round(n).toString(16).padStart(2,'0');
const channels=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
export const tint=(a:string,b:string,p:number)=>`#${channels(a).map((n,i)=>z(n+(channels(b)[i]-n)*p)).join('')}`;
const sky=(y:number)=>tint(COLORS.fillMid,COLORS.fillLight,Math.min(1,Math.max(0,y/640)));
export const panTransform=(pan:number)=>({x:-pan*145,y:-pan*34,s:1+pan*.185});
export const sceneTone=(color:string,quiet=false)=>quiet&&color===COLORS.accent?COLORS.fillDark:color;
export const sampleWorld=(screenX:number,screenY:number,pan=0,quiet=false)=>{
  const t=panTransform(pan),x=(screenX-t.x)/t.s,y=(screenY-t.y)/t.s;
  for(let i=SHAPES.length-1;i>=0;i--){
    const b=bounds[i];if(x<b.a||x>b.b||y<b.c||y>b.d)continue;
    if(inside(x,y,SHAPES[i].p))return sceneTone(SHAPES[i].color,quiet);
  }
  return sky(screenY);
};
export const CELLS=Array.from({length:COLS*ROWS},(_,i)=>{
  const col=i%COLS,row=Math.floor(i/COLS), x=col*DX,y=row*DY;
  return {i,col,row,x,y,color:sampleWorld(x+DX/2,y+DY/2),next:sampleWorld(x+DX/2,y+DY/2,1)};
});
export const QUIET_CELLS=CELLS.map(c=>({...c,color:sceneTone(c.color,true),next:sceneTone(c.next,true)}));
export const FOCUS=[
  {id:'А',col:18,row:7,n:3,edges:'0',label:'Освещённый склон'},
  {id:'Б',col:23,row:10,n:3,edges:'10 8',label:'Теневой склон'},
] as const;
export type Focus=(typeof FOCUS)[number];
export const patchCell=(col:number,row:number,f:Focus)=>col>=f.col&&col<f.col+f.n&&row>=f.row&&row<f.row+f.n;
export const patchCenter=(f:Focus):XY=>[(f.col+f.n/2)*DX,(f.row+f.n/2)*DY];

export const WorldFrame=({id,wire=0,pan=0,border=true,focus=false,quiet=false}:{id:string;wire?:number;pan?:number;border?:boolean;focus?:boolean|number;quiet?:boolean})=>{
  const transform=panTransform(pan);
  return <g>
    <defs>
      <clipPath id={`world-${id}`}><rect x="0" y="0" width="1000" height="640" rx="14"/></clipPath>
      <linearGradient id={`sky-${id}`} x1="0%" y1="0%" x2="0%" y2="100%"><stop stopColor={COLORS.fillMid}/><stop offset="1" stopColor={COLORS.fillLight}/></linearGradient>
    </defs>
    <g clipPath={`url(#world-${id})`}>
      <rect width="1000" height="640" fill={`url(#sky-${id})`}/>
      <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.s})`}>
        {SHAPES.map((m,i)=><polygon key={i} points={d(m.p)} fill={sceneTone(m.color,quiet)}/>)}
        {wire>.001&&<g opacity={wire}>
          {MOUNTAIN.map((m,i)=><g key={i}>
            <polygon points={d(m.p)} stroke={COLORS.ink} fill="none" strokeWidth="2.7"/>
            {m.p.map(([x,y],j)=><circle key={j} cx={x} cy={y} r="5" fill={COLORS.accent}/>)}
          </g>)}
          <path d="M0 385L138 299L218 347L379 419L0 437ZM379 419L562 372L675 419L541 510L0 604ZM675 419L923 399L1000 515L541 510L510 432" fill="none" stroke={COLORS.fillLight} strokeWidth="2.5"/>
        </g>}
        {!!focus&&FOCUS.map(f=><rect opacity={typeof focus==='number'?focus:1} key={f.id} x={f.col*DX} y={f.row*DY} width={DX*f.n} height={DY*f.n} rx="2" fill="none" stroke={COLORS.accent} strokeWidth="4" strokeDasharray={f.edges==='0'?undefined:f.edges}/>)}
      </g>
    </g>
    {border&&<rect x="0" y="0" width="1000" height="640" rx="14" fill="none" stroke={COLORS.ink} strokeWidth="4"/>}
  </g>;
};
