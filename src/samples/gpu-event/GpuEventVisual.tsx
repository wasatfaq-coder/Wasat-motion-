import {SvgLabel} from '../../components/SvgCopy';
import {Kit} from '../../lib/anatomy';
import {K,Point3} from '../../lib/assembly';
import {COLORS} from '../../theme/tokens';
import {DIE, VRAM, CUT_Y, PROJ, foundersAssembly, sectionSvg, coverPart, platedPad, pcbPadFace} from '../gpu-fe/Founders.parts';
import {DX,DY,QUIET_CELLS,WORLD_H,WORLD_W,WorldFrame,panTransform,tint} from '../gpu-feature/FrameWorld';
import {FONT} from '../gpu-feature/FrameArt';
import {BOARD,BP,BP_SIZE,CPU_ORIGIN,CPU_OUT,SLOT,DISPLAY,DP,PANEL_TOP,PANEL_RIGHT,PANEL_BOTTOM,LIGHT_STAND,LP} from './GpuBench.parts';
import {STAGE_GRID,face,focus,track,tween,mix,clamp01,isCovered,lightAt,targetColor,tilt} from './GpuEventStory';

type P2=[number,number];
type Project=K.Projection;
const C=COLORS;
const CARD=foundersAssembly();
const BOARD_SVG=BOARD.svg(),MONITOR_SVG=DISPLAY.svg(),OPTICAL_SVG=LIGHT_STAND.svg();
const GPU_BOARD=CARD.svg({},{hide:n=>coverPart(n)||platedPad(n)||/founders\.(?:vapor|thermal|sink|fan-)/.test(n)});
const GPU_PADS=pcbPadFace();
const SECTION=sectionSvg();
const AX=(z:number,ws:[number,number]):Point3[]=>[[0,0,z],[ws[0],0,z],[ws[0],ws[1],z],[0,ws[1],z]];
export const fit=(projection:Project,pts:Point3[],xy:P2,wh:P2,gain=1)=>{
  const pp=pts.map(p=>K.iso(p,projection)),lo=[Math.min(...pp.map(p=>p[0])),Math.min(...pp.map(p=>p[1]))],
    hi=[Math.max(...pp.map(p=>p[0])),Math.max(...pp.map(p=>p[1]))];
  const s=Math.min(wh[0]/(hi[0]-lo[0]),wh[1]/(hi[1]-lo[1]))*gain;
  const x=xy[0]-(hi[0]+lo[0])*s*.5,y=xy[1]-(hi[1]+lo[1])*s*.5;
  return {x,y,s,tr:`translate(${x} ${y}) scale(${s})`,f:(p:Point3):P2=>{
    const v=K.iso(p,projection);return [x+v[0]*s,y+v[1]*s];
  }};
};
export const anchor=(projection:Project,p:Point3,location:P2,s:number)=>{
  const [a,b]=K.iso(p,projection),x=location[0]-a*s,y=location[1]-b*s;
  return {x,y,s,tr:`translate(${x} ${y}) scale(${s})`,f:(p2:Point3):P2=>{
    const [u,v]=K.iso(p2,projection);return [x+u*s,y+v*s];
  }};
};
const shadow=(cx:number,cy:number,rx:number,ry:number)=><ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#event-ground)"/>;
export const Outline=({p,size,glow=1}:{p:P2;size:number;glow?:number})=>
  <circle cx={p[0]} cy={p[1]} r={size} fill="none" stroke={C.accent} strokeWidth="4" opacity={glow}/>;
export const Tag=({x,y,children}:{x:number;y:number;children:string})=><SvgLabel purpose="callout" x={x} y={y} fill={C.ink} fontFamily={FONT} fontSize="39" fontWeight="730" textAnchor="middle"
  paintOrder="stroke" stroke={C.bg} strokeWidth="7" strokeLinejoin="round">{children}</SvgLabel>;
export const Lead=({from,to,label,alpha=1}:{from:P2;to:P2;label:string;alpha?:number})=><g opacity={alpha}>
  <path d={`M${from[0]} ${from[1]}L${(from[0]+to[0])/2} ${to[1]-15}H${to[0]}`} stroke={C.inkSoft} strokeWidth="3" fill="none"/>
  <circle cx={from[0]} cy={from[1]} r="5" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="2"/>
  <Tag x={to[0]} y={to[1]-26}>{label}</Tag>
