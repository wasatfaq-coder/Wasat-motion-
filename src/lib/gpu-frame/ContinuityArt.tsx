import {SvgLabel} from '../../components/SvgCopy';
import {Kit} from '../../lib/anatomy';
import {K,Point3} from '../../lib/assembly';
import {COLORS} from '../../theme/tokens';
import {DISPATCH, PROJECT as TRACK, dispatchPoint, dispatchState} from '../../samples/craft/Dispatch.parts';
import {FONT,cue,ease} from './FrameArt';
import {WorldFrame,CELLS,FOCUS,Focus,XY,DX,DY,inside,MOUNTAIN,patchCell,patchCenter,tint} from './FrameWorld';

const word=({x,y,text,hot=false,size=35}: {x:number;y:number;text:string;hot?:boolean;size?:number})=>
  <SvgLabel purpose="callout" x={x} y={y} textAnchor="middle" fontFamily={FONT} fontSize={size} fontWeight={700} fill={hot?COLORS.accent:COLORS.ink} paintOrder="stroke" stroke={COLORS.bg} strokeWidth="6">{text}</SvgLabel>;
const Word=word;
const dash=(f:Focus)=>f.edges==='0'?undefined:f.edges;
const trackView=(target:Point3,loc:XY,s:number)=>{
  const [a,b]=K.iso(target,TRACK),x=loc[0]-s*a,y=loc[1]-s*b;
  return {tx:`translate(${x} ${y}) scale(${s})`, xy:(p:Point3):XY=>{const [u,v]=K.iso(p,TRACK);return [x+u*s,y+v*s];}};
};

const Mark=({x,y,w,h,f,width=4,label=false}:{x:number;y:number;w:number;h:number;f:Focus;width?:number;label?:boolean})=><g>
  <rect x={x} y={y} width={w} height={h} rx="3" fill="none" stroke={COLORS.accent} strokeWidth={width} strokeDasharray={dash(f)}/>
  {label&&<g><circle cx={x+w-5} cy={y+4} r={13} fill={COLORS.bg} stroke={COLORS.accent} strokeWidth="2.1"/>
    <SvgLabel purpose="chart-value" x={x+w-5} y={y+10} textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize={18} fontWeight={800}>{f.id}</SvgLabel></g>}
</g>;
const focusCells=FOCUS.map(f=>CELLS.filter(c=>patchCell(c.col,c.row,f)));
const Patch=({f,i,x,y,w,paint=1,textured=1,mark=true,unlit=false}:{f:Focus;i:number;x:number;y:number;w:number;paint?:number;textured?:number;mark?:boolean;unlit?:boolean})=>{
  const h=w*DY/DX, c=w/f.n, r=h/f.n;
  return <g>
    <rect x={x-5} y={y-5} width={w+10} height={h+10} rx="9" fill={COLORS.bg}/>
    {focusCells[i].map((cell,j)=>{
      const noise=((cell.col*13+cell.row*3)%7)/9*textured;
      const base=unlit?tint(COLORS.inkSoft,COLORS.fillDark,.34+noise*.49):tint(COLORS.fillLight,COLORS.fillDark,noise);
      return <rect key={j} x={x+(cell.col-f.col)*c+.55} y={y+(cell.row-f.row)*r+.55} width={c-1.10} height={r-1.10}
        fill={tint(base,cell.color,paint)} stroke={COLORS.inkSoft} strokeWidth=".75" strokeOpacity={.13+.14*textured}/>;
    })}
    {mark&&<Mark x={x} y={y} w={w} h={h} f={f} label/>}
  </g>;
};
type PixelOptions={opacityAt?:(i:number,col:number,row:number)=>number; mark?:number};
const PixelFrame=({opacityAt,mark=0}:PixelOptions)=><g>
  <rect width="1000" height="640" rx="14" fill={COLORS.fillMid}/>
  {CELLS.map(c=>{
    const a=opacityAt?.(c.i,c.col,c.row)??1;
    return a>.007?<rect key={c.i} x={c.x+.66} y={c.y+.66} width={DX-1.32} height={DY-1.32} fill={c.color} opacity={a}/>:null;
  })}
  <rect width="1000" height="640" rx="14" fill="none" stroke={COLORS.ink} strokeWidth="3.2"/>
  {mark>.006&&<g opacity={mark}>{FOCUS.map(f=><Mark key={f.id} x={f.col*DX} y={f.row*DY} w={f.n*DX} h={f.n*DY} f={f} label/>)}</g>}
