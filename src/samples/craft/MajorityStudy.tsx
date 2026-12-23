import {useCurrentFrame} from 'remotion';
import {AnatomyStage, Kit, anatomyProjection, toRoom} from '../../lib/anatomy';
import {Assembly} from '../../lib/assembly';
import {crowd, type Figure} from '../../lib/crowd';
import {FORMAT} from '../../theme/format';
import {COLORS as C} from '../../theme/tokens';
import {camFit, boxCorners, RoomSvg, screenOf} from '../../lib/camera';
import {FrontalCaption} from '../../components/SvgCopy';
import type {P3} from '../../lib/iso';

export const majorityFrames = 10 * FORMAT.fps;
const k = 10, P = anatomyProjection(k);
const bounds = boxCorners([-2.3,-1.4,0],[4.6,4.1,1.9]);
const cam = camFit(bounds,{fill:.95,rect:{x0:70,x1:900,y0:550,y1:1340}});
const ease = (value:number) => {
  const v=Math.min(1,Math.max(0,value));
  return v*v*(3-2*v);
};
export function majorityPose(frame:number) {
  // A controlled example of one visible choice. The three peers take a
  // route first; the observer changes course only later.
  const peers = [0,1,2].map(i=>{
    const f = ease((frame-40-i*27)/145), walk=f>0&&f<1;
    return {at:[-19+9*i,-10+26*f,0] as P3,yaw:Math.PI/2, step:walk?f*4%1:undefined, dark:i===1};
  });
  const look = ease((frame-225)/70);
  const move = ease((frame-335)/180);
  const hero:Figure = {at:[16-12*move,-9+25*move,0],yaw:Math.PI/2+.56*look*(1-move)+.44*move,
    step:move>0&&move<1?move*4%1:undefined,lit:true};
  return {peers,hero,move,look};
}
export function MajorityFrame({frame}:{frame:number}) {
  const {peers,hero,move,look}=majorityPose(frame);
  const a=new Assembly('majority',P,{role:'environment'});
  crowd(a,[...peers,hero],{lit:3});
  const [x,y]=screenOf(cam,toRoom([-9,24,0],k));
  const [u,v]=screenOf(cam,toRoom([21,24,0],k));
  const note=frame<225?'Другие уже выбрали путь.':move===0?'Новый участник замечает их выбор.':'Он тоже выбирает этот путь.';
  return <AnatomyStage>
    <RoomSvg cam={cam}>
      <Kit svg={a.svg()}/>
    </RoomSvg>
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" fontFamily="Rubik,system-ui,sans-serif" style={{position:'absolute',inset:0}}>
      <FrontalCaption x={70} y={330} fontSize={54} fontWeight={780} fill={C.ink}>Почему идут за другими?</FrontalCaption>
      <FrontalCaption x={70} y={392} fontSize={38} fill={C.inkSoft}>{note}</FrontalCaption>
      <g transform={`translate(${x} ${y})`}><rect x="-55" y="-18" width="110" height="46" rx="8" fill={C.fillDark} stroke={C.ink} strokeWidth="3.5"/>
      <path d="M-12 17L12 -7M-9 -7H12V15" fill="none" stroke={C.inkSoft} strokeWidth="5"/></g>
      <g transform={`translate(${u} ${v})`}><rect x="-55" y="-18" width="110" height="46" rx="8" fill={C.fillDark} stroke={C.ink} strokeWidth="3.5"/>
      <path d="M-12 17L12 -7M-9 -7H12V15" fill="none" stroke={C.inkSoft} strokeWidth="5"/></g>
      {look===1&&move===1&&<FrontalCaption x={70} y={1433} fontSize={29} fill={C.inkSoft}>Возможная причина — доверие к чужому выбору.</FrontalCaption>}
    </svg>
  </AnatomyStage>;
}
export function MajorityStudy(){return <MajorityFrame frame={useCurrentFrame()}/>;}
