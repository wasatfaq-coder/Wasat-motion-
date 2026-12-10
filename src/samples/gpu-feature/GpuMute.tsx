import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import React from 'react';
import {useCurrentFrame,useVideoConfig} from 'remotion';
import {AnatomyStage} from '../../lib/anatomy';
import {COLORS} from '../../theme/tokens';
import {FE_MATERIAL_CSS} from '../../theme/fe-materials';
import {cue,clamp,FONT} from './FrameArt';
import {QUIET_CELLS,DX,DY,WORLD_W,WORLD_H,WorldFrame,panTransform,tint} from './FrameWorld';
import {CommandArt,MemoryArt} from './HardwareArt';
import {isOurCell,MUTE_BEATS,MUTE_SECONDS,PIXELS,rasterCell,TARGET,TRIANGLE,viewState} from './MuteStory';

const VIEW={x:57,y:560,w:966,h:870};
const tri=TRIANGLE.p.map(([x,y])=>`${x},${y}`).join(' ');
const stepTexts=['Выбор клеток','Цвет','Готовый кадр'];
const neighbors=QUIET_CELLS.filter(c=>!isOurCell(c.col,c.row)&&rasterCell(c.col,c.row)&&c.row>=5&&c.row<=13);
const darkTexture=(col:number,row:number)=>tint(COLORS.inkSoft,COLORS.fillDark,.18+((col*17+row*13)%6)*.084);
const group=(col:number,row:number)=>col<=17?0:col>=21?1:row>=10?2:3;

const ProgressBar=({step}:{step:number})=><g>
  {stepTexts.map((s,i)=>{
    const x=67+317*i,live=i<=step;
    return <g key={s}>
      <rect x={x} y="497" width="294" height="4" rx="2" fill={i===step?COLORS.inkSoft:COLORS.fillDark} opacity={i===step?1:.71}/>
      <SvgLabel purpose="ui-label" x={x} y="536" fill={live?COLORS.ink:COLORS.inkSoft} fontFamily={FONT} fontWeight={i===step?800:650} fontSize="33">{s}</SvgLabel>
    </g>;
  })}
</g>;

const PixelSwatch=({light}:{light:number})=><g>
  <rect x="-7" y="-7" width="146" height="146" rx="9" fill={COLORS.bg} stroke={COLORS.inkSoft} strokeWidth="2.8"/>
  {PIXELS.map(c=><rect key={c.i} x={(c.col-18)*44+.7} y={(c.row-7)*44+.7} width="42.6" height="42.6"
    fill={tint(darkTexture(c.col,c.row),c.color,light)} stroke={COLORS.inkSoft} strokeWidth="1.25" strokeOpacity=".47"/>)}
</g>;

const LightReadout=({light,opacity}:{light:number;opacity:number})=><g opacity={opacity}>
  <SvgLabel purpose="chart-label" x="314" y="1460" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontWeight="730" fontSize="37">Без света</SvgLabel>
  <g transform="translate(248 1492)"><PixelSwatch light={0}/></g>
  <path d="M470 1557h136m-22-17 22 17-22 17" stroke={COLORS.inkSoft} strokeWidth="3.6" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
  <SvgLabel purpose="chart-label" x="764" y="1460" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontWeight="730" fontSize="37">С учётом света</SvgLabel>
  <g transform="translate(698 1492)"><PixelSwatch light={light}/></g>
</g>;

const Target=({zoom,showLabel,alpha=1}:{zoom:number;showLabel:number;alpha?:number})=>
  <g opacity={alpha}>
    <rect x={TARGET.x} y={TARGET.y} width={TARGET.w} height={TARGET.h} rx={4/zoom} fill="none" stroke={COLORS.bg} strokeWidth={12/zoom}/>
    <rect x={TARGET.x} y={TARGET.y} width={TARGET.w} height={TARGET.h} rx={4/zoom} fill="none" stroke={COLORS.accent} strokeWidth={7.8/zoom}/>
    <g opacity={showLabel}>
      <path d={`M${TARGET.x+TARGET.w} ${TARGET.y}l${29/zoom} ${-31/zoom}h${20/zoom}`} fill="none" stroke={COLORS.bg} strokeWidth={8/zoom}/>
      <path d={`M${TARGET.x+TARGET.w} ${TARGET.y}l${29/zoom} ${-31/zoom}h${20/zoom}`} fill="none" stroke={COLORS.accent} strokeWidth={3.1/zoom}/>
      <SvgLabel purpose="callout" x={TARGET.x+TARGET.w+58/zoom} y={TARGET.y-19/zoom} fill={COLORS.ink} paintOrder="stroke" stroke={COLORS.bg} strokeWidth={8/zoom}
        fontFamily={FONT} fontSize={37/zoom} fontWeight="800">Этот участок</SvgLabel>
    </g>
  </g>;

