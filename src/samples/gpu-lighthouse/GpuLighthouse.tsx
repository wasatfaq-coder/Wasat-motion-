import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import {useCurrentFrame,useVideoConfig} from 'remotion';
import {AnatomyStage,Kit} from '../../lib/anatomy';
import {Point3,K} from '../../lib/assembly';
import {COLORS as C} from '../../theme/tokens';
import {FE_MATERIAL_CSS} from '../../theme/fe-materials';
import {PhoneWitness} from '../../components/AnatomyEvidence';
import {LiveSection,SameEvent,OneVariable,compareOne} from '../../components/AnatomyDemonstration';
import {World,ROOF,CELLS,PINCELLS,PIXEL_ANCHOR,PATCH,DX,DY,COLS as FRAME_COLS,ROWS as FRAME_ROWS,inside,sourceColor,XY} from './LighthouseWorld';
import {DURATION,smooth as e,blend as m,at,cue} from './LighthouseStory';
import {FONT} from '../gpu-feature/FrameArt';
import {tint} from '../gpu-feature/FrameWorld';
import {fit,anchor,Tag,Lead,monitorMount} from '../gpu-event/GpuEventVisual';
import {BOARD,BP,BP_SIZE,CPU_ORIGIN,CPU_OUT,SLOT,DISPLAY,DP,PANEL_TOP,PANEL_RIGHT,PANEL_BOTTOM} from '../gpu-event/GpuBench.parts';
import {DIE,VRAM,CUT_Y,PROJ,foundersAssembly,sectionSvg,coverPart,platedPad,pcbPadFace} from '../gpu-fe/Founders.parts';

type P=[number,number];
const path=(a:readonly XY[],close=false)=>K.pathOf(a.map(([x,y]):P=>[x,y]),close);
const mixPt=(a:XY,b:XY,q:number):P=>[m(a[0],b[0],q),m(a[1],b[1],q)];
const renderShadow=(x:number,y:number,rx:number,ry:number)=><ellipse cx={x} cy={y} rx={rx} ry={ry} fill="url(#lh-shadow)"/>;
const sub=(x:number,y:number,label:string)=><FrontalCaption x={x} y={y} textAnchor="middle" fill={C.inkSoft} fontWeight="680" fontFamily={FONT} fontSize="33">{label}</FrontalCaption>;
const line=(points:readonly XY[],alpha=1)=> <path d={path(points)} stroke={C.inkSoft} strokeWidth="4" strokeDasharray="9 10" opacity={alpha} fill="none" strokeLinecap="round"/>;
const tileOutline=(x:number,y:number,w:number,h:number,opacity=1)=><rect x={x} y={y} width={w} height={h} rx="4" fill="none" stroke={C.accent} strokeWidth="5" opacity={opacity}/>;
const TONE=[C.fillLight,C.wallLeft,C.fillDark,C.inkSoft];
const data=([x,y]:XY,opacity=1,shape:'cmd'|'shape'|'text'='cmd')=><g opacity={opacity} transform={`translate(${x} ${y})`}>
  <rect x="-28" y="-22" width="56" height="44" rx="8" fill={C.accent} stroke={C.bg} strokeWidth="4"/>
  {shape==='cmd'?<path d="M-14 -6h28m-28 12h20" stroke={C.ink} fill="none" strokeWidth="4" strokeLinecap="round"/>:
   shape==='shape'?<path d="M-15 10L0-10L15 10Z" fill="none" stroke={C.ink} strokeWidth="3.1"/>:
    <path d="M-12 -10h9v9h-9zm14 0h9v9h-9zM-12 3h9v9h-9zm14 0h9v9h-9z" fill={C.ink}/>}
