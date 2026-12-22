import {STROKE as W, COLORS as C, SHADOW} from '../theme/tokens';
import {SHADE as S} from '../theme/anatomy';
import {morphContour, switchSize as D, type switchPose, type Point2} from '../lib/anatomy-switch';
type Pose = ReturnType<typeof switchPose>;
const path = (a: Point2[]) => 'M' + a.map((p) => p.join(' ')).join('L') + 'Z';
const Screw = ({x, y}: {x: number; y: number}) => (
  <g transform={`translate(${x} ${y})`} strokeWidth={W.secondary}>
    <circle r="13" fill={S.s1} />
    <circle r="9" fill={S.top} />
    <path d="M-5 5L5-5" />
  </g>
);
function Coil({a, b, back}: {a: number; b: number; back: boolean}) {
  const count = 5,
    pitch = (b - a) / count;
  return (
    <g fill="none" strokeLinecap="round">
      {Array.from({length: count}, (_, i) => {
        const y = a + i * pitch;
        const d = back
          ? `M100 ${y + pitch / 2}C100 ${y + pitch * 0.85} -100 ${y + pitch * 0.7} -100 ${y + pitch}`
          : `M-100 ${y}C-100 ${y + pitch * 0.35} 100 ${y + pitch * 0.15} 100 ${y + pitch / 2}`;
        return (
          <g key={i}>
            <path data-section="coil" d={d} stroke={C.ink} strokeWidth={W.main * 4} />
            <path data-section="coil" d={d} stroke={back ? S.s0 : S.s3} strokeWidth={W.main * 2.4} />
          </g>
        );
      })}
    </g>
  );
}
const contact = (q: number) =>
  path(
    morphContour(
      [
        [-26, 0],
        [26, 0],
        [32, 9],
        [32, 80],
        [22, 86],
        [-22, 86],
        [-32, 80],
        [-32, 9],
      ],
      [
        [-8, 0],
        [8, 0],
        [21, 13],
        [21, 31],
        [8, 44],
        [-8, 44],
        [-21, 31],
        [-21, 13],
      ],
      q,
    ),
  );