const LandShot=({t}: {t:number})=>{
  const v=viewState(t);
  const isPipeline=t>=14.5;
  const shading=t>=21&&t<27.8, parallel=t>=27.8&&t<33.4;
  const packing=t>=33.4&&t<40, display=t>=40&&t<46;
  const grid=cue(t,14.82,17.0)*(1-cue(t,33.2,34.75));
  const outlines=cue(t,15.87,18.05)*(1-cue(t,32.10,34.0));
  const darkWorld=cue(t,14.55,17.32)*(1-cue(t,33.3,36.78))*.79;
  const light=cue(t,22.64,25.45);
  const coat=cue(t,33.4,34.5)*(1-cue(t,40.2,44.08));
  const picture=cue(t,34.1,39.82);
  const panelAlpha=1-cue(t,39.98,44.32);
  const pan=panTransform(v.pan);
  const transform=`translate(${v.x} ${v.y}) scale(${v.zoom})`;
  return <>
    <defs>
      <clipPath id="mute-viewport"><rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} rx="22"/></clipPath>
      <clipPath id="mute-board"><rect width={WORLD_W} height={WORLD_H} rx="14"/></clipPath>
      <pattern id="mute-grid" width={DX} height={DY} patternUnits="userSpaceOnUse"><path d={`M0 ${DY}V0H${DX}`} fill="none" stroke={COLORS.inkSoft} strokeWidth=".66" opacity=".53"/></pattern>
    </defs>
    <g clipPath="url(#mute-viewport)">
      <g transform={transform}>
        <WorldFrame id="mute-land" pan={v.pan} border quiet/>
        {isPipeline&&<g clipPath="url(#mute-board)">
          {darkWorld>.001&&<rect width={WORLD_W} height={WORLD_H} fill={COLORS.bg} opacity={darkWorld}/>}
          {grid>.001&&<rect width={WORLD_W} height={WORLD_H} fill="url(#mute-grid)" opacity={grid}/>}
          {outlines>.001&&<polygon points={tri} fill="none" stroke={COLORS.ink} strokeWidth="1.24" strokeLinejoin="round" opacity={outlines}/>}
          {t<35.9&&<>
            {neighbors.map((c)=>{
              const g=group(c.col,c.row);
              const fill=cue(t,28.22+(g===3?.67:0)+(c.i%6)*.11,31.0+(c.i%6)*.13);
              const amount=.46*cue(t,17.75,20.07)-.17*cue(t,21.12,23.05)+fill*.54;
              return <rect key={c.i} x={c.x+.66} y={c.y+.66} width={DX-1.32} height={DY-1.32} opacity={amount*(1-cue(t,33.3,35.88))}
                fill={tint(COLORS.fillDark,c.color,fill)} stroke={COLORS.inkSoft} strokeWidth=".20" strokeOpacity=".49"/>;
            })}
            {PIXELS.map((c,i)=>{
              const a=cue(t,18.0+i*.107,19.12+i*.103);
              const unlit=tint(tint(COLORS.fillLight,COLORS.fillDark,a),darkTexture(c.col,c.row),cue(t,21.25,22.64));
              return <rect key={c.i} x={c.x+.7} y={c.y+.7} width={DX-1.4} height={DY-1.4}
                fill={tint(unlit,c.color,light)} stroke={COLORS.inkSoft} strokeWidth=".47" opacity=".95"/>;
            })}
          </>}
          {(packing||display)&&coat>.001&&<>
            <rect width={WORLD_W} height={WORLD_H} fill={COLORS.fillLight} opacity={coat*.89}/>
            <g opacity={coat}>
              {QUIET_CELLS.map(c=>{
                const opacity=isOurCell(c.col,c.row)?1:cue(picture,c.i/QUIET_CELLS.length*.56,c.i/QUIET_CELLS.length*.56+.34);
                return opacity>.002?<rect key={c.i} x={c.x+.64} y={c.y+.64} width={DX-1.28} height={DY-1.28} fill={c.color} opacity={opacity}/>:null;
              })}
            </g>
          </>}
        </g>}
        <g transform={`translate(${pan.x} ${pan.y}) scale(${pan.s})`}>
          <Target zoom={v.zoom*pan.s} showLabel={t<4?cue(t,.62,1.55):0} alpha={1-.57*cue(t,46.4,48.4)}/>
        </g>
      </g>
    </g>
    {shading&&<LightReadout light={light} opacity={cue(t,21.14,21.7)*(1-cue(t,27.23,27.8))}/>}
    {packing&&<rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} rx="22" stroke={COLORS.fillDark} strokeWidth="1.6" fill="none" opacity={panelAlpha*.42}/>}
    {display&&<g opacity={cue(t,40,40.55)*(1-cue(t,43.89,45.68))}>
      <path d="M126 1398H954" stroke={COLORS.fillDark} strokeWidth="3"/>
      <path d={`M126 1398H${126+828*cue(t,40.18,44.08)}`} stroke={COLORS.inkSoft} strokeWidth="4.6" strokeLinecap="round"/>
    </g>}
    {parallel&&<g opacity={cue(t,29.3,31.46)}>
      <FrontalCaption x="540" y="1502" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontWeight="760" fontSize="39">Соседние клетки меняются вместе</FrontalCaption>
    </g>}
  </>;
};