</g>;
function pointOnPath(points:P2[],p:number):P2{
  const lengths=points.slice(1).map(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1]));
  let d=clamp01(p)*lengths.reduce((a,b)=>a+b,0),i=0;
  while (i<lengths.length-1&&d>lengths[i])d-=lengths[i++];
  const a=points[i],b=points[i+1],q=lengths[i]?d/lengths[i]:0;
  return [mix(a[0],b[0],q),mix(a[1],b[1],q)];
}
export const Pulse=({route,p,visible=1,kind='data'}:{route:P2[];p:number;visible?:number;kind?:'data'|'form'|'texture'})=>{
  if(visible<.003)return null;
  const [x,y]=pointOnPath(route,p);
  return <g opacity={visible}>
    <path d={K.pathOf(route)} fill="none" stroke={C.inkSoft} strokeWidth="2.6" opacity=".8" strokeDasharray="5 6"/>
    <g transform={`translate(${x} ${y})`}>
      <rect x="-24" y="-17" width="48" height="34" rx="6" fill={kind==='data'?C.accent:C.fillLight} stroke={kind==='data'?C.ink:C.accent} strokeWidth="3"/>
      {kind==='form'&&<path d="M-14 8l9-16 20 16z" fill="none" stroke={C.ink} strokeWidth="2.8"/>}
      {kind==='texture'&&<path d="M-13-8h8v8h-8zm9 8h8v8h-8zm9-8h8v8H5z" fill={C.inkSoft}/>}
      {kind==='data'&&<path d="M-13-4h22m-22 8h16" stroke={C.fillLight} strokeWidth="2.7" strokeLinecap="round"/>}
    </g>
  </g>;
};
export const TrackBox=({x=focus.col*DX,y=focus.row*DY,w=DX*3,h=DY*3,stroke=4}:{x?:number;y?:number;w?:number;h?:number;stroke?:number})=><g>
  <rect x={x} y={y} width={w} height={h} rx="3" fill="none" stroke={C.bg} strokeWidth={stroke+2.5}/>
  <rect x={x} y={y} width={w} height={h} rx="3" fill="none" stroke={C.accent} strokeWidth={stroke}/>
</g>;

export const Hook=({t}:{t:number})=>{
  const chunks=tween(t,.06,1.6)*(1-tween(t,2.7,3.8));
  const size=mix(.92,1.30,tween(t,.18,2.9));
  const dx=540-(focus.col+1.5)*DX*size,dy=954-(focus.row+4.0)*DY*size;
  return <>
    <defs><clipPath id="event-hook-crop"><rect x="45" y="540" width="990" height="805" rx="27"/></clipPath></defs>
    {shadow(540,1259,450,86)}
    <g clipPath="url(#event-hook-crop)">
      <g transform={`translate(${dx} ${dy}) scale(${size})`}>
        <WorldFrame id="event-hook" quiet/>
        {chunks>.001&&<g opacity={chunks}>
          <rect width={WORLD_W} height={WORLD_H} fill={C.bg} opacity=".81" rx="14"/>
          {QUIET_CELLS.filter(c=>c.row%2===0&&c.col%2===0).map(c=>{
            const step=tween(chunks,0,.92),q=Math.sin(c.i*35.21);
            return <rect key={c.i} x={c.x+q*19*step+1.3} y={c.y+Math.cos(c.i)*22*step+1.3} width={DX*2-3} height={DY*2-3} fill={c.color} opacity=".8"/>;
          })}
          {track.map(c=><rect key={c.i} x={c.x+1} y={c.y+1} width={DX-2} height={DY-2}
            fill={tint(C.inkSoft,c.color,tween(t,.85,1.82))} stroke={C.fillLight} strokeWidth="1.6"/>)}
        </g>}
        <TrackBox/>
      </g>
    </g>
    <Lead from={[544,909]} to={[790,1435]} label="Те же девять клеток" alpha={tween(t,2.4,3.1)*(1-tween(t,3.9,4.2))}/>
  </>;
};

