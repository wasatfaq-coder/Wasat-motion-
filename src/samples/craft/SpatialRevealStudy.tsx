import {useCurrentFrame} from 'remotion';
import {revealSvg} from '../../lib/anatomy-spatial-reveal';
import {StudyFrame} from './StudyFrame';
import {SpatialShotArtwork,SpatialCallout} from '../../components/AnatomySpatialShot';

export const revealCopy=[
  ['01 / КОРПУС','Что под крышкой?','Два вала в корпусе.'],
  ['02 / РАЗБОРКА','Открываем корпус','Открываем доступ к зубьям.'],
  ['03 / ПЕРЕДАЧА','Зубья передают вращение','Второе колесо идёт медленнее.'],
  ['04 / РАКУРС','То же колесо','Метка вращается с валом.'],
  ['05 / СБОРКА','Возвращаем корпус','Оси остаются на месте.'],
] as const;
export function SpatialRevealFrame({frame,muteCopy=false}:{frame:number;muteCopy?:boolean}){
  const s=revealSvg(frame);
  const [label,title,note]=revealCopy[s.phase];
  return <StudyFrame title={muteCopy?'':title} note={muteCopy?'':note} label={label} hideCopy={muteCopy}>
    <SpatialShotArtwork shot={s}/>
    {!muteCopy&&<SpatialCallout pin={s.pin} label="Метка вала"/>}
  </StudyFrame>;
}
export function SpatialRevealStudy(){return <SpatialRevealFrame frame={useCurrentFrame()}/>;}