// Cutaway of a normally open switch. In the schematic, terminal tops and
// the moving contact edge keep their exact Y coordinates.
export function AnatomySwitch({pose: p}: {pose: Pose}) {
  const q = p.diagram,
    detail = 1 - q;
  const plate = path(
    morphContour(
      [
        [-215, 0],
        [-215, -26],
        [-201, -36],
        [201, -36],
        [215, -26],
        [215, 0],
      ],
      [
        [-170, 0],
        [-170, -7],
        [-167, -10],
        [167, -10],
        [170, -7],
        [170, 0],
      ],
      q,
    ),
  );
  const wire = p.closed ? C.accent : C.inkSoft;
  return (
    <g stroke={C.ink} strokeWidth={W.main} strokeLinejoin="round" strokeLinecap="round" fill="none">
      {p.exploded > 0 && (
        <g opacity={p.exploded} strokeDasharray="9 12" stroke={C.inkSoft} strokeWidth={W.secondary}>
          <path d="M0 164V928M-154 583V934M154 583V934" />
        </g>
      )}
      <g opacity={detail}>
        {[-1, 1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <path d="M245 806V509H314V806Z" fill={S.s2} />
            <path d="M272 539V785" stroke={S.s0} strokeWidth={W.main * 3} />
            <path d="M48 538H314V566H48Z" fill={S.s1} />
            <path d="M48 541H241" stroke={S.top} />
            <Screw x={280} y={552} />
            <Screw x={280} y={777} />
          </g>
        ))}
        <Coil a={p.springTop} b={p.springBottom} back />
        <rect x="-45" y={p.capY + D.cap} width="90" height={p.stemBottom - p.capY - D.cap} fill={S.s2} />
        <path d={`M-24 ${p.capY + D.cap}V${p.stemBottom}`} stroke={S.top} strokeWidth={W.main * 3} />
        <rect x="-213" y={p.capY} width="426" height={D.cap} rx="22" fill={S.s2} />
        <path d={`M-190 ${p.capY + 14}H190`} stroke={S.top} strokeWidth={W.main * 2} />
        <Screw x={-177} y={p.capY + 42} />
        <Screw x={177} y={p.capY + 42} />
        <Coil a={p.springTop} b={p.springBottom} back={false} />
      </g>
      <g opacity={p.arrow} transform={`translate(0 ${p.forceY})`} stroke={C.accent} fill={C.accent}>
        <path d="M-9 -105H9V-43H37L0 0L-37 -43H-9Z" />
      </g>
      <g transform={`translate(0 ${p.base})`}>
        <g opacity={detail}>
          <ellipse cy="876" rx="335" ry="15" stroke="none" fill={SHADOW.color} opacity={SHADOW.opacity} />
          <rect x="-333" y="806" width="666" height="70" rx="9" fill={S.s2} />
          <path d="M-328 819H328" stroke={S.top} strokeWidth={W.main * 2} />
          <Screw x={-280} y={845} />
          <Screw x={280} y={845} />
        </g>
        <g stroke={wire} strokeWidth={W.main * 2}>
          <path d="M-154 755V936H-386V1012M-386 1052V1110H-65M154 755V936H386V1110H65" />
          <path d="M-432 1012H-340M-409 1052H-363" />
        </g>
        <g transform="translate(386 1032)">
          <circle r="58" fill={S.s1} />
          <circle r="49" fill={S.top} />
          {[-50, -25, 0, 25, 50].map((angle) => (
            <path key={angle} d="M0 -43V-35" transform={`rotate(${angle})`} />
          ))}
          <path
            d="M0 8V-37"
            transform={`rotate(${-50 + 100 * p.needle})`}
            strokeWidth={2 * W.main}
            stroke={C.accent}
          />
          <circle r="7" fill={C.ink} />
        </g>
        <circle cy="1110" r="95" fill={C.accent} stroke="none" opacity={p.heat * 0.14} />
        <circle cy="1110" r="65" fill={S.top} />
        <circle cy="1110" r="62" stroke="none" fill={C.accent} opacity={p.heat} />
        <path d="M-45 1065L45 1155M-45 1155L45 1065" strokeWidth={W.main * 1.6} />
        <g opacity={p.heat} transform="translate(0 1110)" stroke={C.accent} strokeWidth={W.main * 2}>
          {[-60, -30, 0, 30, 60, 120, 150, 180, 210, 240].map((a) => (
            <path key={a} transform={`rotate(${a})`} d="M0 -87V-111" />
          ))}
        </g>
      </g>
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${side * D.contactX} ${p.terminal})`}>
          <path data-terminal={side} d={contact(q)} fill={p.closed ? C.accent : S.s1} />
          <g opacity={detail}>
            <Screw x={0} y={43 - 20 * q} />
            <path d="M-21 10H21" stroke={S.top} />
          </g>
        </g>
      ))}
      <g transform={`translate(0 ${p.edge})`}>
        <g transform={`translate(0 ${-p.plateHeight})`} opacity={detail}>
          <path d="M-75 0V-24L-67 -32H67L75 -24V0Z" fill={S.s1} />
          <path d="M-62 -24H62" stroke={S.top} />
          <path d="M-41 -11H41" stroke={S.s0} strokeWidth={W.main * 2} />
        </g>
        <path data-switch="bridge" d={plate} fill={p.closed ? C.accent : S.s0} />
        <path d="M-152 -7H152" stroke={S.top} opacity={detail} />
        <path d="M0 -118V-8" stroke={C.ink} opacity={q} strokeWidth={W.main * 2} />
        <path d="M-76 -118H76" stroke={C.ink} opacity={q} strokeWidth={W.main * 3} />
      </g>
    </g>
  );
}
