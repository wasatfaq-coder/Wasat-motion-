import {SvgLabel} from '../../components/SvgCopy';
import {anatomyProjection, Kit} from '../../lib/anatomy';
import {Assembly,K,Point3} from '../../lib/assembly';
import {COLORS} from '../../theme/tokens';
import {FE_FACE} from '../../theme/fe-materials';
import {DIE, VRAM, CUT_Y, PROJ, foundersAssembly, sectionSvg, coverPart, platedPad, pcbPadFace} from '../gpu-fe/Founders.parts';
import {FONT, cue, clamp, P2} from './FrameArt';

const CARD=foundersAssembly();
const cpuP=anatomyProjection(9,53);

// Intel LGA1151 package, shown ONLY from the top: board outline/alignment notches and stepped heat spreader.
// Electrical pad array is underneath, outside this view. Not a motherboard layout.
const CPU=new Assembly('skylake',cpuP,{role:'secondary'});
const outline:K.Plane[]=[[0,0],[37.5,0],[37.5,2.1],[36.9,2.36],[36.55,2.8],[36.43,3.38],[36.56,3.98],[36.9,4.42],[37.5,4.68],[37.5,37.5],[0,37.5],[0,4.68],[.6,4.42],[.94,3.98],[1.07,3.38],[.95,2.8],[.6,2.36],[0,2.1]];

const ihs:K.Plane[]=[[5.8,3.1],[31.7,3.1],[33.05,3.85],[33.6,5.25],[33.6,11.55],[34.2,12.58],[35.55,13.43],[36,14.45],[36,24.4],[35.48,25.39],[34.1,26.24],[33.6,27.28],[33.6,34.2],[32.9,35.35],[31.7,35.95],[5.8,35.95],[4.55,35.35],[3.9,34.2],[3.9,27.28],[3.36,26.24],[1.93,25.39],[1.5,24.4],[1.5,14.45],[1.93,13.43],[3.34,12.58],[3.9,11.55],[3.9,5.25],[4.45,3.85]];
const cpuFlat=(points:K.Plane[],z:number)=>K.pathOf(points.map(([x,y])=>K.iso([x,y,z],cpuP)),true);
const corner=`<path d="${cpuFlat([[1,33.6],[1,36.3],[3.7,36.3]],1.09)}" fill="${FE_FACE.foil}"/>`;
const padRows:[number,number,number,number,number][]=[[18.1,.72,.44,0,7],[1.45,6.25,0,.4,10],[35.91,16.3,0,.4,11],[30.4,36.98,.43,0,7]];
const contacts=padRows.flatMap(([x,y,dx,dy,n])=>Array.from({length:n},(_,i)=>{
  const u=x+i*dx,v=y+i*dy;
  return `<path d="${cpuFlat([[u-.15,v-.15],[u+.15,v-.15],[u+.15,v+.15],[u-.15,v+.15]],1.087)}" fill="${FE_FACE.foil}"/>`;
})).join('');
CPU.extruded('lga1151-substrate',outline,0,1.08,{className:'fe-black',ground:true,over:corner+contacts});
CPU.extruded('ihs-base',ihs,1.08,.98,{className:'fe-gray'});
const coverRing=ihs.map(([x,y])=>[18.75+(x-18.75)*.975,19.5+(y-19.5)*.977] as K.Plane);
const topLine=`<path d="${cpuFlat([[6.4,6.2],[31.1,6.2],[31.1,32.6],[6.4,32.6]],4.355)}" fill="${FE_FACE.silvery}" opacity=".20"/>`;
CPU.extruded('ihs-face',coverRing,2.06,2.29,{className:'fe-silver',
  over:topLine,
});
const cpuMarkup=CPU.svg();

const view=(focus:Point3,loc:P2,scale:number,proj:K.Projection=PROJ)=>{
  const [a,b]=K.iso(focus,proj), x=loc[0]-a*scale,y=loc[1]-b*scale;
  return {transform:`translate(${x} ${y}) scale(${scale})`, xy:(p:Point3):P2=>{
    const v=K.iso(p,proj);return [x+v[0]*scale,y+v[1]*scale];
  }};
};
const Word=({x,y,text,hot=false,size=35}: {x:number;y:number;text:string;hot?:boolean;size?:number})=>
  <SvgLabel purpose="callout" x={x} y={y} textAnchor="middle" fontFamily={FONT} fontSize={size} fontWeight="700"
    fill={hot?COLORS.accent:COLORS.ink} paintOrder="stroke" stroke={COLORS.bg} strokeWidth="7">{text}</SvgLabel>;