export const GpuMute:React.FC=()=>{
  const frame=useCurrentFrame(),{fps}=useVideoConfig(),t=frame/fps;
  const beat=[...MUTE_BEATS].reverse().find(x=>t>=x.at)??MUTE_BEATS[0];
  const level=t<14.5?-1:t<21?0:t<33.4?1:2;
  const command=t>=4&&t<9.1,memory=t>=9.1&&t<14.5;
  return <AnatomyStage>
    <style>{FE_MATERIAL_CSS}</style>
    <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img" aria-label="Как видеокарта закрашивает пиксели одного участка горы и собирает кадр">
      <defs><pattern id="mute-dots" width="42" height="42" patternUnits="userSpaceOnUse"><circle cx="21" cy="21" r="1.5" fill={COLORS.inkSoft} opacity=".12"/></pattern></defs>
      <rect width="1080" height="1920" fill={COLORS.bg}/>
      <rect x="49" y="566" width="982" height="930" rx="24" fill="url(#mute-dots)" opacity={command||memory?1:.55}/>
      {command?<CommandArt quiet p={clamp((t-4)/5.1)}/>:memory?<MemoryArt quiet p={clamp((t-9.1)/5.4)}/>:<LandShot t={t}/>}
      {level>=0&&<ProgressBar step={level}/>}
      <SvgLabel purpose="chapter-mark" x="68" y="168" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="30" fontWeight="800" letterSpacing="2.55">{beat.tag}</SvgLabel>
      <path d="M66 207H1016" stroke={COLORS.inkSoft} strokeWidth="2.3" opacity=".52"/>
    </svg>
    <div style={{position:'absolute',top:236,left:66,right:105,fontFamily:FONT,color:COLORS.ink,pointerEvents:'none'}}>
      <div style={{fontWeight:800,fontSize:beat.title.length>27?77:86,lineHeight:1.04,letterSpacing:-1.55}}>
        {beat.title}
      </div>
      <div style={{marginTop:16,color:COLORS.inkSoft,fontSize:37,fontWeight:700,lineHeight:1.09}}>
        {beat.detail}
      </div>
    </div>
  </AnatomyStage>;
};

export {MUTE_SECONDS};
