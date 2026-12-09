import {K} from '../../lib/assembly';
import {COLORS as C} from '../../theme/tokens';
import {carryContour,causalProgress,visiblePayoff,Point2} from '../../lib/causalMotion';
import {DX,DY,QUIET_CELLS} from '../gpu-feature/FrameWorld';
import {face,focus,isCovered} from './GpuEventStory';

export const CAUSAL_DEMO_START=13.9;
export const CAUSAL_DEMO_SECONDS=10.8;
export const HANDOFF_CUT=16.5;
export const CELL_CUE={trigger:21.08,payoff:22.12,readUntil:24.7};
const centroid=face.p.reduce(([a,b],[x,y]):[number,number]=>[a+x/3,b+y/3],[0,0]);
const icon=(t:number):Point2[]=>face.p.map(([x,y])=>[337+(x-centroid[0])*.25,626+42*causalProgress(t,14.04,14.87)+(y-centroid[1])*.25]);
const hill:Point2[]=face.p.map(([x,y])=>[125+.83*x,377+.83*y]);

export const handoffGridPoint=(x:number,y:number):[number,number]=>[69+2.085*(x-10*DX),918+2.085*(y-3*DY)];
const onGrid=face.p.map(([x,y])=>handoffGridPoint(x,y));
export function handoffContourAt(t:number){
  const lifted=carryContour(icon(t),hill,causalProgress(t,15.02,16.35));
  return carryContour(lifted,onGrid,causalProgress(t,18.16,CELL_CUE.trigger));
}
export const selectedSample=QUIET_CELLS.filter(c=>c.col>=focus.col&&c.col<focus.col+3&&c.row>=focus.row&&c.row<focus.row+3&&
  isCovered(c.x+DX/2,c.y+DY/2));
export const handoffTileState=(t:number)=>visiblePayoff(t,CELL_CUE);
export const HANDOFF_COPY=[
  {at:13.9,words:['Форма приходит','из видеопамяти'],focus:0},
  {at:15.10,words:['Как из формы','получаются пиксели?'],focus:1},
  {at:16.5,words:['Вот тот же','треугольник'],focus:1},
  {at:18.3,words:['Опускаем его','на сетку'],focus:0},
  {at:21.08,words:['Клетки под гранью','отмечаются'],focus:1},
  {at:22.15,words:['Девять клеток','из отмеченных'],focus:0},
] as const;

export const CarryGem=({t}:{t:number})=>{
  const before=causalProgress(t,14.06,14.50);
  const scene=causalProgress(t,16.9,18.25);
  const fill=causalProgress(t,18.36,20.68);
  const opacity=before*(1-causalProgress(t,21.08,21.62));
  if(opacity<.003)return null;
  const p=handoffContourAt(t);
  return <g opacity={opacity}>
    <path d={K.pathOf(p.map(([x,y]):[number,number]=>[x,y]),true)} fill={C.wallLeft}
      fillOpacity={fill*.85+scene*.12} stroke={C.bg} strokeWidth="10" strokeLinejoin="round"/>
    <path d={K.pathOf(p.map(([x,y]):[number,number]=>[x,y]),true)} fill="none"
      stroke={C.accent} strokeLinejoin="round" strokeWidth="5.6"/>
    {p.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={8-before} fill={C.accent} stroke={C.bg} strokeWidth="2.8"/>)}
  </g>;
};