const Leader=({p,to,text,hot=false,alpha=1}:{p:P2;to:P2;text:string;hot?:boolean;alpha?:number})=>{
  const col=hot?COLORS.accent:COLORS.inkSoft;
  const half=text.length*9;
  const tx=Math.min(980-half,Math.max(98+half,to[0]));
  const lead=`M${p[0]} ${p[1]}L${(p[0]+to[0])/2} ${to[1]}H${to[0]}`;
  return <g opacity={alpha}>
    <path d={lead} fill="none" stroke={COLORS.bg} strokeWidth="6"/>
    <path d={lead} fill="none" stroke={col} strokeWidth="2.9"/>
    <circle cx={p[0]} cy={p[1]} r="7" stroke={COLORS.bg} strokeWidth="2.5" fill={col}/>
    <Word x={tx} y={to[1]-16} text={text} hot={hot}/>
  </g>;
};
type PacketKind='command'|'geometry'|'texture';
const PayloadMark=({kind,quiet=false}:{kind:PacketKind;quiet?:boolean})=>{
  if(kind==='command')return <g>
    <rect x="-20" y="-13" width="40" height="26" rx="5" stroke={COLORS.bg} strokeWidth="2.2" fill={COLORS.accent}/>
    <path d="M-11-4h21M-11 3h12" stroke={COLORS.fillLight} strokeWidth="2.4" strokeLinecap="round"/>
  </g>;
  return <g>
    <rect x="-33" y="-27" width="66" height="54" rx="7" stroke={quiet?COLORS.accent:COLORS.ink} strokeWidth="2.5" fill={COLORS.fillLight}/>
    {kind==='geometry'?<>
      <path d="M-21 17L-8-17L20 13L-21 17M-8-17L-1 6L20 13M-1 6L-21 17" fill="none" stroke={quiet?COLORS.ink:COLORS.accent} strokeLinejoin="round" strokeWidth="3"/>
      {[[-21,17],[-8,-17],[20,13],[-1,6]].map(([x,y],j)=><circle key={j} cx={x} cy={y} r="3.3" fill={COLORS.ink}/>)}
    </>:Array.from({length:20},(_,j)=><rect key={j} x={-23+(j%5)*9.2} y={-18+Math.floor(j/5)*9} width="9.3" height="9.1"
      fill={[COLORS.wallLeft,COLORS.inkSoft,quiet?COLORS.ink:COLORS.accent,COLORS.fillDark][(j+Math.floor(j/5))%4]}/>)}
  </g>;
};

const packetPosition=(path:P2[],p:number):P2=>{
  const spans=path.slice(1).map(([x,y],i)=>Math.hypot(x-path[i][0],y-path[i][1]));
  let rest=clamp(p)*spans.reduce((a,b)=>a+b,0), i=0;
  while(i+1<spans.length&&rest>spans[i]){rest-=spans[i];i++;}
  const ratio=spans[i]?rest/spans[i]:0;
  const [x,y]=path[i], [u,v]=path[i+1];
  return [x+(u-x)*ratio,y+(v-y)*ratio];
};
const MotionPacket=({path,p,fade=1,kind='command',quiet=false}: {path:P2[];p:number;fade?:number;kind?:PacketKind;quiet?:boolean})=>{
  const [x,y]=packetPosition(path,p);
  return <g opacity={fade} transform={`translate(${x} ${y})`}><PayloadMark kind={kind} quiet={quiet}/></g>;
};
const fromPath=(p:P2[])=>K.pathOf(p);
const CircuitLine=({path}:{path:P2[]})=><g>
  <path d={fromPath(path)} fill="none" stroke={COLORS.bg} strokeWidth="10" strokeLinejoin="round"/>
  <path d={fromPath(path)} fill="none" stroke={COLORS.inkSoft} strokeWidth="3" strokeLinejoin="round" opacity=".8"/>
  {path.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i===0||i===path.length-1?7:4} fill={COLORS.fillLight} stroke={COLORS.inkSoft} strokeWidth="2"/>)}
</g>;

const QuietGuide=({path}:{path:P2[]})=>
  <path d={fromPath(path)} fill="none" stroke={COLORS.inkSoft} strokeWidth="3.3" strokeLinejoin="round" strokeLinecap="round" opacity=".70"/>;

const cardLayers=(shares:Record<string,number>,hideCover:boolean,hideFurther?:(name:string)=>boolean)=>{
  const lower=CARD.svg(shares,{hide:n=>coverPart(n)||platedPad(n)||!!hideFurther?.(n)});
  const upper=hideCover?'':CARD.svg(shares,{hide:n=>!coverPart(n)});
  return {lower,upper,plating:pcbPadFace()};
};

