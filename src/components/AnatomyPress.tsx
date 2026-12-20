import {COLORS as C} from '../theme/tokens';
import {SHADE as S} from '../theme/anatomy';

export type PressState = {feed: number; down: number; lift: number; exit: number};
export function pressPose({feed, down, lift, exit}: PressState) {
  if (
    [feed, down, lift, exit].some((v) => !Number.isFinite(v) || v < 0 || v > 1) ||
    (down > 0 && feed < 1) ||
    (lift > 0 && down < 1) ||
    (exit > 0 && lift < 1)
  )
    throw new Error('Feed, press, release and eject in order');
  const stroke = down - lift;
  return {cardX: 124 + 276 * feed + 273 * exit, bottom: 365 + 135 * stroke, marked: down === 1, stroke};
}

const Rivet = ({x, y}: {x: number; y: number}) => (
  <g transform={`translate(${x} ${y})`} strokeWidth="2.4">
    <circle r="8" fill={S.s1} />
    <path d="M-4 4L4-4" />
  </g>
);

const Plinth = ({x, y, w, h, d}: {x: number; y: number; w: number; h: number; d: number}) => (
  <g transform={`translate(${x} ${y})`}>
    <path d={`M0 0l${d} ${-d * 0.6}h${w}l${-d} ${d * 0.6}Z`} fill={S.top} />
    <path d={`M${w} 0l${d} ${-d * 0.6}v${h}l${-d} ${d * 0.6}Z`} fill={S.s0} />
    <rect width={w} height={h} fill={S.s2} />
  </g>
);

// One carrier from feed to ejection. The mark is part of the sheet after contact.
export const AnatomyPress = ({state}: {state: PressState}) => {
  const {cardX, bottom, marked, stroke} = pressPose(state);
  return (
    <g stroke={C.ink} strokeWidth="3.6" strokeLinejoin="round" strokeLinecap="round" fill="none">
      <ellipse cx="430" cy="608" rx="356" ry="33" fill={C.ink} opacity=".10" stroke="none" />
      {[62, 623].map((x) => (
        <Plinth key={x} x={x} y={578} w={88} h={25} d={46} />
      ))}
      <Plinth x={7} y={549} w={728} h={36} d={104} />
      <path d="M12 557H728" stroke={S.top} />
      {[34, 205, 541, 703].map((x) => (
        <Rivet key={x} x={x} y={568} />
      ))}
      <Plinth x={361} y={180} w={170} h={307} d={41} />
      <path d="M381 191V463H509V191Z" fill={S.s1} />
      {[397, 488].map((x) => (
        <rect key={x} x={x} y="222" width="12" height="213" fill={S.s0} strokeWidth="2" />
      ))}
      <Plinth x={6} y={537} w={728} h={12} d={104} />
      {Array.from({length: 18}, (_, i) => (
        <path key={i} d={`M${18 + 40 * i} 533l83-50`} stroke={S.s0} strokeWidth="2" />
      ))}
      <g transform={`translate(${cardX} 500)`}>
        <path d="M-132 29L-57-21H132L57 29Z" fill={S.s0} />
        <path d="M-132 25L-57-25H132L57 25Z" fill={C.fillLight} />
        <path d="M-106 19L-49-19H106L49 19Z" stroke={S.s0} strokeWidth="2" />
        {marked && stroke < 1 && (
          <g transform="matrix(1 0 -.5 .44 0 0)" stroke={C.accent} strokeWidth="7">
            <circle r="34" />
            <path d="M-17 0l12 12 23-26" />
          </g>
        )}
      </g>
      <ellipse
        cx="400"
        cy="501"
        rx={72 - stroke * 15}
        ry="17"
        stroke="none"
        fill={C.ink}
        opacity={0.06 + 0.18 * stroke}
      />
      <g transform={`translate(400 ${bottom})`}>
        <rect x="-28" y="-273" width="56" height="218" fill={S.s1} />
        <path d="M-14-268V-61" stroke={S.top} strokeWidth="8" />
        <path d="M13-268V-61" stroke={S.s0} strokeWidth="6" />
        <rect x="-53" y="-85" width="106" height="31" rx="6" fill={S.s2} />
        <Rivet x={-34} y={-70} />
        <Rivet x={34} y={-70} />
        <path d="M-70-25H70V-12Q70 1 0 1T-70-12Z" fill={C.accent} />
        <path d="M-84-50H84V-25C84-5-84-5-84-25Z" fill={S.s1} />
        <ellipse cy="-50" rx="84" ry="14" fill={S.top} />
        <path d="M-48-57V-49Q0-34 48-49V-57Z" fill={S.s0} />
      </g>
      <Plinth x={284} y={108} w={234} h={116} d={70} />
      <rect x="298" y="122" width="206" height="87" rx="8" fill={S.s3} />
      {[316, 486].map((x) => (
        <g key={x}>
          <Rivet x={x} y={141} />
          <Rivet x={x} y={190} />
        </g>
      ))}
      {Array.from({length: 6}, (_, i) => (
        <path key={i} d={`M${356 + 17 * i} 145v40`} strokeWidth="6" stroke={C.inkSoft} />
      ))}
      <Plinth x={337} y={224} w={125} h={22} d={18} />
    </g>
  );
};
