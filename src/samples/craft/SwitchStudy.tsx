import {useCurrentFrame} from 'remotion';
import {StudyFrame, studyView} from './StudyFrame';
import {AnatomySwitch} from '../../components/AnatomySwitch';
import {switchPose, switchSeconds} from '../../lib/anatomy-switch';
import {FORMAT} from '../../theme/format';

export const switchFrames = FORMAT.fps * switchSeconds;
const copy = [
  ['01   /   НАЖАТИЕ', 'Почему лампа', 'загорается?', 'Пластина соединяет два контакта.'],
  ['02   /   РАЗБОРКА', 'Что внутри', 'кнопки?', 'Шток передаёт усилие на пластину.'],
  ['03   /   СБОРКА', 'Как кнопка', 'возвращается?', 'Пружина поднимает шток с пластиной.'],
  ['04   /   СХЕМА', 'Упростим', 'рисунок', 'Оставим контакты и пластину.'],
  ['05   /   ЦЕПЬ', 'Когда идёт', 'ток?', 'Пока пластина касается обоих контактов.'],
];
// Hold framing through each press. Move it only for disassembly and the
// schematic, keeping the arrow, meter, filament rays and wiring in view.
export function switchStudy(frame: number) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= switchFrames)
    throw Error('Frame outside switch study');
  const t = frame / FORMAT.fps;
  const pose = switchPose(t);
  const view = studyView(448, 74 + 170 * pose.diagram, 1226 + pose.base);
  return {t, pose, ...view};
}
export function SwitchStudy() {
  const {t, pose, x, y, scale, focus} = switchStudy(useCurrentFrame());
  const [label, a, b, note] = copy[t < 2.9 ? 0 : t < 4.85 ? 1 : t < 6.55 ? 2 : t < 8 ? 3 : 4];
  return (
    <StudyFrame title={a + ' ' + b} note={note} label={label}>
      <g transform={`translate(${x} ${y}) scale(${scale}) translate(0 ${-focus})`}>
        <AnatomySwitch pose={pose} />
      </g>
    </StudyFrame>
  );
}
