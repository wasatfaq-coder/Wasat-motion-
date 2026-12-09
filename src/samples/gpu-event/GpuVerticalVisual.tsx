import {Kit} from '../../lib/anatomy';
import {K,Point3} from '../../lib/assembly';
import {COLORS as C} from '../../theme/tokens';
import {DX,DY,WorldFrame,QUIET_CELLS,panTransform,tint} from '../gpu-feature/FrameWorld';
import {DIE, VRAM, CUT_Y, PROJ, foundersAssembly, sectionSvg, coverPart, platedPad, pcbPadFace} from '../gpu-fe/Founders.parts';
import {BOARD,BP,BP_SIZE,CPU_ORIGIN,CPU_OUT,SLOT,DISPLAY,DP,PANEL_TOP,PANEL_RIGHT,PANEL_BOTTOM} from './GpuBench.parts';
import {STAGE_GRID,face,focus,track,tween,mix,isCovered,lightAt} from './GpuEventStory';
import {fit,anchor,Tag,Lead,Pulse,Outline,TrackBox,RasterTile,monitorMount,LightBeat} from './GpuEventVisual';
import {handoffTileState} from './GpuCausalHandoff';

type P=[number,number];
const hit=(c:(typeof STAGE_GRID)[number])=>isCovered(c.x+DX/2,c.y+DY/2);
const marked=(c:{col:number;row:number})=>c.col>=focus.col&&c.col<focus.col+3&&c.row>=focus.row&&c.row<focus.row+3;
const note=(x:number,y:number,text:string,alpha=1)=><g opacity={alpha}><Tag x={x} y={y}>{text}</Tag></g>;
const halo=(x:number,y:number,rx:number,ry:number)=><ellipse cx={x} cy={y} rx={rx} ry={ry} fill="url(#event-ground)"/>;
const path=(a:P[],closed=false)=>K.pathOf(a,closed);
const trackWorld=[(focus.col+1.5)*DX,(focus.row+1.5)*DY] as const;
const TrackCells=({x,y,side,brightness=1,opacity=1,active=true}:{x:number;y:number;side:number;brightness?:number;opacity?:number;active?:boolean})=><g opacity={opacity}>
  <rect x={x-8} y={y-8} width={side*3+16} height={side*3+16} rx="14" fill={C.bg} stroke={C.inkSoft} strokeWidth="2.8"/>
  {track.map(c=><rect key={c.i} x={x+(c.col-focus.col)*side+1} y={y+(c.row-focus.row)*side+1}
    width={side-2} height={side-2} rx="3" fill={tint(C.inkSoft,c.color,brightness)} stroke={C.inkSoft} strokeOpacity=".53" strokeWidth="2.5"/>)}
  {active&&<TrackBox x={x} y={y} w={side*3} h={side*3} stroke={6}/>}
</g>;

export const VerticalHook=({t}:{t:number})=>{
  const q=tween(t,.03,1.31), detail=tween(t,1.14,2.77),bright=tween(t,2.34,3.8);
  const x=89,y=mix(370,337,q),s=.90;
  const p:P=[x+trackWorld[0]*s,y+trackWorld[1]*s];
  const preview=tween(t,.33,1.57),side=mix(49,122,detail),at=[540-side*1.5,mix(1055,1250,detail)] as const;
  return <>
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <WorldFrame id="vert-intro" quiet/>
      {q>.003&&<g opacity={q*.86*(1-.44*detail)}>
        {QUIET_CELLS.filter(c=>c.row%2===0&&c.col%2===0).map(c=><rect key={c.i} x={c.x+1} y={c.y+1}
          width={DX*2-2} height={DY*2-2} fill={c.color}/>)}
      </g>}
      <TrackBox/>
    </g>
    <g opacity={preview}>
      <path d={path([[p[0],p[1]+35],[p[0]+45,1040],[540,at[1]-12]])}
        stroke={C.inkSoft} strokeDasharray="9 10" strokeWidth="3.5" fill="none" opacity=".8"/>
      {halo(540,at[1]+3*side+5,side*1.72,31)}
      <TrackCells x={at[0]} y={at[1]} side={side} brightness={mix(.42,1,bright)}/>
      {note(540,at[1]+3*side+72,'Те же девять пикселей',detail)}
    </g>
  </>;
};

