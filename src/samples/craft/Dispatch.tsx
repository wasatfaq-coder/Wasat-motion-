import {useCurrentFrame} from 'remotion';
import {SvgLabel} from '../../components/SvgCopy';
import {Kit} from '../../lib/anatomy';
import {artView} from '../../lib/anatomy-art';
import {K, type Point3} from '../../lib/assembly';
import {FORMAT} from '../../theme/format';
import {COLORS as C, SHADOW, STROKE} from '../../theme/tokens';
import {StudyFrame} from './StudyFrame';
import {
  DISPATCH,
  DISPATCH_SECONDS,
  PROJECT,
  dispatchPoint,
  dispatchProgress,
  dispatchState,
} from './Dispatch.parts';

export {DISPATCH_SECONDS};
const point = (p: Point3) => K.iso(p, PROJECT);
const footprint = (
  [
    [0, 0, 0],
    [124, 0, 0],
    [124, 68, 0],
    [0, 68, 0],
  ] as Point3[]
).map(point);
const xs = footprint.map(([x]) => x),
  ys = footprint.map(([, y]) => y);
const view = artView([
  Math.min(...xs) - 4,
  Math.min(...ys) - 40,
  Math.max(...xs) + 4,
  Math.max(...ys) + SHADOW.drop + 5,
]);
const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
const states = [
  ['01   /   ПОДАЧА', 'Две порции работы', 'На каждой каретке лежит жетон.'],
  ['02   /   ДВИЖЕНИЕ', 'Два пути одновременно', 'У каждой каретки своя направляющая.'],
  ['03   /   РЕЗУЛЬТАТ', 'Оба жетона на месте', 'Каждая каретка включила свой сигнал.'],
];

// Number the actual carrier centres at entry and the lens centres once docked.
// Callouts are screen-space. One framing holds the whole stroke of both lanes.
export function dispatchStudy(frame: number) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= DISPATCH_SECONDS * FORMAT.fps)
    throw Error('Outside dispatch study');
  const t = frame / FORMAT.fps;
  const state = dispatchState(dispatchProgress(t));
  const finished = state['lane-b'] === 1;
  const chapter = finished ? 2 : t < 2.32 ? 0 : 1;
  const lanes = (['a', 'b'] as const).map((id, i) => {
    const y = 16 + i * 29;
    const lens = point([113.5, y + 2.7, 18.15]);
    const tile = point(dispatchPoint('tile-' + id, [23.15, y + 3.8, 16.8], state));
    const [u, v] = finished ? lens : tile;
    const x = view.x + (u - centerX) * view.scale,
      py = view.y + (v - view.focus) * view.scale;
    const sign = i === 0 ? 1 : -1;
    return {id, lens, lit: state['lane-' + id] === 1, x, y: py, tx: x + sign * 64, ty: py - sign * (i === 0 ? 172 : 233)};
  });
  return {state, lanes, chapter, view};
}
export function Dispatch() {
  const {state, lanes, chapter} = dispatchStudy(useCurrentFrame());
  const [label, title, note] = states[chapter];
  return (
    <StudyFrame title={title} note={note} label={label}>
      <g transform={view.transform}>
        <polygon
          points={footprint.map((p) => p.join(',')).join(' ')}
          transform={`translate(0 ${SHADOW.drop})`}
          fill={SHADOW.color}
          opacity={SHADOW.opacity}
        />
        <Kit svg={DISPATCH.svg(state)} />
        {lanes.map(
          ({id, lens: [x, y], lit}) =>
            lit && (
              <g key={id} data-signal={id}>
                <circle cx={x} cy={y} r="19" stroke={C.accent} strokeWidth={STROKE.main} fill="none" />
                <circle cx={x} cy={y} r="7" fill={C.accent} />
              </g>
            ),
        )}
      </g>
      {chapter !== 1 &&
        lanes.map(({id, x, y, tx, ty, lit}, i) => {
          const color = lit ? C.accent : C.ink;
          return (
            <g key={id}>
              <path d={`M${x} ${y}L${tx} ${ty}`} fill="none" stroke={color} strokeWidth={STROKE.secondary} />
              <circle cx={x} cy={y} r="5" fill={color} />
              <circle cx={tx} cy={ty} r="27" fill={C.fillLight} stroke={color} strokeWidth={STROKE.main} />
              <SvgLabel
                purpose="callout"
                x={tx}
                y={ty + 11}
                textAnchor="middle"
                fontSize="32"
                fontWeight="680"
                fill={C.ink}
              >
                {i + 1}
              </SvgLabel>
            </g>
          );
        })}
    </StudyFrame>
  );
}