</g>;
function pointOn(points:readonly XY[],q:number):P{
 const len=points.slice(1).map(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1]));
 let d=q*len.reduce((a,b)=>a+b,0),i=0;
 while(i<len.length-1&&d>len[i])d-=len[i++];
 return mixPt(points[i],points[i+1],len[i]?d/len[i]:0);
}
const outline=(p:readonly XY[],opacity=1)=><g opacity={opacity}>
  <path d={path(p,true)} fill={C.wallLeft} fillOpacity=".22" stroke={C.bg} strokeWidth="9" strokeLinejoin="round"/>
  <path d={path(p,true)} fill="none" stroke={C.accent} strokeWidth="5.6" strokeLinejoin="round"/>
  {p.map(([x,y],i)=><circle cx={x} cy={y} r="6.8" key={i} fill={C.accent} stroke={C.bg} strokeWidth="2.6"/>)}
</g>;

const monitorSvg=DISPLAY.svg();
const frame=fit(DP,[[0,78,50],[178,91.8,152],[178,91.8,50],[0,78,152],[47,97,0],[133,97,0]], [540,823],[950,867]);
const displayCorners=[PANEL_TOP,PANEL_RIGHT,PANEL_BOTTOM].map(frame.f);
function mapOn(a:readonly XY[],[x,y]:XY):P{
 const u=x/1000,v=y/600;
 return [a[0][0]+(a[1][0]-a[0][0])*u+(a[2][0]-a[0][0])*v,a[0][1]+(a[1][1]-a[0][1])*u+(a[2][1]-a[0][1])*v];
}
const PixelPatch=({x,y,side,light=1,opacity=1,mark=false}:{x:number;y:number;side:number;light?:number;opacity?:number;mark?:boolean})=><g opacity={opacity}>
 {PINCELLS.map(c=>{
  const px=x+(c.col-PATCH.col)*side,py=y+(c.row-PATCH.row)*side;
  return <rect key={c.i} x={px+1} y={py+1} width={side-2} height={side-2} rx="2.7" fill={tint(C.ink, c.fill,light)} stroke={C.inkSoft} strokeWidth="1.8"/>;
 })}
 {mark&&tileOutline(x,y,side*3,side*3)}
</g>;
const pixelFrame=({fill,pan=0}:{fill:number;pan?:number})=><g>
 <rect width="1000" height="600" fill={C.fillLight} rx="13"/>
 {CELLS.map(c=>{
  const wait=(c.col/FRAME_COLS*.53+c.row/FRAME_ROWS*.25);
  const x=e(fill,wait-.09,wait+.19);
  return x>.001?<rect key={c.i} x={c.x} y={c.y} width={DX+.15} height={DY+.15}
    fill={pan>0?sourceColor(c.x+DX/2,c.y+DY/2,pan):c.fill} opacity={x}/>:null;
 })}
 <rect width="1000" height="600" fill="none" stroke={C.inkSoft} strokeWidth="3.1" rx="13"/>
</g>;
const Hook=({t}:{t:number})=>{
 const pan=e(t,.11,1.28)*.06*(1-e(t,1.58,2.18)),zoom=e(t,1.54,2.68),lock=e(t,4.59,5.19);
 const spot=mapOn(displayCorners,PIXEL_ANCHOR),tiles=e(t,2.11,4.39)*(1-.57*lock);
 const scan=e(t,.10,.55);
 return <>
  {renderShadow(545,1178,456,51)}
  <Kit transform={frame.tr} svg={monitorSvg}/>
  <g transform={monitorMount(displayCorners)}>
   <World id="lh-intro" pan={pan} focus={zoom}/>
   {scan<.999&&<g><rect x="0" y={600*scan} width="1000" height={600*(1-scan)} rx="7" fill={C.ink}/><path d={`M0 ${600*scan}h1000`} stroke={C.fillLight} strokeWidth="6"/></g>}
   <g opacity={tiles*.88}>{pixelFrame({fill:1})}</g>
   {tileOutline(PATCH.col*DX,PATCH.row*DY,DX*3,DY*3,zoom)}
  </g>
  <PhoneWitness spec={{id:'lighthouse-start',point:spot,box:{x:309,y:1224,width:461,height:376}}}
    marked={lock>.2} opacity={zoom}>
   {()=> <PixelPatch x={m(462,405,lock)} y={m(1335,1285,lock)} side={m(52,90,lock)} mark={lock>.65}/>}
  </PhoneWitness>
  <g opacity={lock}>{sub(540,1670,'Эти же клетки в конце ролика')}</g>
 </>;
};