export const BoardBeat=({t}:{t:number})=>{
  const assemble=fit(BP,[...AX(0,BP_SIZE),[47,30,13]], [539,1004],[949,724]);
  const slotStart=assemble.f(SLOT),closer=anchor(BP,SLOT,[545,1118],assemble.s*1.6);
  const approach=tween(t,7.2,8.95);
  const v=anchor(BP,SLOT,[mix(slotStart[0],545,approach),mix(slotStart[1],1118,approach)],mix(assemble.s,closer.s,approach));
  const f=v.f;
  const route=([CPU_OUT,[102,64,2.1],[125,89,2.12],[125,114,2.13],[122,122.4,4.6]] as Point3[]).map(f);
  return <>
    <defs><clipPath id="event-board-crop"><rect x="42" y="488" width="996" height="998" rx="29"/></clipPath></defs>
    {shadow(540,1355,462,94)}
    <g clipPath="url(#event-board-crop)">
      <Kit transform={v.tr} svg={BOARD_SVG}/>
      <Pulse route={route} p={tween(t,4.75,7.08)} visible={tween(t,4.35,4.9)*(1-tween(t,7.0,7.33))}/>
      <Outline p={f(SLOT)} size={mix(15,35,tween(t,7.14,8.1))} glow={tween(t,6.83,7.37)}/>
    </g>
    <Lead from={f(CPU_ORIGIN)} to={[258,638]} label="Процессор" alpha={1-approach}/>
    <Lead from={f(SLOT)} to={[771,1455]} label="Слот PCIe" alpha={tween(t,6.6,7.32)}/>
  </>;
};

export const CaseBeat=({t}:{t:number})=>{
  const open=tween(t,9.25,10.99), close=tween(t,13.43,14.06);
  const base=fit(PROJ,[...AX(0,[177,77]),[0,0,23]], [539,1026],[937,800]);
  const v=anchor(PROJ,[85,31,9],[540,1024],base.s);
  const vd=anchor(PROJ,[64,37,8],[534,1020],base.s*mix(1.48,1.8,tween(t,11.4,15.95)));
  const section=t>=11.4&&t<13.75;
  const memory=t>=13.75;
  const path=(p:Point3[])=>p.map(vd.f);
  const form=path([VRAM,[91,54,10],[80,48,13],DIE]);
  const tex=path([VRAM,[94,43,10],[78,38,12],DIE]);
  const ep=tween(t,13.95,14.90),mp=tween(t,15.0,16.0);
  const a=tween(t,13.80,14.10)*(1-tween(t,14.85,15.02));
  const b=tween(t,14.97,15.19)*(1-tween(t,15.96,16.30));
  const flash=Math.max(tween(t,14.85,15.08)*(1-tween(t,15.22,15.4)),tween(t,15.96,16.16));
  return <>
    <defs><clipPath id="event-case-crop"><rect x="44" y="485" width="992" height="952" rx="30"/></clipPath></defs>
    {shadow(544,1295,421,82)}
    <g clipPath="url(#event-case-crop)">
      {!section&&!memory&&<>
        <Kit transform={v.tr} svg={CARD.svg({cooler:open*.59},{hide:n=>coverPart(n)||platedPad(n)})}/>
        <Kit transform={v.tr} svg={CARD.svg({cover:open*.84},{hide:n=>!coverPart(n)})}/>
        <Kit transform={v.tr} svg={GPU_PADS}/>
        <Outline p={v.f([57.988,76.8,5.33])} size={26} glow={1-tween(t,9.21,9.83)}/>
      </>}
      {section&&<Kit transform={vd.tr} svg={SECTION}/>}
      {memory&&<>
        <Kit transform={vd.tr} svg={GPU_BOARD}/>
        <Lead from={vd.f(VRAM)} to={[780,1368]} label="Видеопамять"/>
        <Pulse route={form} p={ep} visible={a} kind="form"/>
        <Pulse route={tex} p={mp} visible={b} kind="texture"/>
        <Outline p={vd.f(DIE)} size={19+11*flash} glow={flash}/>
      </>}
    </g>
    {!section&&!memory&&<Lead from={v.f([22,47-14*.84*open,23.7+38*.84*open])} to={[249,665]} label="Кожух" alpha={open}/>}
    {section&&<>
      <Lead from={vd.f([65.4,CUT_Y,7.55])} to={[291,1411]} label="Кристалл"/>
      <Lead from={vd.f([83,CUT_Y,9.95])} to={[779,1296]} label="Теплоотвод" alpha={tween(t,11.7,12.12)*(1-.25*close)}/>
    </>}
    {memory&&<g opacity={a}><Tag x={540} y={1419}>Форма</Tag></g>}
    {memory&&<g opacity={b}><Tag x={540} y={1419}>Текстура</Tag></g>}
  </>;
};

