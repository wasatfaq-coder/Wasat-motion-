import {useCurrentFrame} from 'remotion';
import {AnatomyStage} from '../../lib/anatomy';
import {AnatomySwitch} from '../../components/AnatomySwitch';
import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import {switchPose, switchSeconds} from '../../lib/anatomy-switch';
import {COLORS as C, STROKE} from '../../theme/tokens';
import {FORMAT} from '../../theme/format';

export const switchFrames = FORMAT.fps * switchSeconds;
const copy = [
  ['01   /   НАЖАТИЕ', 'Почему лампа', 'загорается?', 'Пластина соединяет два контакта.'],
  ['02   /   РАЗБОРКА', 'Что внутри', 'кнопки?', 'Шток передаёт усилие на пластину.'],
  ['03   /   СБОРКА', 'Как кнопка', 'возвращается?', 'Пружина поднимает шток с пластиной.'],
  ['04   /   СХЕМА', 'Упростим', 'рисунок', 'Оставим контакты и пластину.'],
  ['05   /   ЦЕПЬ', 'Когда идёт', 'ток?', 'Пока пластина касается обоих контактов.'],
];
export function SwitchStudy() {
  const t = useCurrentFrame() / FORMAT.fps;
  const pose = switchPose(t);
  const [label, a, b, note] = copy[t < 2.9 ? 0 : t < 4.85 ? 1 : t < 6.55 ? 2 : t < 8 ? 3 : 4];
  const scale = 1.02 + 0.075 * pose.diagram;
  return (
    <AnatomyStage>
      <svg width="100%" height="100%" viewBox="0 0 1080 1920" fontFamily="Rubik, system-ui, sans-serif">
        <rect width="1080" height="1920" fill={C.bg} />
        <path d="M66 142H130" stroke={C.accent} strokeWidth={2 * STROKE.main} strokeLinecap="round" />
        <SvgLabel
          purpose="chapter-mark"
          x="155"
          y="153"
          fontSize="33"
          letterSpacing="3"
          fontWeight="680"
          fill={C.inkSoft}
        >
          {label}
        </SvgLabel>
        <FrontalCaption x="62" y="269" fontSize="92" fontWeight="780" fill={C.ink}>
          {a}
        </FrontalCaption>
        <FrontalCaption x="62" y="363" fontSize="92" fontWeight="780" fill={C.ink}>
          {b}
        </FrontalCaption>
        <FrontalCaption x="66" y="424" fontSize="38" fontWeight="480" fill={C.inkSoft}>
          {note}
        </FrontalCaption>
        <g transform={`translate(540 ${468 - 250 * pose.diagram}) scale(${scale})`}>
          <AnatomySwitch pose={pose} />
        </g>
      </svg>
    </AnatomyStage>
  );
}
