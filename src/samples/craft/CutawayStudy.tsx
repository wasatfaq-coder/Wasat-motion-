import {useCurrentFrame} from 'remotion';
import {DetailLens} from '../../components/DetailLens';
import {SvgLabel} from '../../components/SvgCopy';
import {Kit} from '../../lib/anatomy';
import {
  assertReassemblyMatch,
  assertViewCutContinuity,
  buildCutawayAssembly,
  cutawayConfig,
  cutawayFrameLayout,
  cutawayState,
} from '../../lib/anatomy-cutaway';
import {COLORS as C, STROKE} from '../../theme/tokens';
import {StudyFrame} from './StudyFrame';

export const cutawayFrames = cutawayConfig.frames;

const COPY = [
  ['01   /   ОБЩИЙ ВИД', 'Корпус закрыт', 'Редуктор собран, крышка на посадке.'],
  ['02   /   РАЗРЕЗ 3D', 'Крышка и стенка открыты', 'Сечение открывает зацепление зубьев.'],
  ['03   /   КРУПНЫЙ ПЛАН', 'Точка контакта зубьев', 'Увеличение ведёт узел без разрыва.'],
  ['04   /   РАКУРС 60°', 'Склейка на ракурс 60°', 'Та же фаза, опора и привязка выносок.'],
  ['05   /   СБОРКА', 'Возврат на посадку', 'Корпус закрывается без смещения осей.'],
] as const;

export function cutawayStudy(frame: number) {
  const layout = cutawayFrameLayout(frame);
  if (frame === cutawayConfig.viewCutIn) {
    assertViewCutContinuity(cutawayFrameLayout(frame - 1), layout);
  }
  if (frame === cutawayConfig.frames - 1) {
    assertReassemblyMatch(cutawayState(0), layout.state);
  }
  return layout;
}

export function CutawayFrame({frame}: {frame: number}) {
  const layout = cutawayStudy(frame);
  const {state, view, meshScreen, indexScreen} = layout;
  const {svg} = buildCutawayAssembly(state);
  const [label, title, note] = COPY[state.chapter];
  const [mx, my] = meshScreen;
  const [ix, iy] = indexScreen;
  const showCallout = state.cutOpen > 0.7 && state.lensOpen < 0.15;

  return (
    <StudyFrame title={title} note={note} label={label}>
      <g transform={view.transform}>
        <g id="cutaway-unit">
          <Kit svg={svg} />
        </g>
      </g>
      {showCallout && (
        <g data-cutaway-callout="" pointerEvents="none">
          <path
            d={`M${mx.toFixed(1)} ${my.toFixed(1)}L${(mx + 108).toFixed(1)} ${(my - 352).toFixed(1)}H${(mx + 318).toFixed(1)}`}
            fill="none"
            stroke={C.ink}
            strokeWidth={STROKE.secondary}
            strokeLinecap="round"
          />
          <circle cx={mx} cy={my} r="7" fill={C.accent} stroke={C.ink} strokeWidth={STROKE.secondary} />
          <SvgLabel
            purpose="callout"
            x={mx + 116}
            y={my - 364}
            fontSize="28"
            fontWeight="650"
            fill={C.ink}
          >
            {state.azimuth === 60 ? 'Зацепление (60°)' : 'Зацепление (45°)'}
          </SvgLabel>
          <circle cx={ix} cy={iy} r="5" fill={C.fillLight} stroke={C.ink} strokeWidth={STROKE.micro} />
        </g>
      )}
      <DetailLens inset={view.inset} clipPath="url(#cutaway-lens)">
        <use href="#cutaway-unit" />
      </DetailLens>
    </StudyFrame>
  );
}

export function CutawayStudy() {
  return <CutawayFrame frame={useCurrentFrame()} />;
}