const board=BOARD.svg(),pcie=BOARD.svg({},{hide:n=>!n.startsWith('motherboard.pcie-')});
const bfit=fit(BP,[[0,0,0],[BP_SIZE[0],0,0],[0,BP_SIZE[1],0],[...BP_SIZE,0],[66,51,13]], [541,821],[953,667]);
const slit=fit(BP,[[46,115,3.6],[179,115,3.6],[46,130,8.5],[179,130,8.5]], [539,1400],[910,434]);
const slotPoint=slit.f(SLOT),topSlot=bfit.f(SLOT);
const trace=([CPU_OUT,[102,64,2.1],[125,89,2.12],[125,114,2.13],SLOT] as Point3[]).map(bfit.f);
const Command=({t}:{t:number})=>{
 const head=e(t,7.17,7.53),run=e(t,7.36,9.25),peek=e(t,8.46,8.95),transfer=e(t,9.12,9.84);
 return <>
   {renderShadow(543,1010,420,72)}
   <Kit transform={bfit.tr} svg={board}/>
   <Lead from={bfit.f(CPU_ORIGIN)} to={[238,500]} label="Процессор" alpha={1-.58*peek}/>
   {line(trace,head*(1-.55*transfer))}
   {data(pointOn(trace,run),head*(1-transfer))}
   <g opacity={peek}>
     {line([topSlot,[594,1150],slotPoint])}
     <Kit transform={slit.tr} svg={pcie}/>
     <Lead from={slotPoint} to={[644,1649]} label="Разъём PCIe"/>
   </g>
   {data(pointOn([topSlot,[594,1150],slotPoint],transfer),transfer)}
 </>;
};

