import {useCurrentFrame} from 'remotion';
import {StudyFrame} from './StudyFrame';
import {signalNetwork} from '../../lib/anatomy-signal';
import {COLORS as C, STROKE} from '../../theme/tokens';
import {SHADE as S} from '../../theme/anatomy';
import {FORMAT} from '../../theme/format';
import type {P3} from '../../lib/iso';

const trunk: P3[] = [[484, 743, 0], [484, 870, 0]];
const left: P3[] = [[484, 870, 0], [262, 870, 0], [262, 1070, 0]];
const right: P3[] = [[484, 870, 0], [706, 870, 0], [706, 1070, 0]];
const network = signalNetwork(trunk, [
  {id: 'left', path: left, delay: 0}, {id: 'right', path: right, delay: 105},
], 60, 5);
export const signalFrames = 8 * FORMAT.fps;
export function signalStudy(frame: number) { return network.at(frame); }

function Node({x, y, active, source = false}: {x: number; y: number; active: boolean; source?: boolean}) {
  return <g transform={`translate(${x} ${y})`} stroke={C.ink} strokeWidth={STROKE.main} strokeLinejoin="round">
    <ellipse cx="0" cy="139" rx="135" ry="17" fill={S.s1} opacity=".35" stroke="none" />
    <path d="M-116 -78L-93 -99H139V99L116 120H-116Z" fill={S.s0} />
    <path d="M-116 -78L-93 -99H139L116 -78Z" fill={S.top} />
    <rect x="-116" y="-78" width="232" height="198" rx="8" fill={S.s2} />
    <rect x="-89" y="-50" width="178" height="126" rx="5" fill={S.s0} />
    <rect x="-81" y="-42" width="162" height="110" rx="3" fill={active ? S.top : C.fillDark} />
    {active && <path d={source ? "M-45 14H-13V-22H19V36H45" : "M-42 12L-11 38L46 -22"} fill="none" stroke={C.accent} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/>}
    {[-100, 100].flatMap(a => [-62, 104].map(b => <g key={a+','+b}>
      <circle cx={a} cy={b} r="6" fill={S.top}/><path d={`M${a-4} ${b+2}l8 -4`} strokeWidth={STROKE.secondary}/>
    </g>))}
    <path d="M-56 93H42" strokeWidth="6" strokeLinecap="round" stroke={C.inkSoft}/>
    <circle cx="81" cy="93" r="8" fill={active?C.accent:S.s1}/>
  </g>;
}
function Trace({path}: {path: P3[]}) {
  const points = path.map(p => p.slice(0, 2).join(',')).join(' ');
  return <g fill="none" strokeLinejoin="round" strokeLinecap="round">
    <polyline points={points} stroke={C.ink} strokeWidth="24"/>
    <polyline points={points} stroke={S.s0} strokeWidth="17"/>
    <polyline points={points} stroke={S.top} strokeWidth="4"/>
  </g>;
}
export function SignalFrame({frame}: {frame: number}) {
  const s = signalStudy(frame);
  const a = s.branches[0].received, b = s.branches[1].received;
  const note = frame < network.split ? 'Команда идёт к разветвлению.' :
    !a ? 'Первый путь передаёт команду.' :
    !b ? 'Первый ответил. Второй ещё ждёт.' : 'Оба устройства получили команду.';
  const dots = [s.trunk, ...s.branches.map(v => v.point)].filter((p): p is P3 => p !== null);
  return <StudyFrame title="Одна команда, два ответа" note={note} label="УСЛОВНАЯ СХЕМА">
    <Trace path={trunk}/><Trace path={left}/><Trace path={right}/>
    <circle cx="484" cy="870" r="18" stroke={C.ink} strokeWidth={STROKE.main} fill={S.top}/>
    <Node x={484} y={623} active={frame >= 60} source/>
    <Node x={262} y={1148} active={a}/><Node x={706} y={1148} active={b}/>
    {dots.map(([x,y],i) => <g key={i}><circle cx={x} cy={y} r="15" fill={C.accent} stroke={C.ink} strokeWidth={STROKE.main}/>
      <circle cx={x-4} cy={y-4} r="4" fill={S.top}/></g>)}
  </StudyFrame>;
}
export function SignalStudy() { return <SignalFrame frame={useCurrentFrame()}/>; }
