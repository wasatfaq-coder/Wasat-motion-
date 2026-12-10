import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import React from 'react';
import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {AnatomyStage, Kit} from '../../lib/anatomy';
import {K, Point3} from '../../lib/assembly';
import {FE_MATERIAL_CSS} from '../../theme/fe-materials';
import {COLORS, TYPE} from '../../theme/tokens';
import {DIE, FAN, VRAM, CUT_Y, PROJ, foundersAssembly, sectionSvg, coverPart, platedPad, pcbPadFace} from './Founders.parts';
import {DISPATCH, PROJECT as TRACK, dispatchPoint, dispatchState} from '../craft/Dispatch.parts';

export const PILOT_SECONDS = 14.5;
const FOUNDERS = foundersAssembly();
const cap = {extrapolateLeft:'clamp',extrapolateRight:'clamp'} as const;
const ease = (n: number) => n*n*(3-2*n);
const move = (t: number,a: number,b: number) => ease(interpolate(t,[a,b],[0,1],cap));
const font = TYPE.family+', Arial, sans-serif';
const note = {fontFamily:font,fontWeight:700,fontSize:38,fill:COLORS.ink};
type Flat = [number,number];
const view = (focus: Point3, position: Flat, zoom: number, projection: K.Projection = PROJ) => {
  const local = K.iso(focus,projection);
  const x = position[0]-local[0]*zoom, y = position[1]-local[1]*zoom;
  return {transform:`translate(${x} ${y}) scale(${zoom})`, xy:(p:Point3):Flat=>{
    const point = K.iso(p,projection);
    return [x+point[0]*zoom,y+point[1]*zoom];
  }};
};

const Mark = ({dot, to, label, hot=false, n=1}: {dot:Flat;to:Flat;label:string;hot?:boolean;n?:number}) => {
  const side = to[0] < dot[0] ? -1 : 1;
  const color = hot ? COLORS.accent : COLORS.inkSoft;
  const halfText = label.length*10.4;
  const tx = Math.min(1011-halfText,Math.max(69+halfText,to[0]));
  const leader = `M${dot[0]} ${dot[1]}L${to[0]-side*38} ${to[1]}H${to[0]}`;
  return <g opacity={n}>
    <path d={leader} fill="none" stroke={COLORS.bg} strokeWidth="5.6"/>
    <path d={leader} fill="none" stroke={color} strokeWidth="2.8"/>
    <circle cx={dot[0]} cy={dot[1]} r="7" fill={color} stroke={COLORS.bg} strokeWidth="2.5"/>
    <SvgLabel purpose="callout" {...note} x={tx} y={to[1]-16} textAnchor="middle" paintOrder="stroke" stroke={COLORS.bg} strokeWidth="8">{label}</SvgLabel>
  </g>;
};

const Sections: React.FC = () => {
  // Shape overlays occupy the exposed plane of the actual cut, not a second render of the circuit.
  const cuts = [
    {x:48,w:48,z:8.73,h:2.55},{x:60.5,w:9.8,z:6.55,h:1.8},
    {x:11,w:150,z:2.4,h:2.8},{x:22,w:75,z:11.28,h:1.38},
  ];
  return <g opacity=".56">
    {cuts.map((c)=> <path key={c.z}
      d={K.pathOf([[c.x,CUT_Y+.06,c.z],[c.x+c.w,CUT_Y+.06,c.z],[c.x+c.w,CUT_Y+.06,c.z+c.h],[c.x,CUT_Y+.06,c.z+c.h]].map(p=>K.iso(p as Point3,PROJ)),true)}
      fill="url(#fe-section-hatch)"/>)}
  </g>;
};

const Landscape = ({x,y,w,d}: {x:number;y:number;w:number;d:number}) => {
  // This is the notional pixel image, composed entirely of polygons, not a screenshot.
  return <g transform={`translate(${x} ${y}) scale(${w/640} ${d/280})`}>
    <rect x="0" y="0" width="640" height="280" rx="14" fill={COLORS.fillMid}/>
    <path d="M0 222L143 97L218 147L329 63L520 192l120-65v151H0Z" fill={COLORS.fillDark}/>
    <path d="M0 262L143 148L236 238L383 154L524 242L640 183v97H0Z" fill={COLORS.inkSoft}/>
    <circle cx="488" cy="82" r="36" fill={COLORS.accent}/>
    <path d="M0 257L122 192L249 259L356 222L472 278H0Z" fill={COLORS.ink}/>
  </g>;
};