const card=foundersAssembly(),cardPads=pcbPadFace(),section=sectionSvg();
const cardBoard=card.svg({},{hide:n=>coverPart(n)||platedPad(n)||/founders\.(?:vapor|thermal|sink|fan-)/.test(n)});
const edge=card.svg({},{hide:n=>!/founders\.(?:edge-contact-|slot-contact-|pcb|backplate)/.test(n)});
const native=fit(PROJ,[[0,0,0],[174,0,0],[0,77,0],[174,77,0],[80,40,26]], [540,783],[924,678]);
const wide=anchor(PROJ,[86,35,11],[540,793],native.s*.96);
const cut=anchor(PROJ,DIE,[565,1351],native.s*2.35);
const edgeFit=anchor(PROJ,[57,76,5.4],[546,1345],native.s*2.35);
const chipPoint=cut.f(DIE),memPoint=cut.f(VRAM);
const roofView={x:72,y:583,k:.936};
const ontoRoof=([x,y]:XY):P=>[roofView.x+x*roofView.k,roofView.y+y*roofView.k];
const handoffRoof=ROOF.map(ontoRoof);
const roofCenter=handoffRoof.reduce(([a,b],[x,y]):P=>[a+x/3,b+y/3],[0,0]);
const scaleRoof=([cx,cy]:XY,q:number)=>handoffRoof.map(([x,y]):P=>[cx+(x-roofCenter[0])*q,cy+(y-roofCenter[1])*q]);
const Card=({t}:{t:number})=>{
 const plug=e(t,9.97,10.43),accent=e(t,10.15,10.32),lid=e(t,11.44,12.73),cool=e(t,12.29,13.43);
 const reveal=e(t,12.63,13.16),circuit=e(t,15.03,15.40),release=e(t,16.18,18.05);
 const f1=e(t,15.23,16.14),f2=e(t,16.51,17.41),fade=e(t,16.8,18.13);
 const part=(shape:'shape'|'text',q:number,shows:number)=>data(pointOn(shape==='shape'?[memPoint,cut.f([83,51,9]),chipPoint]:[memPoint,cut.f([87,43,9]),chipPoint],q),shows,shape);
 return <>
  {renderShadow(544,1048,422,56)}
  <Kit transform={wide.tr} svg={card.svg({cooler:cool*.71},{hide:n=>coverPart(n)||platedPad(n)})} opacity={1-.84*fade}/>
  <Kit transform={wide.tr} svg={card.svg({cover:lid*.94},{hide:n=>!coverPart(n)})} opacity={1-.84*fade}/>
  <Kit transform={wide.tr} svg={cardPads} opacity={1-.84*fade}/>
  <g opacity={1-reveal}>
   <defs><clipPath id="lh-gold"><rect x="66" y="1065" width="939" height="505" rx="25"/></clipPath></defs>
   {line([wide.f([57,76,5.4]),[492,1125],edgeFit.f([57,76,5.4])])}
   <g clipPath="url(#lh-gold)"><Kit transform={edgeFit.tr} svg={edge}/><Kit transform={edgeFit.tr} svg={cardPads}/></g>
   <Lead from={edgeFit.f([57,76,5.4])} to={[573,1617]} label="Те же контакты" alpha={accent}/>
   {data(mixPt(slotPoint,edgeFit.f([57,76,5.4]),plug),1-e(t,10.72,11.23))}
  </g>
  <g opacity={1-.86*fade}>
   <LiveSection id="lh-chip" registration={DIE} wide={wide} detail={cut}
    crop={{x:65,y:1054,width:947,height:558}} open={reveal} bend={[565,1054]}
    accent={Math.max(e(t,16.01,16.19)*(1-e(t,16.40,16.64)),e(t,17.20,17.43))}>
    {({transform})=><>
     <Kit transform={transform} svg={section} opacity={1-circuit}/>
     <Kit transform={transform} svg={cardBoard} opacity={circuit}/>
     <Lead from={cut.f([87,CUT_Y,13])} to={[797,1148]} label="Радиатор" alpha={1-circuit}/>
     <Lead from={memPoint} to={[792,1128]} label="Видеопамять" alpha={circuit}/>
     {part('shape',f1,e(t,15.15,15.29)*(1-e(t,16.03,16.25)))}
     {part('text',f2,e(t,16.42,16.6)*(1-e(t,17.32,17.56)))}
    </>}
   </LiveSection>
   <Lead from={chipPoint} to={[269,1684]} label="Графический чип" alpha={reveal}/>
  </g>
  {outline(scaleRoof(mixPt(chipPoint,roofCenter,release),m(.18,1,release)),e(t,16.14,16.41))}
 </>;
};

