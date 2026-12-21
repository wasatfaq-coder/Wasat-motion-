import {COLORS as C, STROKE, SHADOW} from '../theme/tokens';
import {SHADE as S} from '../theme/anatomy';

import {linearDrive, type LinearDrive, type Seat} from '../lib/anatomy-linear-drive';

export const pressDrive = {
  axis: 400,
  boreStart: 26,
  guideStart: 207,
  guideEnd: 242,
  rest: 36,
  travel: 135,
  stop: 500,
  links: [
    {id: 'piston', length: 28},
    {id: 'rod', length: 199},
    {id: 'clamp', length: 32},
    {id: 'hub', length: 20},
    {id: 'plate', length: 26},
    {id: 'pad', length: 24},
  ],
} as const satisfies LinearDrive;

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
  const seats = linearDrive(pressDrive, stroke);
  const bottom = seats[seats.length - 1].bottom;
  const cardX = 124 + (pressDrive.axis - 124) * feed + 273 * exit;
  return {cardX, bottom, marked: down === 1, stroke, seats};
}

const Rivet = ({x, y}: {x: number; y: number}) => (
  <g transform={`translate(${x} ${y})`} strokeWidth={STROKE.secondary}>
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

// Front section of the cylinder is open. The guide covers the middle of
// the rod. Its full length stays constant through both strokes.
function Ram({seats}: {seats: Seat[]}) {
  const [piston, rod, clamp, hub, plate, pad] = seats;
  const y = (s: Seat) => s.top - piston.top;
  return (
    <g data-press="ram" transform={`translate(${piston.axis} ${piston.top})`}>
      <g data-press="pad" transform={`translate(0 ${y(pad)})`}>
        <path d={`M-70 0H70V${pad.length}a70 14 0 0 1 -140 0Z`} fill={C.accent} />
        <path d="M-69 15a69 14 0 0 0 138 0" stroke={S.litShade} strokeWidth={STROKE.micro} />
      </g>
      <g data-press="plate" transform={`translate(0 ${y(plate)})`}>
        <path d={`M-84 0H84V${plate.length}a84 16.8 0 0 1 -168 0Z`} fill={S.s1} />
        <path d="M-83 15a83 16.6 0 0 0 166 0" stroke={S.s3} strokeWidth={STROKE.secondary} />
        <ellipse rx="84" ry="16.8" fill={S.top} />
      </g>
      <g data-press="hub" transform={`translate(0 ${y(hub)})`}>
        <path d={`M-36 0H36V${hub.length}a36 7.2 0 0 1 -72 0Z`} fill={S.s0} />
        <path d="M-21 2V19" stroke={S.s3} strokeWidth={2 * STROKE.main} />
      </g>
      <g data-press="rod" transform={`translate(0 ${y(rod)})`}>
        <rect x="-24" width="48" height={rod.length} fill={S.s2} />
        <path d={`M-12 0V${rod.length}`} stroke={S.top} strokeWidth={2 * STROKE.main} />
        <path d={`M14 0V${rod.length}`} stroke={S.s0} strokeWidth={2 * STROKE.main} />
      </g>
      <g data-press="clamp" transform={`translate(0 ${y(clamp)})`}>
        <rect x="-53" width="106" height={clamp.length} rx="5" fill={S.s2} />
        <path d="M-12 4V28M12 4V28" stroke={S.s0} strokeWidth={STROKE.secondary} />
        <Rivet x={-35} y={clamp.length / 2} />
        <Rivet x={35} y={clamp.length / 2} />
      </g>
      <g data-press="piston">
        <rect x="-50" width="100" height={piston.length} rx="3" fill={S.s1} />
        <path d="M-49 8H49M-49 20H49" strokeWidth={STROKE.main} />
      </g>
    </g>
  );
}

function Frame() {
  const {axis, boreStart, guideStart} = pressDrive;
  return (
    <g data-press="frame">
      <Plinth x={548} y={107} w={110} h={344} d={38} />
      <path d="M565 130H641V434H565Z" fill={S.s1} />
      <path d="M584 147V416M622 147V416" stroke={S.s0} strokeWidth={2 * STROKE.main} />
      <Plinth x={528} y={451} w={147} h={22} d={42} />
      <Plinth x={391} y={42} w={267} h={78} d={38} />
      <path d="M480 120L548 188V120Z" fill={S.s0} />
      <Rivet x={566} y={80} />
      <Rivet x={636} y={80} />
      <Plinth x={axis - 87} y={8} w={174} h={guideStart - 8} d={39} />
      <rect x={axis - 50} y={boreStart} width="100" height={guideStart - boreStart} fill={S.s0} />
      <path d="M360 29V204M440 29V204" stroke={S.s1} strokeWidth={2 * STROKE.main} />
      {[332, 468].map((x) => (
        <g key={x}>
          <Rivet x={x} y={32} />
          <Rivet x={x} y={183} />
        </g>
      ))}
    </g>
  );
}

// Same die viewed on the bed (foreshortened) or face on in a detail callout.
export function PressSeal({front = false}: {front?: boolean}) {
  return (
    <g
      stroke={C.accent}
      strokeWidth={front ? 2 * STROKE.main : STROKE.main}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <ellipse rx="62" ry={front ? 62 : 12.4} />
      <path
        d={front ? 'M-32 0L-10 26L32 -26' : 'M-32 0L-10 5.2L32 -5.2'}
        strokeWidth={front ? 3 * STROKE.main : STROKE.main + STROKE.micro}
      />
    </g>
  );
}

// One carrier from feed to ejection. The mark is part of the sheet after contact.
export const AnatomyPress = ({state}: {state: PressState}) => {
  const {cardX, seats, marked, stroke} = pressPose(state);
  return (
    <g stroke={C.ink} strokeWidth={STROKE.main} strokeLinejoin="round" strokeLinecap="round" fill="none">
      <ellipse
        cx="430"
        cy="608"
        rx="356"
        ry="33"
        fill={SHADOW.color}
        opacity={SHADOW.opacity}
        stroke="none"
      />
      {[62, 623].map((x) => (
        <Plinth key={x} x={x} y={578} w={88} h={25} d={46} />
      ))}
      <Plinth x={-32} y={549} w={784} h={36} d={172} />
      <path d="M12 557H728" stroke={S.top} />
      {[34, 205, 541, 703].map((x) => (
        <Rivet key={x} x={x} y={568} />
      ))}
      <Frame />
      <Plinth x={-32} y={537} w={784} h={12} d={107} />
      {Array.from({length: 18}, (_, i) => (
        <path key={i} d={`M${18 + 40 * i} 533l83-50`} stroke={S.s0} strokeWidth={STROKE.micro} />
      ))}
      <g transform={`translate(${cardX} ${pressDrive.stop})`}>
        <path d="M-132 29L-57-21H132L57 29Z" fill={S.s0} />
        <path d="M-132 25L-57-25H132L57 25Z" fill={C.fillLight} />
        <path d="M-106 19L-49-19H106L49 19Z" stroke={S.s0} strokeWidth={STROKE.micro} />
        {marked && (
          <g data-press="print" stroke={C.accent} strokeWidth={STROKE.main}>
            <PressSeal />
          </g>
        )}
      </g>
      <ellipse
        data-press="shadow"
        cx={pressDrive.axis + 6 * (1 - stroke)}
        cy={pressDrive.stop + SHADOW.drop}
        rx={81 - stroke * 11}
        ry={19 - stroke * 5}
        stroke="none"
        fill={C.ink}
        opacity={SHADOW.opacityMin + stroke * (SHADOW.opacityMax - SHADOW.opacityMin)}
      />
      <Ram seats={seats} />
      <g data-press="guide" transform={`translate(${pressDrive.axis} ${pressDrive.guideStart})`}>
        <rect x="-87" width="174" height="19" fill={S.s1} />
        <rect
          x="-49"
          y="19"
          width="98"
          height={pressDrive.guideEnd - pressDrive.guideStart - 19}
          fill={S.s2}
        />
        <path d="M-45 26H45" stroke={S.s0} />
      </g>
    </g>
  );
};