</g>;

const slopeView={x:304,y:85,w:374,h:283};
const faceParts=['mountain','lit-crest','shadow-slope'];
const trackedGrid=CELLS.filter(c=>c.x>=slopeView.x-DX&&c.x<=slopeView.x+slopeView.w&&c.y>=slopeView.y-DY&&c.y<=slopeView.y+slopeView.h)
  .map(c=>({...c,covered:MOUNTAIN.some(m=>faceParts.includes(m.part||'')&&inside(c.x+DX/2,c.y+DY/2,m.p))}));
export const TrackedRaster=({p}:{p:number})=><g transform="translate(78 553)">
  <rect width="924" height="697" rx="24" fill={COLORS.fillMid} stroke={COLORS.fillDark} strokeWidth="2"/>
  <defs><clipPath id="tracked-raster-clip"><rect x="14" y="12" width="896" height="671" rx="17"/></clipPath></defs>
  <g clipPath="url(#tracked-raster-clip)">
    <g transform={`translate(14 12) scale(2.396 2.371) translate(${-slopeView.x} ${-slopeView.y})`}>
      {trackedGrid.map(c=>{
        const active=c.covered?cue(p,.22+(c.row*2.7+c.col)*.006,.41+(c.row*3+c.col)*.007):0;
        return <rect key={c.i} x={c.x+.75} y={c.y+.75} width={DX-1.50} height={DY-1.50}
          fill={active>.003?tint(COLORS.fillLight,tint(COLORS.fillDark,COLORS.inkSoft,.37),active*.97):COLORS.fillLight} stroke={COLORS.inkSoft} strokeOpacity=".27" strokeWidth=".37"/>;
      })}
      <polygon points={MOUNTAIN[3].p.map(([x,y])=>`${x},${y}`).join(' ')} fill="none" stroke={COLORS.ink} strokeLinejoin="round" strokeWidth="1.75" opacity={cue(p,0,.20)}/>
      <g opacity={cue(p,.55,.88)}>{FOCUS.map(f=><Mark key={f.id} x={f.col*DX} y={f.row*DY} w={f.n*DX} h={f.n*DY} f={f} width={2.2} label/>)}</g>
    </g>
  </g>
  <g opacity={1-cue(p,.55,.63)}><Word x={462} y={769} text="Какие клетки накрыла гора?"/></g>
  <g opacity={cue(p,.63,.73)}><Word x={462} y={769} text="Выбрали участки А и Б"/></g>
</g>;