const GX=83,GY=708,S=76,COLS=12,ROWS=8;
const shapeGrid:readonly XY[]=[[2.45,5.45],[5.41,3.31],[8.87,5.45]];
const testGrid=Array.from({length:COLS*ROWS},(_,i)=>({i,col:i%COLS,row:Math.floor(i/COLS)}));
const offset=compareOne({x:-.99},'x',.14);
const points=(x:number)=>shapeGrid.map(([a,b]):P=>[GX+(a+x)*S,GY+b*S]);
const covers=(x:number,c:{col:number;row:number})=>inside(c.col+.5-x,c.row+.5,shapeGrid);
const samples=testGrid.filter(c=>c.row===3);
const left=samples.find(c=>covers(offset.before.x,c)&&!covers(offset.after.x,c))!;
const right=[...samples].reverse().find(c=>!covers(offset.before.x,c)&&covers(offset.after.x,c))!;
export const witnesses=(x:number)=>[covers(x,left),covers(x,right)] as const;
export const rasterCue={from:25.04,through:27.89,before:offset.before.x,after:offset.after.x,leftCol:left.col,rightCol:right.col};
const center=(c:{col:number;row:number}):P=>[GX+(c.col+.5)*S,GY+(c.row+.5)*S];
const Roof=({t}:{t:number})=>{
 const open=e(t,18.10,18.45),mesh=e(t,18.25,19.36),explain=e(t,18.79,19.91);
 return <>
   {renderShadow(541,1202,458,54)}
   <g transform={`translate(${roofView.x} ${roofView.y}) scale(${roofView.k})`} opacity={open}>
     <World id="lh-roof" mesh={mesh}/>
   </g>
   {outline(handoffRoof)}
   <PhoneWitness spec={{id:'picked-triangle',point:roofCenter,box:{x:330,y:1220,width:420,height:340}}} opacity={explain}>
     {([x,y])=>outline(scaleRoof([x,y],.86))}
   </PhoneWitness>
   <g opacity={explain}>{sub(540,1626,'Следим за одной гранью крыши')}</g>
 </>;
};
const Raster=({t}:{t:number})=><OneVariable pair={offset} t={t} start={25.04} end={27.89}
 blend={(a,b,p)=>({...a,x:m(a.x,b.x,p)})}>
 {({before,current,move})=>{
 const down=e(t,20.44,21.98),appear=.63+.37*e(t,20.40,21.15),chosen=e(t,22.72,23.04),watch=e(t,22.01,22.50);
 const tri=points(current.x),prev=points(before.x);
 const p=handoffRoof.map((a,i)=>mixPt(a,tri[i],down));
 const flags=witnesses(current.x);
 return <>
  <g opacity={appear}>
   <rect x={GX} y={GY} width={COLS*S} height={ROWS*S} rx="14" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3.1"/>
   {testGrid.map(c=>{
    const yes=covers(current.x,c),was=covers(before.x,c),x=GX+c.col*S,y=GY+c.row*S;
    return <g key={c.i}><rect x={x} y={y} width={S} height={S} fill="none" stroke={C.inkSoft} strokeOpacity=".31" strokeWidth="1.8"/>
     {yes&&<rect x={x+3} y={y+3} width={S-6} height={S-6} rx="4" fill={was?C.fillDark:tint(C.fillLight,C.accent,.62)} opacity={chosen}/>}
     <circle cx={x+S/2} cy={y+S/2} r={yes?4.4:3.3} fill={C.inkSoft} opacity={yes?.9:.47}/>
    </g>;
   })}
   <path d={path(prev,true)} fill="none" stroke={C.inkSoft} strokeWidth="3.3" strokeDasharray="8 8" opacity={e(t,25.19,25.65)*.82}/>
  </g>
  {outline(p)}
  <g opacity={e(t,25.04,25.41)}>
    <path d="M307 600H784m-20-15 20 15-20 15" fill="none" stroke={C.inkSoft} strokeWidth="4" strokeLinecap="round"/>
    <circle cx={m(309,776,move)} cy="600" r="9" fill={C.accent}/>
  </g>
  {[left,right].map((c,i)=><PhoneWitness key={i} spec={{id:'raster-'+i,point:center(c),box:{x:i?699:159,y:1442,width:223,height:124}}}
     opacity={watch} marked={i===1&&flags[i]}>
    {([x,y])=><>
     <rect x={x-35} y={y-35} width="70" height="70" rx="5" fill={flags[i]?(i?tint(C.fillLight,C.accent,.66):C.wallLeft):C.fillLight}
       stroke={C.inkSoft} strokeWidth="4"/>
     <circle cx={x} cy={y} r="6" fill={C.ink}/>
     {!flags[i]&&<path d={`M${x-12} ${y-12}l24 24m0-24l-24 24`} fill="none" stroke={C.inkSoft} strokeWidth="3"/>}
     <Tag x={x} y={1622}>{flags[i]?'Центр внутри':'Центр снаружи'}</Tag>
    </>}
   </PhoneWitness>)}
  <g opacity={watch}>{sub(540,1721,'Условно: одна точка в центре клетки')}</g>
 </>;
 }}</OneVariable>;

const side=(x:number,y:number,w:number,h:number,lift:number,top:string,edge:string)=><>
 <path d={`M${x} ${y+h}h${w}v${lift}h-${w}z`} fill={edge} stroke={C.inkSoft} strokeWidth="3"/>
 <path d={`M${x+w} ${y}l27 -19v${h+lift}l-27 19z`} fill={C.fillDark} stroke={C.inkSoft} strokeWidth="3"/>
 <path d={`M${x} ${y}l27 -19h${w}l-27 19z`} fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3"/>
 <rect x={x} y={y} width={w} height={h} rx="4" fill={top} stroke={C.inkSoft} strokeWidth="3"/>