const board=BOARD.svg();
const slotOnly=BOARD.svg({},{hide:n=>!n.startsWith('motherboard.pcie-')});
const bfit=fit(BP,[[0,0,0],[BP_SIZE[0],0,0],[0,BP_SIZE[1],0],[...BP_SIZE,0],[66,51,13]], [538,690],[925,621]);
const slit=fit(BP,[[46,115,3.6],[179,115,3.6],[46,130,8.5],[179,130,8.5]], [538,1375],[901,482]);
const bpath=([CPU_OUT,[102,64,2.1],[125,89,2.12],[125,114,2.13],[122,122.4,4.6]] as Point3[]).map(bfit.f);
const slotPins=[79.9,95.9,111.9,127.9,143.9,159.9].map(x=>slit.f([x,122.4,4.5]));
const slotLink=bfit.f(SLOT);
export const VerticalBoard=({t}:{t:number})=>{
  const source=tween(t,4.4,4.86),flow=tween(t,4.83,6.99),land=tween(t,6.9,7.44);
  const trigger=tween(t,7.27,8.78),big=slit.f(SLOT);
  return <>
    {halo(540,895,429,62)}
    <Kit transform={bfit.tr} svg={board}/>
    <Lead from={bfit.f(CPU_ORIGIN)} to={[302,399]} label="Процессор" alpha={1-.58*land}/>
    <Pulse route={bpath} p={flow} visible={source*(1-tween(t,6.9,7.34))}/>
    <Outline p={slotLink} size={16+18*land} glow={land}/>
    {land>.002&&<g opacity={land}>
      <path d={path([slotLink,[slotLink[0]+34,1070],[big[0],big[1]-51]])}
        stroke={C.inkSoft} strokeWidth="3.8" strokeDasharray="7 9" opacity=".76" fill="none"/>
      {halo(540,1500,427,61)}
      <Kit transform={slit.tr} svg={slotOnly}/>
      {slotPins.map(([x,y],j)=>{
        const glow=tween(trigger,j*.11,j*.11+.23);
        return <g key={j} opacity={glow}><circle cx={x} cy={y} r={8+3*glow} fill={C.accent} stroke={C.fillLight} strokeWidth="3"/></g>;
      })}
      <Lead from={big} to={[691,1656]} label="Контакты PCIe"/>
    </g>}
  </>;
};

