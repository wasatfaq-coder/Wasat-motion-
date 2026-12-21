import {COLORS as C, STROKE, SHADOW} from '../theme/tokens';
import {SHADE as S} from '../theme/anatomy';
import {crank as D, type CrankPose} from '../lib/anatomy-crank';

const {axisX: x, axisY: y, radius: r, span: L, rail, halfSlot, shoe} = D;
const Bolt = ({a, b, size = 9}: {a: number; b: number; size?: number}) => (
  <g transform={`translate(${a} ${b})`} strokeWidth={STROKE.secondary}>
    <circle r={size + 3} fill={S.s1} />
    <circle r={size} fill={S.top} />
    <path d={`M${-size * 0.55} ${size * 0.55}l${size * 1.1} ${-size * 1.1}`} />
  </g>
);

function Stand() {
  return (
    <g data-rig="stand">
      <ellipse cx={x} cy="947" rx="329" ry="25" fill={SHADOW.color} opacity={SHADOW.opacity} stroke="none" />
      <path d="M106 898H694L711 915V939H89V915Z" fill={S.s1} />
      <path d="M92 915H708" stroke={S.top} strokeWidth={2 * STROKE.secondary} />
      <path
        d="M154 898L190 842L238 401V60Q238 22 276 22H524Q562 22 562 60V401L610 842L646 898Z"
        fill={S.s2}
      />
      <path d="M188 894L226 829L267 398V52H533V398L574 829L612 894Z" fill={S.s0} />
      <path d="M276 403H524L555 612H245Z" fill={S.s1} />
      <path d="M281 395V53H519V395Z" fill={S.s0} />
      <path d="M340 55H460V405H340Z" fill={S.s1} />
      <path d="M400 64V412" stroke={S.s2} strokeWidth={2 * STROKE.main} strokeDasharray="16 14" />
      {[1, -1].map((sign) => (
        <g key={sign} transform={`translate(${x} 0) scale(${sign} 1)`}>
          <path d={`M${rail} 51H130V415H${rail}Z`} fill={S.s3} />
          <path d="M102 57V408" stroke={S.s0} strokeWidth={2 * STROKE.main} />
          <path d="M136 68V393" stroke={S.top} strokeWidth={2 * STROKE.secondary} />
          {[74, 232, 392].map((v) => (
            <Bolt key={v} a={117} b={v} size={7} />
          ))}
          <path d="M174 865L227 836L253 886H158Z" fill={S.s2} />
          <Bolt a={214} b={869} />
          <Bolt a={267} b={918} size={8} />
          <path d="M139 429L175 565" stroke={S.top} strokeWidth={2 * STROKE.main} />
        </g>
      ))}
      <circle cx={x} cy={y} r="232" fill={S.s1} />
      <circle cx={x} cy={y} r="219" fill={S.s0} />
      <circle cx={x} cy={y} r="205" fill={S.s3} />
      <circle cx={x} cy={y} r="73" fill={S.s0} />
    </g>
  );
}

function Wheel({angle}: {angle: number}) {
  return (
    <g data-rig="wheel" transform={`translate(${x} ${y}) rotate(${(angle * 180) / Math.PI})`}>
      <circle r="207" fill={S.s2} />
      <circle r="195" fill="none" stroke={S.top} strokeWidth={2 * STROKE.main} />
      <circle r="179" fill={S.s0} />
      <circle r="168" fill={S.s3} />
      {Array.from({length: 6}, (_, i) => (
        <g key={i} transform={`rotate(${i * 60})`}>
          <path d="M-34 -42L-22 -154Q-20 -171 -43 -174L43 -174Q20 -171 22 -154L34 -42Z" fill={S.s2} />
          <path d="M-13 -67L-9 -143Q0 -155 9 -143L13 -67Z" fill={S.s1} strokeWidth={STROKE.micro} />
          <path d="M-25 -50L-16 -157" stroke={S.top} strokeWidth={STROKE.main} />
          <Bolt a={0} b={-191} size={6} />
        </g>
      ))}
      <path d="M-50 47L-96 105Q0 171 96 105L50 47Z" fill={S.s0} />
      <path d="M-68 100Q0 138 68 100" stroke={S.s3} strokeWidth={2 * STROKE.main} />
      <path d="M-45 0L-35 -118A35 35 0 0 1 35 -118L45 0Z" fill={S.s1} />
      <circle r="55" fill={S.s2} />
      <circle r="40" fill={S.s0} />
      <circle r="31" fill={S.s3} />
      <path d="M-7 -30V-18H7V-30" fill={S.s1} />
      <circle r="15" fill={S.s1} />
      <circle cy={-r} r="33" fill={S.s0} />
    </g>
  );
}