</>;
const lampState=(t:number)=>{
 const lift=e(t,28.58,29.52),glow=e(t,30.05,31.68),l=.22+.78*e(t,31.42,33.05);
 return {lift,glow,l,show:e(t,29.42,30.23),ray:[m(791,670,lift),m(650,520,lift)] as P};
};
const Light=({t}:{t:number})=><SameEvent t={t} state={lampState}
 mechanism={({ray,l,glow})=>{
 const triangle=[[236,966],[526,669],[857,966]] as const, face=[506,866] as const;
 return <>
  {renderShadow(541,1056,448,53)}
  {side(133,936,796,67,61,C.wallLeft,C.plateDark)}
  <path d="M253 991H829M292 1010H769" stroke={C.fillLight} strokeWidth="3" opacity=".58"/>
  <path d={path([[236,966],[526,669],[857,966],[857,985],[236,985]],true)} fill={C.inkSoft} stroke={C.ink} strokeWidth="4.3"/>
  <path d={path(triangle,true)} fill={tint(C.inkSoft,C.wallLeft,l)} stroke={C.ink} strokeWidth="5.1" strokeLinejoin="round"/>
  <path d="M321 922L530 710L772 921m-374-70h267m-338 72h447" fill="none" stroke={C.fillLight} opacity={l*.43} strokeWidth="3.3"/>
  <path d={`M860 953L860 ${ray[1]+13}L${ray[0]} ${ray[1]}`} stroke={C.inkSoft} fill="none" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round"/>
  <path d="M821 955h78l14 20h-102z" fill={C.fillDark} stroke={C.ink} strokeWidth="3.6"/>
  <g transform={`translate(${ray[0]} ${ray[1]}) rotate(19)`}>
    <path d="M-39 -33H35L62 21H-66Z" fill={C.wallLeft} stroke={C.ink} strokeWidth="4.3"/>
    <ellipse cx="-2" cy="21" rx="63" ry="15" fill={tint(C.fillDark,C.fillLight,glow)} stroke={C.ink} strokeWidth="4.3"/>
    <path d="M-29 -18h55m-50 9h52" stroke={C.fillLight} strokeWidth="3.1" opacity=".68"/>
  </g>
  <g opacity={glow*.83}>
   <path d={path([[ray[0]-56,ray[1]+22],[ray[0]+34,ray[1]+29],[661,954],[346,954]],true)} fill="url(#lh-ray)"/>
   {line([[ray[0]-12,ray[1]+30],face])}
   <circle cx={face[0]} cy={face[1]} r="13" fill={C.accent} stroke={C.bg} strokeWidth="3.3"/>
  </g>
 </>;
 }}
 result={({l,show})=><g opacity={show}>
  <Tag x={267} y={1262}>До света</Tag><Tag x={817} y={1262}>Сейчас</Tag>
  <PixelPatch x={156} y={1310} side={74} light={.22}/>
  <PixelPatch x={706} y={1310} side={74} light={l} mark={l>.28}/>
  <path d="M436 1420H648m-19-14 19 14-19 14" stroke={C.inkSoft} strokeWidth="4.4" fill="none" strokeLinecap="round"/>
  {sub(540,1625,'Форма не меняется. Меняется оттенок.')}
 </g>}/>;

