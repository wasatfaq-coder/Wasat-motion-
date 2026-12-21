import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import React from 'react';
import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {AnatomyStage, Kit} from '../../lib/anatomy';
import {K, Point3} from '../../lib/assembly';
import {COLORS, TYPE} from '../../theme/tokens';
import {DISPATCH, PROJECT, dispatchPoint, dispatchProgress, dispatchState} from './Dispatch.parts';

export {DISPATCH_SECONDS} from './Dispatch.parts';
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const ease = (n: number) => n * n * (3 - 2 * n);
const phase = (t: number, from: number, to: number) => ease(interpolate(t, [from, to], [0,1], clamp));
const point = (p: Point3) => K.iso(p, PROJECT);
const note = {fontSize: 41, fontWeight: 600, fontFamily: TYPE.family + ', Arial, sans-serif', fill: COLORS.ink};
const states = [
  {time:0, headline:['Две порции', 'работы'], tag:'Жетоны на двух каретках'},
  {time:2.45, headline:['Обе каретки', 'едут сразу'], tag:'Работа идёт параллельно'},
  {time:7.45, headline:['Две задачи', 'готовы'], tag:'У каждой дорожки свой выход'},
];

export const Dispatch: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const state = dispatchState(dispatchProgress(t));
  const card = states[t < states[1].time ? 0 : t < states[2].time ? 1 : 2];
  const entry = phase(t,card.time,card.time+.28);
  const a = point(dispatchPoint('tile-a',[23,20,16.9],state));
  const b = point(dispatchPoint('tile-b',[23,49,16.9],state));
  const outA = point([113.5,18.7,18.15]);
  const outB = point([113.5,47.7,18.15]);
  const racks = t < 2.45 ? [a,b] : [outA,outB];
  const viewScale = 1.16 + 0.045 * phase(t,2.1,7.7) - 0.045 * phase(t,9.3,11.8);
  const cx = 402, cy = 718;
  return <AnatomyStage>
    <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img" aria-label="Вымышленный станок: две каретки движутся одновременно по отдельным направляющим">
      <defs>
        <pattern id="craftGrid" width="48" height="48" patternUnits="userSpaceOnUse"><circle cx="24" cy="24" r="1.8" fill={COLORS.inkSoft} opacity=".27"/></pattern>
        <radialGradient id="craftGround"><stop offset="0" stopColor={COLORS.ink} stopOpacity=".17"/><stop offset="1" stopColor={COLORS.ink} stopOpacity="0"/></radialGradient>
      </defs>
      <rect width="1080" height="1920" fill={COLORS.bg}/>
      <rect x="44" y="575" width="992" height="765" rx="28" fill="url(#craftGrid)"/>
      <ellipse cx="535" cy="1145" rx="470" ry="153" fill="url(#craftGround)"/>
      <path d="M66 183H1014" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".54"/>
      <SvgLabel purpose="chapter-mark" x="66" y="157" {...note} fontSize="35" letterSpacing="3">ANATOMY / ДЕТАЛЬ 01</SvgLabel>
      <g opacity={Math.max(.15,entry)}>
        <FrontalCaption x="66" y="305" {...note} fontSize="99" fontWeight="800">{card.headline[0]}</FrontalCaption>
        <FrontalCaption x="66" y="411" {...note} fontSize="99" fontWeight="800">{card.headline[1]}</FrontalCaption>
        <FrontalCaption x="69" y="512" {...note} fontSize="43" fill={COLORS.inkSoft}>{card.tag}</FrontalCaption>
      </g>
      <g transform={`translate(${cx} ${cy}) scale(${viewScale})`}>
        <Kit svg={DISPATCH.svg(state)}/>
        {([['lane-a',outA],['lane-b',outB]] as const).map(([k,p]) => {
          const lit = phase(state[k],.993,1);
          return <g opacity={lit} key={k}>
            <circle cx={p[0]} cy={p[1]} r="16" stroke={COLORS.accent} strokeWidth="2.5" fill="none"/>
            <circle cx={p[0]} cy={p[1]} r="5.6" fill={COLORS.accent}/>
          </g>;
        })}
      </g>
      {(t < 2.45 || t >= 7.6) && racks.map(([x,y],i) => {
        const color = t >= 7.6 ? COLORS.accent : COLORS.ink;
        const x1 = cx+x*viewScale, y1 = cy+y*viewScale;
        const dx = i ? -85 : 107;
        const dy = i ? 110 : -114;
        return <g key={i} opacity={t >= 7.6 ? phase(t,7.6,8.05) : 1 - phase(t,2.1,2.44)}>
          <path d={`M${x1} ${y1} l${dx*.52} ${dy} h${dx*.48}`} fill="none" stroke={color} strokeWidth="2.5"/>
          <circle cx={x1} cy={y1} r="5" fill={color}/>
          <circle cx={x1+dx} cy={y1+dy} r="23" fill={COLORS.bg} stroke={color} strokeWidth="2.5"/>
          <SvgLabel purpose="callout" x={x1+dx} y={y1+dy+9} textAnchor="middle" {...note} fontSize="28">{i+1}</SvgLabel>
        </g>;
      })}
    </svg>
  </AnatomyStage>;
};