const LEFT=245,TOP=3*DY,G=2.04,GX=66,GY=656;
const F=(x:number,y:number):P2=>[GX+(x-LEFT)*G,GY+(y-TOP)*G];
const gW=18*DX*G,gH=13*DY*G;
const loc=F(focus.col*DX,focus.row*DY);
const gridTrack=<TrackBox x={loc[0]} y={loc[1]} w={DX*3*G} h={DY*3*G} stroke={5.5}/>;
const fullFace=face.p.map(([x,y])=>F(x,y));
const pathOf=(points:P2[])=>K.pathOf(points,true);
const isTrack=(c:{col:number;row:number})=>c.col>=focus.col&&c.col<focus.col+3&&c.row>=focus.row&&c.row<focus.row+3;
const cap=(c:(typeof STAGE_GRID)[number])=>isCovered(c.x+DX/2,c.y+DY/2);

const TickGrid=({visible=1}:{visible?:number})=><g opacity={visible}>
  <rect x={GX} y={GY} width={gW} height={gH} rx="17" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="2"/>
  {STAGE_GRID.map(c=>{const [x,y]=F(c.x,c.y);return <rect key={c.i} x={x} y={y} width={DX*G} height={DY*G}
    fill="none" stroke={C.inkSoft} opacity=".27" strokeWidth="1.1"/>;})}
</g>;

export const GeometryBeat=({t}:{t:number})=>{
  const guide=tween(t,18.8,20.56);
  const a=tween(t,16.54,18.4);
  const lift=1-guide;
  const wire=tween(t,17.0,18.15);
  const move=fullFace.map(([x,y],i):P2=>[mix(x,(x-535)*.91+535+15*i,lift),y-145*lift]);
  const fly=pathOf(move), settled=guide>.997;
  const intoGrid=tween(t,19.12,20.62);
  const covered=STAGE_GRID.filter(cap);
  const [colX,rowY]=F((focus.col+1.5)*DX,(focus.row+1.5)*DY);
  return <>
    {shadow(540,1278,441,87)}
    {a<.995&&<g opacity={1-a} transform="translate(86 653) scale(.91)"><WorldFrame id="event-geometry" quiet wire={wire}/></g>}
    <TickGrid visible={intoGrid}/>
    <g opacity={a}>
      <path d={fly} fill={C.wallLeft} stroke={C.ink} strokeWidth="5.8" opacity={1-.34*guide} strokeLinejoin="round"/>
      {!settled&&<path d={`M${move[0][0]} ${move[0][1]}L${move[0][0]} ${move[0][1]+11}L${move[2][0]} ${move[2][1]+11}L${move[2][0]} ${move[2][1]}Z`}
        fill={C.inkSoft} opacity=".56"/>}
      {move.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={mix(7,4.2,guide)} fill={C.ink} opacity={1-.25*guide}/>)}
    </g>
    {settled&&covered.map((c,i)=>{
      const [x,y]=F(c.x,c.y),q=tween(t,20.45+i*.034,21.21+i*.034);
      return <g key={c.i} opacity={q}>
        <rect x={x+2.6} y={y+2.6} width={DX*G-5.2} height={DY*G-5.2} fill={isTrack(c)?C.fillDark:C.wallLeft} opacity=".93"/>
        <circle cx={x+DX*G*.5} cy={y+DY*G*.5} r={isTrack(c)?3.3:2.1} fill={C.inkSoft}/>
      </g>;
    })}
    {settled&&<g opacity={tween(t,22.72,23.36)}>
      {gridTrack}
      <Lead from={[colX,rowY+77]} to={[703,1438]} label="Центры внутри грани"/>
    </g>}
  </>;
};