const jobs=[{x:91,start:34.79,name:'А'},{x:404,start:34.91,name:'Б'},{x:717,start:35.02,name:'В'}];
const laneState=(t:number)=>({t,q:jobs.map((j,k)=>e(t,j.start+1.57,38.5+k*.15)),levels:jobs.map((j)=>Array.from({length:9},(_,i)=>e(t,j.start+.03+i*.085,j.start+.55+i*.125)))});
const Parallel=({t}:{t:number})=><SameEvent t={t} state={laneState}
 mechanism={({t,q,levels})=><>
  {renderShadow(543,956,453,61)}
  <path d="M97 643L998 643" fill="none" stroke={C.inkSoft} strokeWidth="4" opacity=".58"/>
  {jobs.map(({x,name},j)=>{const a=x+129,r=q[j];return <g key={name}>
   {side(x,678,239,222,68,C.wallLeft,C.plateDark)}
   {side(x+29,703,177,154,9,C.fillLight,C.inkSoft)}
   {levels[j].map((l,i)=><rect key={i} x={x+42+i%3*49} y={715+Math.floor(i/3)*45} width="38" height="34" rx="4"
     fill={tint(C.fillLight,j===1?C.accent:C.inkSoft,l*.84)} stroke={C.inkSoft} strokeWidth="2.5"/>)}
   <Tag x={a} y={612}>{name}</Tag>
   <path d={`M${a} 961v234`} stroke={C.inkSoft} opacity=".7" strokeWidth="4" strokeDasharray="8 8"/>
   <g opacity={e(t,35.81,36.16)*(1-e(r,.6,1))}>
    <rect x={a-36} y={m(980,1180,r)} width="72" height="38" rx="6" fill={j===1?C.accent:C.inkSoft} stroke={C.bg} strokeWidth="3"/>
    <path d={`M${a-20} ${m(1000,1200,r)}h40`} stroke={C.fillLight} strokeWidth="3"/>
   </g>
  </g>;})}
 </>}
 result={({q,levels})=><>
  <rect x="95" y="1222" width="890" height="291" rx="12" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3.5"/>
  {Array.from({length:27},(_,i)=>{
   const col=i%9,row=Math.floor(i/9),j=Math.floor(col/3),m1=levels[j][row*3+col%3]*e(q[j],.62,.99);
   const v=PINCELLS[row*3+col%3]?.fill??C.fillDark;
   return <rect key={i} x={102+col*97.5} y={1230+row*91} width="90" height="85" rx="4.4" fill={tint(C.fillLight,j===1?v:TONE[(row*2+col+j)%4],m1)} stroke={C.inkSoft} strokeWidth="2"/>;
  })}
  {tileOutline(391,1227,288,270,e(q[1],.60,.95))}
  <Tag x={540} y={1592}>Участки одного кадра</Tag>
 </>}/>;

const canvasCorners:P[]=[[74,737],[1006,737],[74,1296]];
const endState=(t:number)=>({write:e(t,40.80,43.20),show:e(t,43.70,45.68),p:e(t,46.67,48.55),rebuild:e(t,46.82,49.12),carry:e(t,40.44,42.18),land:e(t,42.14,42.43),close:e(t,50.06,50.4)});
const Buffer=({t}:{t:number})=><SameEvent t={t} state={endState}
 mechanism={({show,p,close})=><>
  <Kit transform={frame.tr} svg={monitorSvg} opacity={show}/>
  <g opacity={e(t,40.40,40.63)*(1-e(t,42.66,43.31))}>
   <Tag x={540} y={502}>Девять готовых пикселей</Tag>
   {line([[540,528],[540,691],mapOn(canvasCorners,PIXEL_ANCHOR)])}
  </g>
  <g opacity={e(t,46.67,47.02)*(1-e(t,49.87,50.19))}>
   <path d="M238 1342H839m-19-16 19 16-19 16" stroke={C.inkSoft} strokeWidth="4" fill="none"/>
   <circle cx={m(244,835,p)} cy="1342" r="13" fill={C.accent} stroke={C.bg} strokeWidth="4"/>
   <Tag x={540} y={1433}>Камера меняет ракурс</Tag>
  </g>
  <g opacity={close}>
   {[230,540,838].map((x,i)=><g key={i} opacity={e(t,50.15+i*.51,50.59+i*.57)}>
    {i===0?outline([[x-63,1446],[x,1337],[x+65,1446]]):i===1?
    <><path d={`M${x-54} 1438l55-92 55 92z`} fill={C.wallLeft} stroke={C.ink} strokeWidth="4.4"/>
    <circle cx={x+30} cy="1358" r="15" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3.7"/></>:
    <PixelPatch x={x-63} y={1333} side={43} mark/>}
    {sub(x,1533,['Форма','Свет','Цвет'][i])}
   </g>)}
   {sub(540,1663,'Из этих шагов получается кадр')}
  </g>
 </>}
 result={({write,show,p,rebuild,carry,land})=>{
   const live=displayCorners.map((c,i)=>mixPt(canvasCorners[i],c,show));
   const dst=mapOn(canvasCorners,PIXEL_ANCHOR),x=m(540,dst[0],carry),y=m(598,dst[1],carry),s=m(44,DX*.932,carry);
   const panFade=e(t,46.70,47.14)*(1-e(t,48.94,49.31));
   return <>
    <g transform={monitorMount(live)}>
     {show<.999&&pixelFrame({fill:write})}
     {show>.001&&<g opacity={show}><World id="lh-last" pan={p} focus={.95*(1-e(t,46.57,46.90))+.78*e(t,49.11,49.60)}/>
      <g opacity={panFade}>{pixelFrame({fill:rebuild,pan:p})}</g>
     </g>}
     {show<.999&&<g opacity={land*(1-show)}>
      {PINCELLS.map(c=><rect key={c.i} x={c.x} y={c.y} width={DX+.16} height={DY+.16} fill={c.fill}/>)}
      {tileOutline(PATCH.col*DX,PATCH.row*DY,DX*3,DY*3)}
     </g>}
    </g>
    {land<.999&&<PixelPatch x={x-s*1.5} y={y-s*1.5} side={s} opacity={1-land} mark/>}
   </>;
 }}/>;