const CARD=foundersAssembly();
const pads=pcbPadFace(),section=sectionSvg();
const naked=CARD.svg({},{hide:n=>coverPart(n)||platedPad(n)||/founders\.(?:vapor|thermal|sink|fan-)/.test(n)});
const rawFit=fit(PROJ,[[0,0,0],[174,0,0],[0,77,0],[174,77,0],[80,40,26]], [541,722],[900,642]);
const caseUpper=anchor(PROJ,[86,35,11],[540,744],rawFit.s*.96);
const casePins=anchor(PROJ,[55.5,73.2,5.3],[552,1380],rawFit.s*2.35);
const cutLower=anchor(PROJ,[72,CUT_Y,9],[538,1350],rawFit.s*2.4);
const memoryLower=anchor(PROJ,[72,45,7],[538,1350],rawFit.s*2.61);
const connectorOnly=CARD.svg({},{hide:n=>!/founders\.(?:edge-contact-|slot-contact-|pcb|backplate)/.test(n)});
const caseChip=caseUpper.f(DIE);
export const VerticalCase=({t,causal=false}:{t:number;causal?:boolean})=>{
  const open=tween(t,9.24,11.31), reveal=tween(t,11.4,11.81), toMem=tween(t,13.55,14.04);
  const form:StampedTransfer={move:tween(t,14.04,14.87),alpha:tween(t,13.94,14.17)*(1-tween(t,14.83,15.10))};
  const tex:StampedTransfer={move:tween(t,15.13,15.99),alpha:tween(t,15.02,15.33)*(1-tween(t,16.0,16.30))};
  const modelExit=tween(t,13.84,14.22);
  return <>
    {halo(535,929,431,63)}
    <Kit transform={caseUpper.tr} svg={CARD.svg({cooler:open*.64},{hide:n=>coverPart(n)||platedPad(n)})} opacity={1-modelExit}/>
    <Kit transform={caseUpper.tr} svg={CARD.svg({cover:open*.87},{hide:n=>!coverPart(n)})} opacity={1-modelExit}/>
    <Kit transform={caseUpper.tr} svg={pads} opacity={1-modelExit}/>
    {open>.002&&<Lead from={caseUpper.f([22,47-14*.87*open,23.7+38*.87*open])} to={[232,523]} label="Кожух" alpha={open*(1-modelExit)}/>}
    <g opacity={modelExit}>
      <PatchPacket kind="form" showGlyph={!causal} x={337} y={626} p={form.move} visible={(.44+.56*form.alpha)*(causal?1-tween(t,14.67,15.36):1)}/>
      <PatchPacket kind="texture" x={741} y={626} p={tex.move} visible={(.44+.56*tex.alpha)*(causal?1-tween(t,15.48,15.96):1)}/>
      {note(337,848,'Геометрия',causal?1-tween(t,15.20,15.61):1)}{note(741,848,'Текстура',causal?1-tween(t,15.48,15.96):1)}
    </g>
    <defs><clipPath id="vertical-macro"><rect x="54" y="1067" width="972" height="574" rx="26"/></clipPath></defs>
    <g opacity={1-reveal}>
      <path d={path([caseUpper.f([57,77,5.4]),[482,1052],[552,1260]])} fill="none" stroke={C.inkSoft} strokeWidth="3.3" strokeDasharray="8 8" opacity=".65"/>
      <g clipPath="url(#vertical-macro)">
        <Kit transform={casePins.tr} svg={connectorOnly}/>
        <Kit transform={casePins.tr} svg={pads}/>
      </g>
      <Outline p={casePins.f([56,76.8,5.33])} size={25} glow={1-tween(t,9.28,10.43)}/>
    </g>
    {reveal>.001&&<g opacity={reveal}>
      <path opacity={1-toMem} d={path([caseChip,[caseChip[0],1064],cutLower.f([65.4,CUT_Y,7.55])])}
        stroke={C.inkSoft} strokeWidth="3.6" strokeDasharray="7 8" fill="none"/>
      <g clipPath="url(#vertical-macro)">
        <Kit transform={cutLower.tr} svg={section} opacity={1-toMem}/>
        <Kit transform={memoryLower.tr} svg={naked} opacity={toMem}/>
      </g>
      <Lead from={cutLower.f([65.4,CUT_Y,7.55])} to={[328,1664]} label="Кристалл" alpha={1-toMem}/>
      <Lead from={cutLower.f([83,CUT_Y,9.95])} to={[778,1112]} label="Теплоотвод" alpha={1-toMem}/>
      <Lead from={memoryLower.f(VRAM)} to={[791,causal?1712:1665]} label="Чипы памяти" alpha={toMem}/>
      <Pulse route={([VRAM,[91,54,10],[80,48,13],DIE] as Point3[]).map(memoryLower.f)} p={form.move} visible={form.alpha} kind="form"/>
      <Pulse route={([VRAM,[94,43,10],[78,38,12],DIE] as Point3[]).map(memoryLower.f)} p={tex.move} visible={tex.alpha} kind="texture"/>
      <Outline p={memoryLower.f(DIE)} size={21} glow={tween(t,15.90,16.14)}/>
    </g>}
  </>;
};
type StampedTransfer={move:number;alpha:number};
const PatchPacket=({kind,x,y,p,visible,showGlyph=true}:{kind:'form'|'texture';x:number;y:number;p:number;visible:number;showGlyph?:boolean})=><g opacity={visible} transform={`translate(${x} ${y+42*p})`}>
  <rect x="-84" y="-77" width="168" height="154" rx="18" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3.5" />
  {kind==='form'?(showGlyph?<>
    <path d="M-54 42L7-52L55 43zM-16-16l44 23m-51 8l61 1M-54 42L28 7L55 43" fill="none" stroke={C.ink} strokeWidth="3.2"/>
    {[[-54,42],[7,-52],[55,43],[28,7]].map(([u,v],i)=><circle key={i} cx={u} cy={v} r="5" fill={C.inkSoft}/>)}
  </>:null):Array.from({length:25},(_,i)=><rect key={i} x={-60+i%5*24} y={-59+Math.floor(i/5)*23} width="23" height="22"
    fill={[C.inkSoft,C.wallLeft,C.fillDark,C.floor][(i+Math.floor(i/5)*2)%4]}/>)}
