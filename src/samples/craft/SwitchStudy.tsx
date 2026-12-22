import {useCurrentFrame} from 'remotion';
import {StudyFrame, studyView} from './StudyFrame';
import {AnatomySwitch} from '../../components/AnatomySwitch';
import {explodedView, morphContour, switchPose, switchSeconds, switchSize} from '../../lib/anatomy-switch';
import {FORMAT} from '../../theme/format';
import {COLORS as C, STROKE} from '../../theme/tokens';

export const switchFrames = FORMAT.fps * switchSeconds;

// A gap gauge stays level with both mating faces. Route it outside the
// support during disassembly and bring it inward for the circuit diagram.
function gapGauge(p: ReturnType<typeof switchPose>) {
  if (p.closed) return null;
  const {gauge: [offset]} = explodedView(
    [{id: 'gauge', offset: [48, 0], from: 0, until: 0.6}], p.exploded,
  );
  const {contactX} = switchSize;
  const edge = (width: number, outer: number) => [
    [contactX + width, p.edge], [outer + offset, p.edge],
    [outer + offset, p.terminal], [contactX + 36, p.terminal],
  ] as const;
  const points = morphContour(edge(68, 340), edge(24, 246), p.diagram);
  return {points, opacity: Math.min(1, (p.terminal - p.edge) / 18)};
}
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
  return {t, pose, gauge: gapGauge(pose), ...view};
}
export function SwitchStudy() {
  const {t, pose, gauge, x, y, scale, focus} = switchStudy(useCurrentFrame());
  const [label, a, b, note] = copy[t < 2.9 ? 0 : t < 4.85 ? 1 : t < 6.55 ? 2 : t < 8 ? 3 : 4];
  return (
    <StudyFrame title={a + ' ' + b} note={note} label={label}>
      <g transform={`translate(${x} ${y}) scale(${scale}) translate(0 ${-focus})`}>
        <AnatomySwitch pose={pose} />
        {gauge && (
          <g data-contact-gap="" opacity={gauge.opacity} fill="none" strokeLinecap="round">
            <polyline points={gauge.points.map(p => p.join(',')).join(' ')}
              stroke={C.fillLight} strokeWidth={3 * STROKE.secondary} />
            <polyline points={gauge.points.map(p => p.join(',')).join(' ')}
              stroke={C.inkSoft} strokeWidth={STROKE.secondary} />
            {gauge.points.slice(1, 3).map(([gx, gy], i) => (
              <path key={i} d={`M${gx - 8} ${gy + 8}l16 -16`} stroke={C.ink} strokeWidth={STROKE.main} />
            ))}
          </g>
        )}
      </g>
    </StudyFrame>
  );
}