export const CardArt=({p}:{p:number})=>{
  const withMemory=p>=.58;
  const isCut=p>=.30&&!withMemory;
  const open=cue(p,.08,.28);
  const a=view([87,35,13],[541,925],1.22-.05*open);
  const section=view([64,40,9],[503,947],1.72+.57*cue(p,.30,.57));
  const shroud=1-cue(p,.20,.29);
  const layers=cardLayers({cover:.86*open,cooler:cue(p,.12,.29)*.86},shroud<=.01);
  const near=view([69,40,9],[531,968],1.50+.33*cue(p,.60,.94));
  const memoryBoard=withMemory?cardLayers({},true,n=>/founders\.(?:vapor|thermal|sink|fan-)/.test(n)):null;
  return <>
    {!isCut&&!withMemory&&<>
      <Kit transform={a.transform} svg={layers.lower}/>
      <Kit transform={a.transform} svg={layers.upper} opacity={shroud}/>
      <Kit transform={a.transform} svg={layers.plating}/>
    </>}
    {isCut&&<>
      <defs><clipPath id="game-section"><rect x="36" y="531" width="1008" height="835" rx="22"/></clipPath></defs>
      <g clipPath="url(#game-section)"><Kit transform={section.transform} svg={sectionSvg()}/></g>
      <Leader p={section.xy([65.4,CUT_Y,7.55])} to={[282,1245]} text="Кристалл" hot/>
      <Leader p={section.xy([83,CUT_Y,9.95])} to={[809,1322]} text="Испарительная камера" alpha={cue(p,.36,.56)}/>
    </>}
    {memoryBoard&&<>
      <defs><clipPath id="game-card-internals"><rect x="38" y="516" width="1004" height="789" rx="22"/></clipPath></defs>
      <g clipPath="url(#game-card-internals)"><Kit transform={near.transform} svg={memoryBoard.lower}/></g>
      <Leader p={near.xy(DIE)} to={[330,1320]} text="Графический чип" hot/>
      <Leader p={near.xy(VRAM)} to={[805,1257]} text="Видеопамять"/>
    </>}
  </>;
};

export const CommandArt=({p,quiet=false}:{p:number;quiet?:boolean})=>{
  const cpu=view([18.75,18.75,1.6],[332,quiet?830:775],1.5,cpuP);
  const a=view([88,37,11],[662,quiet?1230:1133],.85+.049*cue(p,.68,1));
  const layers=cardLayers({},false);
  // Follow the outer clear margin, then enter the visible long bank of PCIe fingers
  // from below. x=35.3+32*.704+.16 is the centre of one pad in pcbPadFace.
  // This is an explanatory route, not a tracing of motherboard wiring.
  const pci=a.xy([57.988,76.8,5.33]);
  const oldRoute:P2[]=[cpu.xy([36.5,18.9,1.2]),[562,883],[541,947],[497,979],[184,979],[147,1007],
    [147,1270],[195,1325],[pci[0],1325],pci];
  const send=cpu.xy([36.5,18.9,1.2]);
  const route:P2[]=quiet?[send,[send[0]-37,send[1]+87],[246,send[1]+104],[174,1102],[174,1412],[pci[0],1412],pci]:oldRoute;
  const pulse=quiet?cue(p,.86,.92)*(1-cue(p,.96,1)):cue(p,.74,.91)*(1-cue(p,.93,1));
  return <>
    {!quiet&&<path d="M75 995H983" stroke={COLORS.inkSoft} opacity=".2" strokeWidth="2" strokeDasharray="9 12"/>}
    <Kit transform={cpu.transform} svg={cpuMarkup}/>
    <Word x={quiet?345:319} y={quiet?602:1045} text="Процессор"/>
    <Kit transform={a.transform} svg={layers.lower}/>
    <Kit transform={a.transform} svg={layers.upper}/>
    <Kit transform={a.transform} svg={layers.plating}/>
    {quiet?<QuietGuide path={route}/>:<CircuitLine path={route}/>}
    <MotionPacket path={route} p={quiet?cue(p,.12,.87):cue(p,.16,.85)} fade={quiet?cue(p,.07,.17)*(1-cue(p,.86,.93)):cue(p,.10,.23)*(1-cue(p,.84,.93))} quiet={quiet}/>
    <circle cx={pci[0]} cy={pci[1]} r={8+11*pulse} stroke={COLORS.accent} strokeWidth="3" fill="none" opacity={pulse}/>
    {!quiet&&<Word x={404} y={903} text="Команда" hot size={31}/>}
    <Word x={quiet?676:717} y={quiet?1513:1370} text={quiet?"Видеокарта · PCIe":"Разъём PCIe у видеокарты"} size={quiet?40:28}/>
  </>;
};