</g>;

const rasterFit=(GX:number,GY:number,G:number)=>{
  const left=10*DX,top=3*DY;
  const f=(x:number,y:number):P=>[GX+(x-left)*G,GY+(y-top)*G];
  return {x:GX,y:GY,g:G,w:18*DX*G,h:13*DY*G,f};
};
type Grid=ReturnType<typeof rasterFit>;
const gridskin=(v:Grid,opacity=1)=><g opacity={opacity}>
  <rect x={v.x} y={v.y} width={v.w} height={v.h} rx="17" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="2.8"/>
  {STAGE_GRID.map(c=>{const [x,y]=v.f(c.x,c.y);return <rect key={c.i} x={x} y={y} width={DX*v.g} height={DY*v.g}
    fill="none" stroke={C.inkSoft} opacity=".28" strokeWidth="1.15"/>;})}
</g>;
const inGrid=(v:Grid,scale=5)=>{const [x,y]=v.f(focus.col*DX,focus.row*DY);
  return <TrackBox x={x} y={y} w={DX*3*v.g} h={DY*3*v.g} stroke={scale}/>;
};
const tilePlate=rasterFit(69,918,2.085);
const rawTriangle=face.p.map(([x,y])=>tilePlate.f(x,y));
const covered=STAGE_GRID.filter(hit);
export const VerticalGeometry=({t,causal=false}:{t:number;causal?:boolean})=>{
  const payoff=causal?handoffTileState(t):null;
  const backdrop=1-tween(t,16.79,18.43),drop=tween(t,18.65,21.08),raise=1-drop,appear=tween(t,17.74,18.73);
  const pts=rawTriangle.map(([x,y]):P=>[mix(x,(x-540)*.81+540,raise),y-488*raise]);
  const boundary=tween(t,20.78,21.25),sceneTake=tween(t,21.2,24.01);
  const [u,v]=tilePlate.f(trackWorld[0],trackWorld[1]);
  return <>
    {backdrop>.002&&<g opacity={backdrop} transform="translate(125 377) scale(.83)"><WorldFrame id="vert-geometry" quiet wire={appear}/></g>}
    {gridskin(tilePlate,appear)}
    <g opacity={causal?tween(t,21.08,21.62):tween(t,16.95,18.10)}>
      <path d={path(pts,true)} fill={C.wallLeft} fillOpacity={1-.43*boundary} stroke={C.ink} strokeWidth="5.3" strokeLinejoin="round"/>
      <path opacity={raise} d={path([pts[0],[pts[0][0],pts[0][1]+14],[pts[2][0],pts[2][1]+14],pts[2]],true)} fill={C.inkSoft} stroke={C.ink} strokeWidth="2.1"/>
      {pts.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={7-2.5*boundary} fill={C.ink}/>)}
    </g>
    {covered.map((c,i)=>{
      const [x,y]=tilePlate.f(c.x,c.y),p=tween(sceneTake,i/covered.length*.64,i/covered.length*.64+.25);
      return <g opacity={marked(c)&&payoff?payoff.progress:p} key={c.i}>
        <rect x={x+2.3} y={y+2.3} width={DX*tilePlate.g-4.6} height={DY*tilePlate.g-4.6}
          fill={marked(c)?(payoff?tint(C.fillLight,C.accent,.39):C.fillDark):C.wallLeft} opacity=".86"/>
        <circle cx={x+DX*tilePlate.g/2} cy={y+DY*tilePlate.g/2} r={marked(c)?3.65:2.4} fill={C.inkSoft}/>
      </g>;
    })}
    {!causal&&note(540,494,'Одна грань горы',tween(t,17.93,18.32)*(1-tween(t,19.65,20.25)))}
    <g opacity={causal?(payoff?.phase==='end'||payoff?.phase==='result'?tween(t,22.12,22.46):0):tween(t,22.64,23.20)}>{inGrid(tilePlate)}
      <Lead from={[u,v+26]} to={[766,1701]} label="Центры внутри грани"/>
    </g>
  </>;
};

