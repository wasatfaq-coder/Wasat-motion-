import {SvgLabel} from '../../components/SvgCopy';
import React from 'react';
import {useCurrentFrame,useVideoConfig} from 'remotion';
import {AnatomyStage} from '../../lib/anatomy';
import {COLORS} from '../../theme/tokens';
import {FE_MATERIAL_CSS} from '../../theme/fe-materials';
import {FONT} from '../gpu-feature/FrameArt';
import {BoardBeat,CaseBeat,FinalBeat,GeometryBeat,Hook,LightBeat,ParallelBeat} from './GpuEventVisual';
import {EVENT_SECONDS,viewAt,cueAt,tween} from './GpuEventStory';
import {VerticalHook,VerticalBoard,VerticalCase,VerticalGeometry,VerticalLight,VerticalParallel,VerticalFinal} from './GpuVerticalVisual';
import {CAUSAL_DEMO_START,CAUSAL_DEMO_SECONDS,CarryGem,HANDOFF_COPY} from './GpuCausalHandoff';

const visuals={hook:Hook,board:BoardBeat,case:CaseBeat,geometry:GeometryBeat,light:LightBeat,parallel:ParallelBeat,buffer:FinalBeat,next:FinalBeat};
const verticalVisuals={hook:VerticalHook,board:VerticalBoard,case:VerticalCase,geometry:VerticalGeometry,light:VerticalLight,parallel:VerticalParallel,buffer:VerticalFinal,next:VerticalFinal};
const Story:React.FC<{vertical?:boolean;causal?:boolean}>=({vertical=false,causal=false})=>{
  const seconds=useCurrentFrame()/useVideoConfig().fps+(causal?CAUSAL_DEMO_START:0);
  const section=viewAt(seconds),cue=causal?([...HANDOFF_COPY].reverse().find(x=>x.at<=seconds)??HANDOFF_COPY[0]):cueAt(seconds),Art=(vertical?verticalVisuals:visuals)[section.id];
  const emph=tween(seconds,cue.at,cue.at+.27);
  const mediaSeconds=seconds;
  return <AnatomyStage>
    <style>{FE_MATERIAL_CSS}</style>
    <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img"
      aria-label="Как видеокарта получает команду, выбирает пиксели, рассчитывает их цвет и выводит кадр">
      <defs>
        <pattern id="event-papergrain" width="45" height="45" patternUnits="userSpaceOnUse"><circle cx="23" cy="24" r="1.17" fill={COLORS.inkSoft} opacity=".18"/></pattern>
        <radialGradient id="event-ground"><stop offset="0" stopColor={COLORS.ink} stopOpacity=".16"/><stop offset="1" stopColor={COLORS.ink} stopOpacity="0"/></radialGradient>
        <linearGradient id="event-light"><stop stopColor={COLORS.fillLight} stopOpacity=".67"/><stop offset="1" stopColor={COLORS.fillLight} stopOpacity=".13"/></linearGradient>
      </defs>
      <rect width="1080" height="1920" fill={COLORS.bg}/>
      <rect x="38" y={vertical?325:456} width="1004" height={vertical?1433:1151} rx="42" fill="url(#event-papergrain)"/>
      <path d={vertical?"M69 177H1011":"M69 211H1011"} stroke={COLORS.inkSoft} strokeWidth="2.2" opacity=".48"/>
      <SvgLabel purpose="chapter-mark" x="69" y={vertical?144:173} fontFamily={FONT} fill={COLORS.inkSoft} fontWeight="760" fontSize="31" letterSpacing="3">{section.label}</SvgLabel>
      {causal&&section.id==='case'?<VerticalCase t={mediaSeconds} causal/>:
        causal&&section.id==='geometry'?<VerticalGeometry t={mediaSeconds} causal/>:<Art t={mediaSeconds}/>}
      {causal&&<CarryGem t={mediaSeconds}/>}
    </svg>
    <div style={{position:'absolute',top:vertical?208:253,left:69,right:81,fontFamily:FONT,fontSize:vertical?62:75,lineHeight:1.04,letterSpacing:-1.55,
      pointerEvents:'none',opacity:.8+.2*emph,transform:`translateY(${(1-emph)*10}px)`}}>
      {cue.words.map((text,i)=><div key={i} style={{color:i===cue.focus?COLORS.ink:COLORS.inkSoft,fontWeight:i===cue.focus?820:685}}>{text}</div>)}
    </div>
  </AnatomyStage>;
};

export const GpuEvent:React.FC=()=><Story/>;
export const GpuVertical:React.FC=()=><Story vertical/>;
export const GpuCausalHandoff:React.FC=()=><Story vertical causal/>;
export {EVENT_SECONDS,CAUSAL_DEMO_SECONDS};
