import {useCurrentFrame} from 'remotion';
import {AnatomyStage, Kit, anatomyProjection, toRoom} from '../../lib/anatomy';
import {Assembly} from '../../lib/assembly';
import {crowd, type Figure} from '../../lib/crowd';
import {strideLength} from '../../lib/crowd-stride';
import {FORMAT} from '../../theme/format';
import {COLORS as C} from '../../theme/tokens';
import {camFit, boxCorners, RoomSvg, screenOf} from '../../lib/camera';
import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import type {P3} from '../../lib/iso';

export const majorityFrames = 22 * FORMAT.fps;
const k = 10, P = anatomyProjection(k);
const bounds = boxCorners([-2.3,-1.4,0],[4.6,4.4,1.9]);
const cam = camFit(bounds,{fill:.98,rect:{x0:70,x1:900,y0:510,y1:1300}});
const ease = (value:number) => {
  const v=Math.min(1,Math.max(0,value));
  return v*v*(3-2*v);
};
const project = (x:number,y:number) => screenOf(cam,toRoom([x,y,0],k));
const stepAt = (progress:number,length:number) =>
  progress>0 && progress<1 ? progress*length/strideLength%1 : undefined;

export function majorityPose(frame:number) {
  // The same fork, with a cut back to the moment of choice for each alternative.
  const scene=frame<570?0:frame<960?1:2;
  const peers = [0,1,2].map(i=>{
    const f = ease((frame-40-i*27)/145);
    return {at:[-19+9*i,-10+26*f,0] as P3,yaw:Math.PI/2, step:stepAt(f,26), dark:i===1};
  });
  const start=[335,716,1060][scene];
  const look = ease((frame-start+110)/70);
  const move = ease((frame-start)/180);
  const dx=scene===2?2:-10;
  const turn=Math.atan2(-dx,25);
  const hero:Figure = {at:[16+dx*move,-9+25*move,0],
    yaw:Math.PI/2+.56*look+(turn-.56)*ease((frame-start+40)/40),
    step:stepAt(move,Math.hypot(dx,25)),lit:true};
  return {peers,hero,move,look,scene};
}

function Pathway({left,chosen}:{left:boolean;chosen:boolean}) {
  const [a,b]=left?[-24,9]:[11,26];
  const [x,y]=project((a+b)/2,31);
  const polygon=[project(a,2),project(b,2),project(b,26),project(a,26)];
  return <g>
    <polygon points={polygon.map(p=>p.join(',')).join(' ')} fill={C.floor} stroke={chosen?C.accent:C.inkSoft} strokeWidth={chosen?5:3}/>
    <g transform={`translate(${x} ${y+24})`}>
      <rect x="-73" y="-28" width="146" height="60" rx="8" fill={chosen?C.ink:C.fillLight} stroke={C.ink} strokeWidth="3.5"/>
      <SvgLabel purpose="object-marking" textAnchor="middle" y="16" fontWeight="700" fontSize="39" fill={chosen?C.fillLight:C.ink}>{left?'Путь А':'Путь Б'}</SvgLabel>
    </g>
  </g>;
}

export function MajorityFrame({frame}:{frame:number}) {
  const {peers,hero,move,scene}=majorityPose(frame);
  const a=new Assembly('majority',P,{role:'environment'});
  crowd(a,[...peers,hero],{lit:3});
  const [title,note,reason]=frame<225?['Куда идти на развилке?','Трое выбирают путь А.','']:
    scene===0?['Он не знает дороги','«Может, они знают короткий путь?»','Он доверяет выбору других.']:
    scene===1?['А если он знает дорогу?','«Мне на Б, но не хочу идти один».','Он хочет остаться с группой.']:
    ['Можно выбрать иначе','«Мне на Б. Встретимся позже».','Выбор группы можно не повторять.'];
  return <AnatomyStage>
    <RoomSvg cam={cam} under={<g fontFamily="Rubik,system-ui,sans-serif">
      <Pathway left chosen={move===1&&scene!==2}/>
      <Pathway left={false} chosen={move===1&&scene===2}/>
    </g>}><Kit svg={a.svg()}/></RoomSvg>
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" fontFamily="Rubik,system-ui,sans-serif" style={{position:'absolute',inset:0}}>
      <FrontalCaption x={70} y={330} fontSize={54} fontWeight={780} fill={C.ink}>{title}</FrontalCaption>
      <FrontalCaption x={70} y={402} fontSize={43} fill={C.inkSoft}>{note}</FrontalCaption>
      {reason&&<FrontalCaption x={70} y={1410} fontSize={40} fontWeight={600} fill={C.ink}>{reason}</FrontalCaption>}
    </svg>
  </AnatomyStage>;
}
export function MajorityStudy(){return <MajorityFrame frame={useCurrentFrame()}/>;}