function Carriage({sliderY}: {sliderY: number}) {
  return (
    <g data-rig="slider" transform={`translate(${x} ${sliderY})`}>
      <rect x={-rail} y="-48" width={2 * rail} height="96" rx="6" fill={S.s2} />
      <path d="M-87 -35H87M-87 35H87" stroke={S.top} strokeWidth={2 * STROKE.secondary} />
      <path d="M-72 -46V46M72 -46V46" />
      {[1, -1].map((i) => (
        <g key={i}>
          <Bolt a={55 * i} b={-17} size={7} />
          <Bolt a={55 * i} b={17} size={7} />
        </g>
      ))}
    </g>
  );
}

function ConnectingRod({sliderY, tilt}: CrankPose) {
  return (
    <g data-rig="link" transform={`translate(${x} ${sliderY}) rotate(${(tilt * 180) / Math.PI})`}>
      <path d={`M-28 0L-18 76L-22 ${L - 70}L-37 ${L}H37L22 ${L - 70}L18 76L28 0Z`} fill={S.s2} />
      <rect x="-9" y="51" width="18" height={L - 112} rx="9" strokeWidth={STROKE.secondary} fill={S.s0} />
      <path d={`M-13 68L-16 ${L - 71}`} stroke={S.top} strokeWidth={STROKE.main} />
      <circle r="36" fill={S.s1} />
      <circle r="26" fill={S.top} />
      <Bolt a={0} b={0} size={14} />
      <circle cy={L} r="45" fill={S.s2} />
      <path d={`M-44 ${L}H44`} />
      <circle cy={L} r="33" fill={S.s0} />
    </g>
  );
}

function SlottedYoke({sliderY, dx}: CrankPose) {
  return (
    <g data-rig="link" transform={`translate(${x} ${sliderY})`}>
      <rect x="-23" width="46" height={L - shoe - 15} fill={S.s2} />
      <path d={`M-12 0V${L - shoe - 16}`} stroke={S.top} strokeWidth={2 * STROKE.main} />
      <rect x="-43" y="-24" width="86" height="48" rx="5" fill={S.s1} />
      <Bolt a={-21} b={0} />
      <Bolt a={21} b={0} />
      <g transform={`translate(0 ${L})`}>
        <path d="M-63 -56L-21 -99H21L63 -56Z" fill={S.s1} />
        <path
          d={`M-187 -56H187V56H-187Z M${-halfSlot} ${-shoe}H${halfSlot}V${shoe}H${-halfSlot}Z`}
          fill={S.s2}
          fillRule="evenodd"
        />
        <path d="M-159 -46H159M-159 44H159" stroke={S.top} strokeWidth={STROKE.main} />
        <Bolt a={-174} b={0} size={6} />
        <Bolt a={174} b={0} size={6} />
        <g data-rig="shoe" transform={`translate(${dx} 0)`}>
          <rect x={-shoe} y={-shoe} width={2 * shoe} height={2 * shoe} rx="4" fill={S.s0} />
          <circle r="28" fill={S.s3} />
        </g>
      </g>
    </g>
  );
}

// Components share one world frame. The pin cap stays in front of its bearing.
export function AnatomyCrank({pose}: {pose: CrankPose}) {
  return (
    <g stroke={C.ink} fill="none" strokeWidth={STROKE.main} strokeLinejoin="round" strokeLinecap="round">
      <Stand />
      <Wheel angle={pose.angle} />
      <Carriage sliderY={pose.sliderY} />
      {pose.kind === 'rod' ? <ConnectingRod {...pose} /> : <SlottedYoke {...pose} />}
      <g
        data-rig="pin"
        transform={`translate(${x + pose.dx} ${pose.pinY}) rotate(${(pose.angle * 180) / Math.PI})`}
      >
        <circle r="23" fill={C.accent} />
        <circle r="14" fill="none" stroke={S.litShade} strokeWidth={STROKE.secondary} />
        <path d="M-8 0H8" stroke={S.top} strokeWidth={STROKE.main} />
      </g>
    </g>
  );
}