const trail=(from:XY,to:XY,dx:number)=>`M${from[0]} ${from[1]} Q${(from[0]+to[0])/2+dx} ${from[1]},${to[0]} ${to[1]}`;
export const ContinuityLanes=({p}:{p:number})=>{
  const view=trackView([60,35,6],[540,947],1.12+.05*ease(p));
  const ready=dispatchState(cue(p,.19,.82));
  return <>
    <Kit transform={view.tx} svg={DISPATCH.svg(ready)}/>
    {FOCUS.map((f,i)=>{
      const y=i?49:20;
      const moving=view.xy(dispatchPoint(`tile-${i?'b':'a'}`,[23,y,16.9],ready));
      const end=view.xy([113.5,y-1.3,18.1]), share=ready[i?'lane-b':'lane-a'], done=cue(p,.62+i*.07,.87+i*.03);
      const base=i?[774,589]:[278,589];
      const out=i?[680,1267]:[349,1267];
      return <g key={f.id}>
        <g opacity={1-cue(p,.15,.47)}>
          <Patch f={f} i={i} x={base[0]-49} y={base[1]-36} w={91} paint={0} textured={0}/>
          <path d={trail([base[0],base[1]+62],moving,i?34:-25)} fill="none" stroke={COLORS.accent} strokeWidth="2.2" strokeDasharray={dash(f)||'0'} opacity=".65"/>
        </g>
        <circle cx={moving[0]} cy={moving[1]} r="16" stroke={COLORS.bg} strokeWidth="2.8" fill={COLORS.ink} opacity={1-cue(share,.98,1)}/>
        <SvgLabel purpose="chart-value" x={moving[0]} y={moving[1]+6} textAnchor="middle" fill={COLORS.fillLight} fontFamily={FONT} fontSize="19" fontWeight="800" opacity={1-cue(share,.98,1)}>{f.id}</SvgLabel>
        <g opacity={done}>
          <path d={trail(end,[out[0]+61,out[1]],i?47:-18)} fill="none" stroke={COLORS.accent} strokeWidth="2.5" strokeDasharray={dash(f)||'0'} opacity=".73"/>
          <circle cx={end[0]} cy={end[1]} r="10" stroke={COLORS.bg} strokeWidth="2.5" fill={COLORS.accent}/>
          <Patch f={f} i={i} x={out[0]} y={out[1]} w={119} paint={1}/>
        </g>
      </g>;
    })}
    <g opacity={cue(p,.66,.92)}><Word x={540} y={1433} text="Готовые цвета для двух участков"/></g>
  </>;
};

const surface={x:364,y:106,s:2.79,left:71,top:598,w:938,h:675};
const proj=([x,y]:XY):XY=>[surface.left+(x-surface.x)*surface.s,surface.top+(y-surface.y)*surface.s];
export const ContinuityShade=({p}:{p:number})=>{
  const texture=cue(p,.12,.43), illumination=cue(p,.43,.85), light=cue(p,.31,.57);
  const target=proj(patchCenter(FOCUS[0]));
  return <>
    <defs><clipPath id="detail-track-light"><rect x={surface.left} y={surface.top} width={surface.w} height={surface.h} rx="25"/></clipPath></defs>
    <g clipPath="url(#detail-track-light)">
      <g transform={`translate(${surface.left} ${surface.top}) scale(${surface.s}) translate(${-surface.x} ${-surface.y})`}>
        <WorldFrame id="lighting" border={false}/>
        <rect width={1000} height={640} fill={COLORS.bg} opacity={.35-.32*illumination}/>
        {FOCUS.map((f,i)=><Patch key={f.id} f={f} i={i} x={f.col*DX} y={f.row*DY} w={DX*f.n} paint={illumination} textured={texture} unlit/>)}
      </g>
      <g opacity={light*(1-cue(p,.81,.99))}>
        {[0,1,2].map((i)=><path key={i} d={`M${target[0]+108+i*40} ${surface.top+28+i*8} l${-104+i*9} ${target[1]-surface.top-136} m-16-9 16 9 10-19`} fill="none" stroke={COLORS.accent} strokeWidth="4.3" strokeLinecap="round" strokeLinejoin="round"/>)}
      </g>
    </g>
    <rect x={surface.left} y={surface.top} width={surface.w} height={surface.h} rx="25" fill="none" stroke={COLORS.inkSoft} strokeWidth="2"/>
    <g opacity={1-cue(p,.33,.52)}><Word x={309} y={1342} text="Текстура на двух участках"/></g>
    <g opacity={cue(p,.34,.63)}><Word x={766} y={1342} text="Цвет после освещения" hot/></g>
  </>;
};

