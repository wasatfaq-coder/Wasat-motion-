import {SvgLabel} from '../../components/SvgCopy';
import {COLORS, TYPE} from '../../theme/tokens';
import {MOUNTAIN} from './FrameWorld';

export const FONT=TYPE.family+',Arial,sans-serif';
export type P2=[number,number];
const d=(list:P2[])=>list.map(([x,y])=>`${x},${y}`).join(' ');
const MESH=MOUNTAIN;
export {WorldFrame as GameArt} from './FrameWorld';

const mix=(a:number,b:number,q:number)=>a+(b-a)*q;
export const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export const ease=(n:number)=>{const a=clamp(n);return a*a*(3-2*a);};
export const cue=(t:number,a:number,b:number)=>ease((t-a)/(b-a));
export const morph=(a:number,b:number,p:number)=>mix(a,b,ease(p));
const write=(label:string,x:number,y:number,hot=false)=><SvgLabel purpose="callout" x={x} y={y} fill={hot?COLORS.accent:COLORS.ink} fontFamily={FONT} fontSize={34} fontWeight={700} textAnchor="middle">{label}</SvgLabel>;

export const MeshArt=({p}:{p:number})=><g transform="translate(52 560)">
  <rect x="0" y="0" width="975" height="602" rx="26" fill={COLORS.fillMid} stroke={COLORS.fillDark} strokeWidth="2.5"/>
  <g transform="translate(0 96) scale(.972 1.16)">
    {MESH.map((m,i)=>{
      const inPlace=cue(p,.11+i*.027,.74+i*.024);
      const points=m.p.map(([x,y],j)=>[Math.max(14,Math.min(970,45+.89*x+(i%3-1)*52*(1-inPlace)+((j*91+i*23)%97-48)*.47*(1-inPlace))),y+(100-43*(i%4))*(1-inPlace)] as P2);
      const fill=cue(p,.32+i*.028,.86+i*.012);
      return <g key={i}>
        <polygon points={d(points)} fill={m.color} fillOpacity={fill} stroke={COLORS.ink} strokeWidth="2.8" strokeLinejoin="round"/>
        {points.map(([x,y],j)=><circle key={j} cx={x} cy={y} r="4.8" fill={COLORS.accent} opacity={Math.max(.15,1-fill*.7)}/>)}
      </g>;
    })}
    <circle cx="752" cy="110" r="47" fill={COLORS.accent} opacity={cue(p,.69,.97)}/>
  </g>
  <path d="M58 535H914" stroke={COLORS.inkSoft} strokeWidth="1.6" opacity=".7"/>
  <g opacity={1-cue(p,.37,.45)}>{write('Вершины',489,574)}</g>
  <g opacity={cue(p,.45,.53)}>{write('Треугольники',489,574)}</g>
</g>;
