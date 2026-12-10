import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import React from 'react';
import {AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio} from '@remotion/media';
import {AnatomyStage} from '../../lib/anatomy';
import {COLORS} from '../../theme/tokens';
import {FE_MATERIAL_CSS} from '../../theme/fe-materials';
import {GameArt, MeshArt, FONT, cue, ease, clamp} from './FrameArt';
import {TrackedRaster, ContinuityLanes, ContinuityShade, ContinuityBuffer, ContinuityOutput, ContinuityCompare} from './ContinuityArt';
import {CardArt, CommandArt, MemoryArt} from './HardwareArt';
import story from './story.json';
import captions from './captions.json';

export const GPU_FEATURE_SECONDS=story.duration;
const setup:Record<string,string>={
  hook:'КАК РАБОТАЕТ ВИДЕОКАРТА',
  card:'ВНУТРИ ВИДЕОКАРТЫ',
  command:'ВХОД / КОМАНДА',
  memory:'ВХОД / ДАННЫЕ',
  mesh:'ГЕОМЕТРИЯ',
  raster:'РАСТЕРИЗАЦИЯ',
  lanes:'',
  shade:'ЦВЕТ И СВЕТ',
  buffer:'БУФЕР КАДРА',
  output:'ВЫХОД / ИЗОБРАЖЕНИЕ',
  next:'СЛЕДУЮЩИЙ КАДР',
};
const Hook=({p}: {p:number})=>{
  const lines=cue(p,.42,.80), zoom=.92+.045*ease(p);
  const x=(1080-zoom*1000)/2,y=610-35*ease(p);
  return <>
    <g transform={`translate(${x} ${y}) scale(${zoom})`}>
      <GameArt id="hook" wire={lines} focus={cue(p,.61,.79)}/>
    </g>
    <g opacity={cue(p,.39,.61)}>
      <path d="M66 1324H1012" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".54"/>
      <circle cx="87" cy="1401" r="7" fill={COLORS.accent}/>
      <FrontalCaption x="109" y="1413" fill={COLORS.ink} fontFamily={FONT} fontSize="36" fontWeight="700">Где начинается этот кадр?</FrontalCaption>
    </g>
  </>;
};

const Art=({kind,p}:{kind:string;p:number})=>{
  switch(kind){
    case 'hook':return <Hook p={p}/>;
    case 'output':return <ContinuityOutput p={p}/>;
    case 'next':return <ContinuityCompare p={p}/>;
    case 'card':return <CardArt p={p}/>;
    case 'command':return <CommandArt p={p}/>;
    case 'memory':return <MemoryArt p={p}/>;
    case 'mesh':return <MeshArt p={p}/>;
    case 'raster':return <TrackedRaster p={p}/>;
    case 'lanes':return <ContinuityLanes p={p}/>;
    case 'shade':return <ContinuityShade p={p}/>;
    case 'buffer':return <ContinuityBuffer p={p}/>;
    default:return null;
  }
};

const sceneCues=new Map(story.scenes.map(s=>[s.id,captions.filter(c=>c.scene===s.id)]));
export const GpuFull:React.FC=()=>{
  const {fps}=useVideoConfig(), frame=useCurrentFrame(), t=frame/fps;
  const data=story.scenes.find(s=>t>=s.from&&t<s.to)??story.scenes[story.scenes.length-1];
  const p=clamp((t-data.from)/(data.to-data.from));
  const second=sceneCues.get(data.id)?.[1]?.start??(data.from+data.to)/2;
  const page=t>=second?1:0;
  const title=sceneCues.get(data.id)?.[page]?.text??data.lines[page][0];
  const textStart=page===1?second:data.from;
  const intro=.93+.07*cue(t,textStart,textStart+.17);
  const progress=67+941*t/story.duration;
  return <AnatomyStage>
    <style>{FE_MATERIAL_CSS}</style>
    <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img" aria-label="Как видеокарта рисует кадр">
      <defs>
        <pattern id="gpu-full-dots" width="43" height="43" patternUnits="userSpaceOnUse"><circle cx="21.5" cy="21.5" r="1.68" fill={COLORS.inkSoft} opacity=".22"/></pattern>
        <radialGradient id="gpu-full-shadow"><stop offset="0" stopColor={COLORS.ink} stopOpacity=".14"/><stop offset="1" stopColor={COLORS.ink} stopOpacity="0"/></radialGradient>
      </defs>
      <rect width="1080" height="1920" fill={COLORS.bg}/>
      <rect x="47" y="542" width="986" height="860" rx="25" fill="url(#gpu-full-dots)" opacity={data.id==='hook'?.35:1}/>
      {['card','command','memory','lanes'].includes(data.id)&&<ellipse cx="550" cy="1228" rx="485" ry="176" fill="url(#gpu-full-shadow)"/>}
      <Art kind={data.id} p={p}/>
      <path d="M64 202H1015" fill="none" stroke={COLORS.inkSoft} strokeWidth="2.2" opacity=".58"/>
      <path d={`M64 202H${progress}`} fill="none" stroke={COLORS.accent} strokeWidth="3.3"/>
      {setup[data.id]&&<SvgLabel purpose="chapter-mark" x="67" y="164" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="29" fontWeight="750" letterSpacing="3">{setup[data.id]}</SvgLabel>}
    </svg>
    <AbsoluteFill style={{pointerEvents:'none'}}>
      <div style={{position:'absolute',top:254,left:65,right:110,opacity:intro,transform:`translateY(${(1-intro)*87}px)`,
        fontFamily:FONT,fontWeight:800,fontSize:title.length>30?77:85,letterSpacing:-1.55,lineHeight:1.04,color:COLORS.ink}}>
        {title}
      </div>
    </AbsoluteFill>
    <Audio src={staticFile('gpu-feature/voice.mp3')}/>
  </AnatomyStage>;
};