export const VerticalLight=({t}:{t:number})=><LightBeat t={t} vertical/>;

const upperGrid=rasterFit(119,430,1.87);
const lowX=108,lowY=1175,lowSide=96;
const writeCells=QUIET_CELLS.filter(c=>c.col>=focus.col-3&&c.col<focus.col+6&&c.row>=focus.row&&c.row<focus.row+3);
export const VerticalParallel=({t}:{t:number})=>{
  const p=tween(t,34.49,38.17),emit=tween(t,36.98,39.88);
  const row=covered;
  const starts=[[12,9],[20,10],[16,5]];
  const start=(col:number,row:number)=>Math.min(...starts.map(([x,y])=>Math.hypot(x-col,y-row)))*.082+.08;
  const up=(c:(typeof STAGE_GRID)[number])=>marked(c)?1:tween(p,start(c.col,c.row),start(c.col,c.row)+.26);
  const pos=upperGrid.f(trackWorld[0],trackWorld[1]);
  return <>
    {gridskin(upperGrid)}
    <path d={path(face.p.map(([x,y])=>upperGrid.f(x,y)),true)} fill="none" stroke={C.ink} strokeWidth="4.3"/>
    {row.map(c=>{
      const [x,y]=upperGrid.f(c.x,c.y),v=up(c);
      return <g key={c.i}>
        <rect x={x+2} y={y+2} width={DX*upperGrid.g-4} height={DY*upperGrid.g-4} fill={tint(C.wallLeft,c.color,v)} stroke={C.inkSoft} strokeWidth=".85"/>
        {v>.003&&v<.993&&<path d={`M${x+6} ${y+DY*upperGrid.g-7}h${(DX*upperGrid.g-12)*v}`} stroke={C.ink} strokeWidth="2.2" fill="none"/>}
      </g>;
    })}
    {inGrid(upperGrid)}
    <g opacity={tween(t,35.42,36.33)}>
      <path d={path([pos,[pos[0]+37,1020],[540,lowY-17]])} stroke={C.inkSoft} strokeWidth="3.6" strokeDasharray="7 9" opacity={.48+.38*emit} fill="none"/>
      <rect x={lowX-5} y={lowY-5} width={lowSide*9+10} height={lowSide*3+10} rx="18" fill={C.bg} stroke={C.inkSoft} strokeWidth="3"/>
      {writeCells.map(c=>{
        const x=lowX+(c.col-(focus.col-3))*lowSide,y=lowY+(c.row-focus.row)*lowSide;
        const p=tween(emit,Math.abs(c.col-(focus.col+1))*.13,Math.abs(c.col-(focus.col+1))*.13+.35);
        const tone=tint(C.fillLight,c.color,p);
        return <rect key={c.i} x={x+2} y={y+2} width={lowSide-4} height={lowSide-4} fill={tone}
          stroke={C.inkSoft} strokeOpacity=".37" strokeWidth="1.6"/>;
      })}
      <TrackBox x={lowX+3*lowSide} y={lowY} w={lowSide*3} h={lowSide*3} stroke={5.5}/>
      {note(540,1534,'Готовые пиксели кадра',tween(t,38.2,39.05))}
    </g>
  </>;
};