const scenes={hook:Hook,command:Command,card:Card,roof:Roof,raster:Raster,light:Light,parallel:Parallel,buffer:Buffer};
export const GpuLighthouse=()=>{
 const seconds=useCurrentFrame()/useVideoConfig().fps;
 const shot=at(seconds),[mark,...words]=cue(seconds),Art=scenes[shot.id];
 const entry=e(seconds,mark,mark+.18);
 return <AnatomyStage>
  <style>{FE_MATERIAL_CSS}</style>
  <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img" aria-label="Как видеокарта рисует кадр с маяком">
   <defs>
    <pattern id="lh-paper" width="48" height="48" patternUnits="userSpaceOnUse"><circle cx="23" cy="23" r="1.1" fill={C.inkSoft} opacity=".18"/></pattern>
    <radialGradient id="lh-shadow"><stop offset="0" stopColor={C.ink} stopOpacity=".17"/><stop offset="1" stopColor={C.ink} stopOpacity="0"/></radialGradient>
    <linearGradient id="lh-ray" x1="20%" y1="0%" x2="90%" y2="100%"><stop stopColor={C.fillLight} stopOpacity=".83"/><stop offset="1" stopColor={C.fillLight} stopOpacity=".17"/></linearGradient>
   </defs>
   <rect width="1080" height="1920" fill={C.bg}/>
   <rect x="39" y="324" width="1002" height="1448" rx="37" fill="url(#lh-paper)"/>
   <path d="M69 176H1011" stroke={C.inkSoft} strokeWidth="2.2" opacity=".48"/>
   <SvgLabel purpose="chapter-mark" x="69" y="145" fontFamily={FONT} fill={C.inkSoft} fontWeight="760" fontSize="31" letterSpacing="3">{shot.kicker}</SvgLabel>
   <Art t={seconds}/>
  </svg>
  <div style={{position:'absolute',top:205,left:69,right:69,fontFamily:FONT,fontSize:61,lineHeight:1.04,letterSpacing:-1.6,
   opacity:.86+.14*entry,transform:`translateY(${(1-entry)*6}px)`,pointerEvents:'none'}}>
   {words.map((v,i)=><div key={i} style={{color:i===words.length-1?C.ink:C.inkSoft,fontWeight:i===words.length-1?810:680}}>{v}</div>)}
  </div>
 </AnatomyStage>;
};
export const LIGHTHOUSE_SECONDS=DURATION;