const pGeom=(a:number)=>{
  const rotate=([x,y,z]:Point3):Point3=>[x*Math.cos(a)-z*Math.sin(a),y,43+x*Math.sin(a)+z*Math.cos(a)];
  const bottom:Point3[]=[[-48,37,0],[48,37,0],[0,-19,0]].map(v=>rotate(v as Point3));
  const top:Point3[]=[[-48,37,3],[48,37,3],[0,-19,3]].map(v=>rotate(v as Point3));
  return {bottom,top};
};
export const facetPose=pGeom;
const Swatch=({v,x,y}:{v:number;x:number;y:number})=><g transform={`translate(${x} ${y})`}>
  <rect x="-7" y="-7" width="158" height="158" rx="8" fill={C.bg} stroke={C.inkSoft} strokeWidth="2.7"/>
  {track.map(c=><rect key={c.i} x={(c.col-focus.col)*48+1} y={(c.row-focus.row)*48+1} width="46" height="46"
    fill={tint(C.inkSoft,c.color,v)} stroke={C.fillLight} strokeWidth="1.7"/>)}
</g>;

export const LightBeat=({t,vertical=false}:{t:number;vertical?:boolean})=>{
  const view=fit(LP,[[-77,-41,0],[77,71,0],[-77,-41,63],[77,71,63]],[535,vertical?862:1012],[904,660]);
  const f=view.f,pose=pGeom(tilt(t)),v=lightAt(t);
  const sides=[0,1,2].map((i)=>({i,pts:[pose.bottom[i],pose.bottom[(i+1)%3],pose.top[(i+1)%3],pose.top[i]]}));
  const parts=[...sides.map(o=>({pts:o.pts,color:[C.inkSoft,C.fillDark,C.floor,C.plateDark][o.i]})),{pts:pose.top,color:tint(C.inkSoft,targetColor,v)}];
  const order=parts.sort((a,b)=>a.pts.reduce((x,p)=>x+K.depthOf(p,LP),0)-b.pts.reduce((x,p)=>x+K.depthOf(p,LP),0));
  const lightFrom=f([56,-23,108]),hit=f([9,7,48]),on=tween(t,26.26,27);
  const tick=tween(t,29.3,31.0);
  return <>
    {shadow(544,vertical?1144:1293,434,88)}
    <Kit transform={view.tr} svg={OPTICAL_SVG}/>
    <path d={K.pathOf([f([0,-19,43]),f([0,44,43])])} stroke={C.ink} strokeWidth="12" strokeLinecap="round"/>
    {order.map(({pts,color},i)=><path key={i} d={pathOf(pts.map(f))} fill={color} stroke={C.ink} strokeWidth="3.1" strokeLinejoin="round"/>)}
    <circle cx={f([0,42,43])[0]} cy={f([0,42,43])[1]} r="10.5" fill={C.fillLight} stroke={C.ink} strokeWidth="4"/>
    <g opacity={on}>
      <path d={pathOf([lightFrom,[lightFrom[0]+34,lightFrom[1]+13],hit,[hit[0]-37,hit[1]-12]])}
        fill="url(#event-light)"/>
      <path d={K.pathOf([[lightFrom[0]+8,lightFrom[1]+7],hit])} fill="none" stroke={C.inkSoft} strokeWidth="2.6" strokeDasharray="8 8"/>
      <Lead from={[lightFrom[0]+11,lightFrom[1]+3]} to={[840,vertical?493:618]} label="Свет в сцене"/>
    </g>
    <g transform={vertical?"translate(0 96)":undefined} opacity={tween(t,27.05,27.6)}>
      <Tag x={239} y={1386}>Слабее</Tag>
      <Tag x={840} y={1386}>С учётом света</Tag>
      <Swatch x={167} y={1422} v={lightAt(26)}/>
      <Swatch x={768} y={1422} v={v}/>
      <path d="M383 1495h313m-22-17 22 17-22 17" stroke={C.inkSoft} strokeWidth="3.4" strokeLinecap="round" fill="none"/>
      <circle cx={mix(394,680,tick)} cy="1495" r="7" fill={C.accent} stroke={C.fillLight} strokeWidth="2.6"/>
    </g>
  </>;
};