const display=DISPLAY.svg();
const screenFit=fit(DP,[[0,78,50],[178,91.8,152],[178,91.8,50],[0,78,152],[47,97,0],[133,97,0]], [540,1208],[973,950]);
const screenCorners=[PANEL_TOP,PANEL_RIGHT,PANEL_BOTTOM].map(screenFit.f);
const inputCorners:P[]=[[74,865],[1006,865],[74,1461]];
const pointAt=(c:P[],x:number,y:number):P=>[c[0][0]+(c[1][0]-c[0][0])*x/1000+(c[2][0]-c[0][0])*y/640,
    c[0][1]+(c[1][1]-c[0][1])*x/1000+(c[2][1]-c[0][1])*y/640];
export const VerticalFinal=({t}:{t:number})=>{
  const model=tween(t,43.32,45.07),q=tween(t,41.02,43.74);
  const fade=tween(t,43.91,45.16),pan=tween(t,47.87,49.19);
  const corners=screenCorners.map(([x,y],i):P=>[mix(inputCorners[i][0],x,model),mix(inputCorners[i][1],y,model)]);
  const target=pointAt(corners,trackWorld[0],trackWorld[1]);
  const move=tween(t,40.86,42.22),side=mix(87,36,move);
  const at=[mix(540,target[0],move)-1.5*side,mix(549,target[1],move)-1.5*side] as const;
  const tr=panTransform(pan);
  return <>
    {halo(541,1619,448,76)}
    <Kit transform={screenFit.tr} svg={display} opacity={model}/>
    <g transform={monitorMount(corners)}>
      {fade<.999&&<g opacity={1-fade}><RasterTile progress={q} id="vertical-buffer"/></g>}
      {fade>.001&&<g opacity={fade}>
        <WorldFrame id="vertical-screen" quiet pan={pan} border={false}/>
        <g transform={`translate(${tr.x} ${tr.y}) scale(${tr.s})`} opacity={1-.38*pan}><TrackBox/></g>
      </g>}
    </g>
    <g opacity={1-tween(t,41.91,42.40)}>
      <path d={path([[540,650],[540,803],target])} fill="none" stroke={C.inkSoft} strokeWidth="2.9" strokeDasharray="7 9"/>
      <TrackCells x={at[0]} y={at[1]} side={side} brightness={lightAt(32)}/>
    </g>
    {note(540,387,'Те же девять пикселей',1-tween(t,41.45,42.02))}
    {note(540,502,'Готовый кадр',tween(t,44.08,44.73)*(1-tween(t,47.39,47.74)))}
    {t>=47.7&& <g opacity={tween(t,48.15,48.55)*(1-tween(t,49.32,49.55))}>
      <path d={path([[293,687],[790,687]],false)} stroke={C.inkSoft} strokeWidth="3.7" fill="none"/>
      <path d="M770 674l20 13-20 13" fill="none" stroke={C.inkSoft} strokeWidth="3.7"/>
      <circle cx={mix(295,785,pan)} cy="687" r="13" fill={C.accent} stroke={C.bg} strokeWidth="3"/>
    </g>}
  </>;
};
