import {useCurrentFrame} from 'remotion';
import {DetailLens} from '../../components/DetailLens';
import {SvgLabel} from '../../components/SvgCopy';
import {assertCascadeCausality, cascadeConfig, cascadePose} from '../../lib/anatomy-cascade';
import type {P3} from '../../lib/iso';
import {SHADE as S} from '../../theme/anatomy';
import {COLORS as C, STROKE} from '../../theme/tokens';
import {StudyFrame} from './StudyFrame';

export const cascadeFrames = cascadeConfig.frames;

const COPY = [
  ['01   /   СИГНАЛ', 'Импульс идёт к приводу', 'Сначала срабатывает привод, затем замок.'],
  ['02   /   ПРИВОД', 'Шток доходит до упора', 'Прижим смыкается с деталью без зазора.'],
  ['03   /   ПОДТВЕРЖДЕНИЕ', 'Вторая ветвь фиксирует итог', 'После задержки стрелка фиксирует ход.'],
  ['04   /   ВОЗВРАТ', 'Привод отходит назад', 'Оттиск остаётся, цепи в покое.'],
] as const;

export function cascadeStudy(frame: number) {
  const pose = cascadePose(frame);
  if (frame === cascadeConfig.frames - 1) {
    assertCascadeCausality([cascadePose(0), cascadePose(pose.driveArrival - 1), cascadePose(240), pose]);
  }
  return pose;
}

function Trace({path}: {path: readonly P3[]}) {
  const points = path.map((p) => `${p[0]},${p[1]}`).join(' ');
  return (
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      <polyline points={points} stroke={C.ink} strokeWidth={STROKE.main * 5} />
      <polyline points={points} stroke={S.s0} strokeWidth={STROKE.main * 3.2} />
      <polyline points={points} stroke={S.top} strokeWidth={STROKE.secondary} />
    </g>
  );
}

export function CascadeFrame({frame}: {frame: number}) {
  const pose = cascadeStudy(frame);
  const [label, title, note] = COPY[pose.chapter];
  const [piston, rod, yoke, clamp] = pose.seats;
  const dots = [pose.signal.trunk, ...pose.signal.branches.map((b) => b.point)].filter((p): p is P3 => p !== null);
  const {rig, trunk, driveBranch, lockBranch} = cascadeConfig;
  const ax = rig.axis;
  const needleAngle = -55 + 110 * pose.gaugeNeedle;

  return (
    <StudyFrame title={title} note={note} label={label}>
      <g transform={pose.view.transform}>
        <g id="cascade-unit" stroke={C.ink} strokeLinejoin="round" strokeLinecap="round">
          <ellipse cx={ax} cy={922} rx="145" ry="16" fill={S.s1} opacity="0.35" stroke="none" />
          <ellipse cx={690} cy={922} rx="86" ry="12" fill={S.s1} opacity="0.35" stroke="none" />

          <Trace path={trunk} />
          <Trace path={driveBranch} />
          <Trace path={lockBranch} />
          <circle cx={460} cy={320} r="14" fill={S.top} strokeWidth={STROKE.main} />

          <g transform="translate(180 320)">
            <rect x="-54" y="-44" width="108" height="88" rx="8" fill={S.s2} strokeWidth={STROKE.main} />
            <rect x="-38" y="-28" width="76" height="56" rx="4" fill={frame >= 30 ? S.top : C.fillDark} strokeWidth={STROKE.secondary} />
            <path d="M-24 6h14v-18h14v24h18" fill="none" stroke={frame >= 30 ? C.accent : C.inkSoft} strokeWidth={STROKE.main} />
          </g>

          <rect x={ax - 62} y={rig.boreStart - 10} width="124" height={rig.guideStart - rig.boreStart + 10} rx="8" fill={S.s0} strokeWidth={STROKE.main} />
          <rect x={ax - 44} y={rig.boreStart} width="88" height={rig.guideStart - rig.boreStart} fill={S.top} strokeWidth={STROKE.secondary} />
          <rect x={ax - 34} y={rig.guideStart} width="68" height={rig.guideEnd - rig.guideStart} rx="4" fill={S.s2} strokeWidth={STROKE.main} />

          <rect
            x={ax - 36}
            y={rig.boreStart - 22 + pose.coilCueY}
            width="72"
            height="14"
            rx="4"
            fill={pose.signal.branches[0].received ? C.accent : S.s1}
            strokeWidth={STROKE.secondary}
          />

          <rect data-cascade="piston" x={ax - 41} y={piston.top} width="82" height={piston.length} rx="3" fill={S.s2} strokeWidth={STROKE.main} />
          <rect data-cascade="rod" x={ax - 12} y={rod.top} width="24" height={rod.length} fill={S.top} strokeWidth={STROKE.main} />
          <rect data-cascade="yoke" x={ax - 46} y={yoke.top} width="92" height={yoke.length} rx="5" fill={S.s1} strokeWidth={STROKE.main} />
          <path
            data-cascade="clamp"
            d={`M${ax - 56} ${clamp.top}H${ax + 56}V${clamp.bottom - 10}L${ax + 42} ${clamp.bottom}H${ax - 42}L${ax - 56} ${clamp.bottom - 10}Z`}
            fill={pose.clamped ? C.accent : S.s0}
            strokeWidth={STROKE.main}
          />

          <rect x={ax - 120} y={rig.stop + 24} width="240" height="32" rx="6" fill={S.s2} strokeWidth={STROKE.main} />
          <rect x={ax - 84} y={rig.stop} width="168" height="24" rx="4" fill={S.top} strokeWidth={STROKE.main} />
          {pose.stampDepth > 0 && (
            <rect
              data-cascade="stamp"
              x={ax - 42}
              y={rig.stop}
              width="84"
              height="9"
              rx="2"
              fill={C.accent}
              strokeWidth={STROKE.secondary}
            />
          )}

          <g transform="translate(690 835)">
            <rect x="-72" y="-68" width="144" height="148" rx="10" fill={S.s0} strokeWidth={STROKE.main} />
            <circle cx="0" cy="-10" r="46" fill={S.top} strokeWidth={STROKE.main} />
            <path d="M-32 -10a32 32 0 0 1 64 0" fill="none" stroke={C.inkSoft} strokeWidth={STROKE.secondary} />
            <g transform={`translate(0 -10) rotate(${needleAngle})`}>
              <path d="M0 6V-34" stroke={pose.interlockEngaged ? C.accent : C.ink} strokeWidth={STROKE.main} />
              <circle r="6" fill={C.ink} stroke="none" />
            </g>
            <circle cx="0" cy="54" r="10" fill={pose.interlockEngaged ? C.accent : S.s2} strokeWidth={STROKE.secondary} />
            <SvgLabel purpose="object-marking" x="0" y="114" textAnchor="middle" fontSize="22" fontWeight="650" fill={C.inkSoft}>
              КОНТРОЛЬ
            </SvgLabel>
          </g>

          {dots.map(([x, y], i) => (
            <g key={i} data-cascade="pulse">
              <circle cx={x} cy={y} r="13" fill={C.accent} strokeWidth={STROKE.main} />
              <circle cx={x - 3} cy={y - 3} r="3.5" fill={S.top} stroke="none" />
            </g>
          ))}
        </g>
      </g>

      <DetailLens inset={pose.view.inset} clipPath="url(#cascade-detail)">
        <use href="#cascade-unit" />
      </DetailLens>
    </StudyFrame>
  );
}

export function CascadeStudy() {
  return <CascadeFrame frame={useCurrentFrame()} />;
}