export const ContinuityBuffer=({p}:{p:number})=>{
  const x=70,y=612,s=.938;
  const land=[cue(p,.10,.55),cue(p,.27,.68)];
  const entries=[[145,522],[813,515]];
  return <>
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <PixelFrame opacityAt={(i,col,row)=>{
        const id=FOCUS.findIndex(f=>patchCell(col,row,f));
        if(id>=0)return cue(land[id],.93,1);
        return cue(p,.045+i/CELLS.length*.57,.28+i/CELLS.length*.61);
      }} mark={cue(p,.57,.86)}/>
    </g>
    {FOCUS.map((f,i)=>{
      const q=land[i], start=entries[i], end=[x+f.col*DX*s,y+f.row*DY*s];
      const tx=start[0]+(end[0]-start[0])*q,ty=start[1]+(end[1]-start[1])*q;
      const w=104+(DX*f.n*s-104)*q;
      return <g key={f.id} opacity={1-cue(q,.94,1)}>
        <Patch f={f} i={i} x={tx} y={ty} w={w}/>
      </g>;
    })}
    <Word x={540} y={1322} text="Те же пиксели на своих местах"/>
  </>;
};

const Signal=({p}:{p:number})=>{
  const d="M857 737H961V1104H857";
  return <g>
    <path d={d} fill="none" stroke={COLORS.inkSoft} strokeWidth="3" strokeLinejoin="round" opacity=".58"/>
    <path d={d} fill="none" stroke={COLORS.accent} strokeWidth="5.2" strokeLinejoin="round" pathLength={1} strokeDasharray="0.22 1" strokeDashoffset={.23-.96*p} opacity={cue(p,0,.19)*(1-cue(p,.71,1))}/>
    <circle cx={857} cy={737} r="7" fill={COLORS.accent} opacity=".95"/>
    <circle cx={857} cy={1104} r="7" fill={COLORS.accent} opacity={cue(p,.72,.95)}/>
  </g>;
};
export const ContinuityOutput=({p}:{p:number})=>{
  const receive=cue(p,.16,.86), noGrid=cue(p,.64,.94);
  return <>
    <Word x={480} y={524} text="Буфер кадра"/>
    <g transform="translate(225 551) scale(.632)"><PixelFrame mark={1}/></g>
    <Signal p={cue(p,.10,.80)}/>
    <g transform="translate(225 1005) scale(.632)">
      <PixelFrame opacityAt={(i)=>cue(receive,.025+i/CELLS.length*.58,.17+i/CELLS.length*.68)} mark={receive}/>
      <g opacity={noGrid}><WorldFrame id="out-exact" focus/></g>
    </g>
    <Word x={502} y={1474} text="Экран"/>
  </>;
};

export const ContinuityCompare=({p}:{p:number})=>{
  const on=cue(p,.17,.64), focus=cue(p,.54,.79);
  const changed=CELLS.filter(c=>c.color!==c.next&&(c.col===15||c.col===17||c.col===20||c.col===23||c.col===25||c.col===28)&&c.row>=4&&c.row<=18);
  return <>
    <Word x={295} y={607} text="Кадр 1"/>
    <Word x={784} y={607} text="Кадр 2"/>
    <g transform="translate(58 654) scale(.473)"><WorldFrame id="compare-before"/></g>
    <g transform="translate(550 654) scale(.473)">
      <WorldFrame id="compare-after" pan={on}/>
      <g opacity={focus}>{changed.map(c=><rect key={c.i} x={c.x+.65} y={c.y+.65} width={DX-1.3} height={DY-1.3} fill={COLORS.accent} fillOpacity=".29" stroke={COLORS.accent} strokeWidth="3.3" opacity=".93"/>)}</g>
    </g>
    <path d="M84 1016H987" stroke={COLORS.inkSoft} strokeWidth="2.1" opacity=".46"/>
    <g opacity={focus}><circle cx={262} cy={1093} r="7" fill={COLORS.accent}/><Word x={555} y={1107} text="Какие пиксели изменились" hot/></g>
  </>;
};