export const quietTransferOpacity=(p:number)=>({
  geometry:cue(p,.05,.14)*(1-cue(p,.42,.49)),
  texture:cue(p,.54,.62)*(1-cue(p,.86,.93)),
});

export const MemoryArt=({p,quiet=false}:{p:number;quiet?:boolean})=>{
  const zoom=view([70,35,7],[530,quiet?996:925],quiet?1.13+.28*cue(p,.05,.92):1.57+.39*cue(p,.03,.87));
  const layers=cardLayers({},true,n=>/founders\.(?:vapor|thermal|sink|fan-)/.test(n));
  const origin=zoom.xy(VRAM), die=zoom.xy(DIE);
  const upper:P2[]=[origin,[origin[0]-22,origin[1]-66],[die[0]+34,die[1]-108],die];
  const lower:P2[]=[origin,[origin[0]-22,origin[1]+47],[die[0]+34,die[1]+84],die];
  const chip=K.pathOf([[89.6,47.4,6.99],[98.6,47.4,6.99],[98.6,55.7,6.99],[89.6,55.7,6.99]].map(p=>zoom.xy(p as Point3)),true);
  const geometry=quiet?cue(p,.10,.42):cue(p,.14,.56),texture=quiet?cue(p,.59,.87):cue(p,.38,.84);
  const opacities=quietTransferOpacity(p);
  const geometryAlpha=quiet?opacities.geometry:cue(p,.12,.19)*(1-cue(p,.56,.63));
  const textureAlpha=quiet?opacities.texture:cue(p,.35,.43)*(1-cue(p,.84,.91));
  const gain=quiet ? (cue(p,.42,.45)*(1-cue(p,.49,.56)))+(cue(p,.87,.91)*(1-cue(p,.93,.99))):(cue(p,.51,.56)*(1-cue(p,.57,.67)))+(cue(p,.79,.84)*(1-cue(p,.85,.96)));
  return <>
    <defs><clipPath id="game-ram"><rect x="38" y="544" width="1004" height={quiet?921:790} rx="22"/></clipPath></defs>
    <g clipPath="url(#game-ram)">
      <Kit transform={zoom.transform} svg={layers.lower}/>
      <Kit transform={zoom.transform} svg={layers.plating}/>
      <path d={chip} stroke={COLORS.fillLight} strokeWidth="2.8" fill="none"/>
      <g opacity={quiet?geometryAlpha:.88*cue(p,.11,.26)}>{quiet?<QuietGuide path={upper}/>:<CircuitLine path={upper}/>}</g>
      <g opacity={quiet?textureAlpha:.88*cue(p,.33,.5)}>{quiet?<QuietGuide path={lower}/>:<CircuitLine path={lower}/>}</g>
      <MotionPacket path={upper} p={geometry} fade={geometryAlpha} kind="geometry" quiet={quiet}/>
      <MotionPacket path={lower} p={texture} fade={textureAlpha} kind="texture" quiet={quiet}/>
      <circle cx={die[0]} cy={die[1]} r={9+gain*27} stroke={COLORS.accent} strokeWidth="4" fill="none" opacity={gain}/>
    </g>
    {quiet?<g opacity={geometryAlpha}><Word x={540} y={546} text="1. Форма" size={38}/></g>:<g opacity={cue(p,.12,.27)}><PayloadMarkLegend x={512} y={713} kind="geometry" name="Форма"/></g>}
    {quiet?<g opacity={textureAlpha}><Word x={540} y={546} text="2. Текстура" size={38}/></g>:<g opacity={cue(p,.35,.49)}><PayloadMarkLegend x={752} y={713} kind="texture" name="Текстура"/></g>}
    <Leader p={origin} to={[790,quiet?1410:1280]} text="Видеопамять"/>
    <Leader p={die} to={[360,quiet?1435:1307]} text="Графический чип" hot={!quiet} alpha={cue(p,.1,.38)}/>
  </>;
};

const PayloadMarkLegend=({x,y,kind,name}:{x:number;y:number;kind:PacketKind;name:string})=><g>
  <g transform={`translate(${x-55} ${y}) scale(.70)`}><PayloadMark kind={kind}/></g>
  <Word x={x+28} y={y+11} text={name} size={29}/>
</g>;