export const FoundersPilot: React.FC = () => {
  const n = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = n/fps;
  const stage = t < 2.25 ? 0 : t < 5.05 ? 1 : t < 8 ? 2 : t < 12.38 ? 3 : 4;
  const intro = move(t,0,.8);
  const reveal = move(t,2.1,4.0);
  const close = move(t,5.05,6.45);
  const action = move(t,8.35,12.12);
  const solved = move(t,12.3,13.8);
  const isCard = stage < 2;
  const isCut = stage === 2;
  const card = view([86,36,12], [530,890-16*reveal],1.01+.065*intro-.025*reveal);
  const zoom = view([64,40,9],[505,945],1.63+.62*close);
  const rails = view([62,34,6],[540,900-225*solved],1.15-.16*solved,TRACK);
  const settings = {cover: .76*reveal,cooler:move(t,2.77,4.18)};
  const speeds = dispatchState(action);
  const coverFade = 1 - move(t,3.8,4.54);
  const renderLid = coverFade > .001 ? FOUNDERS.svg(settings,{hide: (name) => !coverPart(name)}) : '';
  const renderOpen = FOUNDERS.svg(settings,{hide:(name)=>coverPart(name)||platedPad(name)});
  const labels = [
    ['Как видеокарта','рисует кадр?'],
    ['Вот чип','и его память'],
    ['Чип под','радиатором'],
    ['Две работы','одновременно'],
    ['Части сходятся','в один кадр'],
  ];
  const sectionName = ['ВИДЕОКАРТА','ПЛАТА','СХЕМА РАЗРЕЗА GPU','',''][stage];
  const clipTop = 1174+23*(1-solved), clipX=122, imageW=836, imageH=366;
  return <AnatomyStage>
    <style>{FE_MATERIAL_CSS}</style>
    <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img" aria-label="Видеокарта в сборе и разрезе; движение двух кареток как аналогия параллельной работы">
      <defs>
        <pattern id="fe-paper-dots" width="42" height="42" patternUnits="userSpaceOnUse"><circle cx="21" cy="21" r="1.7" fill={COLORS.inkSoft} opacity=".2"/></pattern>
        <pattern id="fe-section-hatch" width="10" height="10" patternTransform="rotate(42)" patternUnits="userSpaceOnUse"><path d="M0 0v10" stroke={COLORS.inkSoft} strokeWidth="3.1"/></pattern>
        <radialGradient id="fe-shadow"><stop offset="0" stopColor={COLORS.ink} stopOpacity=".17"/><stop offset="1" stopColor={COLORS.ink} stopOpacity="0"/></radialGradient>
        <clipPath id="fe-detail-rect"><rect x="35" y="505" width="1010" height="910" rx="30"/></clipPath>
        <clipPath id="fe-frame-left"><rect x={clipX} y={clipTop} width={imageW/2-solvableOffset(solved)} height={imageH}/></clipPath>
        <clipPath id="fe-frame-right"><rect x={clipX+imageW/2+solvableOffset(solved)} y={clipTop} width={imageW/2-solvableOffset(solved)} height={imageH}/></clipPath>
      </defs>
      <rect width="1080" height="1920" fill={COLORS.bg}/>
      <rect x="53" y="544" width="974" height="792" rx="34" fill="url(#fe-paper-dots)"/>
      <ellipse cx="535" cy={isCut?1081:stage===4?860:1120} rx="465" ry="118" fill="url(#fe-shadow)"/>
      <path d="M65 190H1015" fill="none" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".57"/>
      {sectionName && <SvgLabel purpose="chapter-mark" x="66" y="160" {...note} fontSize="30" letterSpacing="2.6">{sectionName}</SvgLabel>}
      <FrontalCaption x="63" y="318" {...note} fontSize="104" fontWeight="800">{labels[stage][0]}</FrontalCaption>
      <FrontalCaption x="63" y="428" {...note} fontSize="104" fontWeight="800">{labels[stage][1]}</FrontalCaption>
      {isCard && <>
        {renderOpen && <Kit transform={card.transform} svg={renderOpen}/>}
        {renderLid && <Kit transform={card.transform} svg={renderLid} opacity={coverFade}/>}
        {/* Gold plating is a face treatment, not a row of black-outlined boxes. Same recorded pad rectangles,
            unoccluded outside the shroud, projected from the physical upper face of the tab. */}
        <Kit transform={card.transform} svg={pcbPadFace()}/>
        {stage===0 && <Mark dot={card.xy(FAN)} to={[852,674]} label="Вентилятор" n={move(t,.65,1.30)}/>}
        {stage===1 && <>
          <Mark dot={card.xy(DIE)} to={[320,1215]} label="GPU" hot n={move(t,3.35,3.82)}/>
          <path d={K.pathOf([[89.6,47.4,6.98],[98.6,47.4,6.98],[98.6,55.7,6.98],[89.6,55.7,6.98]].map(p=>card.xy(p as Point3)),true)}
            fill="none" stroke={COLORS.fillLight} strokeWidth="2.4" opacity={move(t,3.97,4.52)}/>
          <Mark dot={card.xy(VRAM)} to={[799,1180]} label="Видеопамять" n={move(t,4.05,4.54)}/>
        </>}
      </>}
      {isCut && <>
        <g clipPath="url(#fe-detail-rect)">
          <Kit transform={zoom.transform} svg={sectionSvg()}/>
          <g transform={zoom.transform}><Sections/></g>
        </g>
        <Mark dot={zoom.xy([65.4,CUT_Y,7.55])} to={[370,1227]} label="Кристалл" hot/>
        <Mark dot={zoom.xy([77,CUT_Y-.7,19.7])} to={[848,714]} label="Рёбра"/>
        <Mark dot={zoom.xy([85,CUT_Y,9.95])} to={[781,1317]} label="Испарительная камера" n={move(t,5.7,6.15)}/>
        <circle cx={zoom.xy([65.4,CUT_Y,7.55])[0]} cy={zoom.xy([65.4,CUT_Y,7.55])[1]} r={28+85*move(t,7.45,7.95)} fill="none" stroke={COLORS.accent} strokeWidth="3" opacity={move(t,7.36,7.7)}/>
      </>}
      {stage>=3 && <>
        <Kit transform={rails.transform} svg={DISPATCH.svg(speeds)}/>
        {(['a','b'] as const).map((id,i)=>{
          const y=i?49:20;
          const pos = rails.xy(dispatchPoint(`tile-${id}`,[23,y,16.9],speeds));
          const end=rails.xy([113.5,y-1.3,18.1]);
          const lamp=move(speeds[`lane-${id}`],.985,1);
          return <g key={id}>
            <circle cx={pos[0]} cy={pos[1]} r="32" fill={COLORS.accent} fillOpacity=".08" stroke={COLORS.accent} strokeWidth="2.4" opacity={(1-move(t,8.22,8.9))*(i===0?1:0)}/>
            <circle cx={end[0]} cy={end[1]} r="10" fill={COLORS.accent} opacity={lamp}/>
          </g>;
        })}
        {stage===4 && <>
          <g opacity={Math.min(1,.25+solved*1.6)}>
            <g clipPath="url(#fe-frame-left)"><Landscape x={clipX} y={clipTop} w={imageW} d={imageH}/></g>
            <g clipPath="url(#fe-frame-right)"><Landscape x={clipX} y={clipTop} w={imageW} d={imageH}/></g>
            <rect x={clipX} y={clipTop} width={imageW} height={imageH} rx="18" stroke={COLORS.ink} strokeWidth="3.5" fill="none" opacity={solved}/>
          </g>
          <path d={`M540 ${clipTop}V${clipTop+imageH}`} stroke={COLORS.accent} strokeWidth="3" strokeDasharray="9 13" opacity={1-solved}/>
        </>}
      </>}
    </svg>
  </AnatomyStage>;
};

const solvableOffset = (p:number) => (1-p)*45;