export const ParallelBeat=({t}:{t:number})=>{
  const q=tween(t,35.2,39.7);
  const start=[{x:12,y:9},{x:20,y:10},{x:16,y:4}];
  const row=STAGE_GRID.filter(cap);
  const state=(c:(typeof STAGE_GRID)[number])=> {
    if(isTrack(c))return 1;
    const d=Math.min(...start.map(p=>Math.hypot(p.x-c.col,p.y-c.row)));
    return tween(q,d*.09+.06,d*.1+.28);
  };
  return <>
    {shadow(540,1270,444,91)}
    <TickGrid/>
    <path d={pathOf(fullFace)} stroke={C.ink} strokeWidth="4" fill="none"/>
    {row.map(c=>{
      const [x,y]=F(c.x,c.y),s=state(c),edge=s>0&&s<.992;
      return <g key={c.i}>
        <rect x={x+1.8} y={y+1.8} width={DX*G-3.6} height={DY*G-3.6} fill={tint(C.wallLeft,c.color,s)}
          stroke={C.inkSoft} strokeWidth={edge?1.9:.65}/>
        {edge&&<path d={`M${x+8} ${y+DY*G-8}h${(DX*G-16)*s}`} stroke={C.ink} strokeWidth="2.4"/>}
      </g>;
    })}
    {gridTrack}
    <Tag x={540} y={1433}>{t<37.5?'Несколько участков одновременно':'Теперь собираем их вместе'}</Tag>
  </>;
};

export const RasterTile=({progress,id}:{progress:number;id:string})=><g>
  <defs><clipPath id={`event-raster-${id}`}><rect width={WORLD_W} height={WORLD_H} rx="14"/></clipPath></defs>
  <g clipPath={`url(#event-raster-${id})`}>
    <rect width={WORLD_W} height={WORLD_H} fill={C.fillLight}/>
    {QUIET_CELLS.map(c=>{
      const d=Math.hypot(c.col-focus.col,c.row-focus.row);
      const q=progress>=.997?1:isTrack(c)?1:tween(progress,d/63,d/63+.23);
      return q>.001?<rect key={c.i} x={c.x+.39} y={c.y+.39} width={DX-.78} height={DY-.78} fill={c.color} opacity={q}/>:null;
    })}
    <TrackBox/>
  </g>
  <rect width={WORLD_W} height={WORLD_H} rx="14" fill="none" stroke={C.ink} strokeWidth="4"/>
</g>;

export const monitorMount=(pts:P2[])=>{
  const a=pts[0],x=pts[1],y=pts[2];
  return `matrix(${(x[0]-a[0])/WORLD_W} ${(x[1]-a[1])/WORLD_W} ${(y[0]-a[0])/WORLD_H} ${(y[1]-a[1])/WORLD_H} ${a[0]} ${a[1]})`;
};
export const FinalBeat=({t}:{t:number})=>{
  const fitDP=fit(DP,[[0,78,50],[178,91.8,152],[178,91.8,50],[0,78,152],[47,97,0],[133,97,0]], [540,1020],[1001,908]);
  const p=tween(t,43.32,45.07),q=tween(t,40.70,43.36);
  const screen=[PANEL_TOP,PANEL_RIGHT,PANEL_BOTTOM].map(fitDP.f);
  const board:P2[]=[[68,657],[1012,657],[68,1261]];
  const mount=monitorMount(screen.map(([x,y],i):P2=>[mix(board[i][0],x,p),mix(board[i][1],y,p)]));
  const dissolve=tween(t,43.95,45.2),pan=tween(t,47.87,49.19);
  const tr=panTransform(pan);
  return <>
    {shadow(547,1349,453,90)}
    <Kit transform={fitDP.tr} svg={MONITOR_SVG} opacity={p}/>
    <g transform={mount}>
      {dissolve<.999&&<g opacity={1-dissolve}><RasterTile progress={q} id="buffer"/></g>}
      {dissolve>.001&&<g opacity={dissolve}>
        <WorldFrame id="event-screen" quiet pan={pan} border={false}/>
        <g transform={`translate(${tr.x} ${tr.y}) scale(${tr.s})`} opacity={1-.42*pan}><TrackBox/></g>
      </g>}
    </g>
    <g opacity={(1-tween(t,43.0,43.63))*tween(t,40.95,41.4)}><Tag x={540} y={1410}>Буфер кадра</Tag></g>
  </>;
};
