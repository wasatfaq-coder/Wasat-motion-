import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame, pacedTravel} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {FONT, TimeFrameShell} from '../lib/TimeStage';

export const Scene03SurveyEvidence: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const barP = pacedTravel(frame, 12, 490);
  const active = frame >= 330;

  // Real qualitative contrast reported in Wittmann & Lehnhoff (2005, N=1865, ages 14-94):
  // Past-year ratings show minimal age trend; past-10-year ratings rise clearly with age (strongest increase up to ~50s).
  const groups = [
    {label: '20–29 лет', pastYear: 0.56, pastDecade: 0.42},
    {label: '30–49 лет', pastYear: 0.58, pastDecade: 0.64},
    {label: '50–69 лет', pastYear: 0.61, pastDecade: 0.81},
    {label: '70+ лет', pastYear: 0.60, pastDecade: 0.84},
  ];

  return (
    <AnatomyStage>
    <TimeFrameShell
      chapter="03 / ЧТО ПОКАЗАЛИ ОПРОСЫ"
      title="Год схож, десятилетие быстрее"
      subtitle="Опрос 1 865 человек (Wittmann & Lehnhoff, 2005)"
      progress={(scene.from + local) / (scene.episodeFrames ?? 3240)}
      badge="ДАННЫЕ ОПРОСА · N = 1 865"
      statusCode="10 ЛЕТ"
      statusLabel={active ? 'РАЗРЫВ ✓' : 'ЗАМЕР'}
      caption={active ? 'Оценка года ровная, а 10 лет растут с возрастом' : 'Сравниваем ответы про прошлый год и 10 лет'}
      active={active}
    >
      {/* Top chart: Past Year (nearly flat) */}
      <g transform="translate(76 554)">
        <rect width="928" height="368" rx="20" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4" />
        <SvgLabel purpose="chart-label" x="32" y="50" fill={COLORS.ink} fontFamily={FONT} fontSize="29" fontWeight="800">
          ПРОШЛЫЙ ГОД
        </SvgLabel>
        <SvgLabel purpose="chart-label" x="896" y="50" textAnchor="end" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="750">
          Возрастной сдвиг слабый
        </SvgLabel>
        <path d="M32 72H896" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {groups.map((g, idx) => {
          const y = 112 + idx * 60;
          const w = 540 * g.pastYear * barP;
          return (
            <g key={g.label} transform={`translate(32 ${y})`}>
              <SvgLabel purpose="chart-label" x="0" y="24" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="750">
                {g.label}
              </SvgLabel>
              <rect x="178" y="2" width="540" height="28" rx="14" fill={COLORS.fillLight} stroke={COLORS.inkSoft} strokeWidth="2" />
              <rect x="178" y="2" width={w} height="28" rx="14" fill={COLORS.inkSoft} />
              <SvgLabel purpose="object-marking" x="860" y="24" textAnchor="end" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="22" fontWeight="750">
                сходство
              </SvgLabel>
            </g>
          );
        })}
      </g>

      {/* Bottom chart: Past 10 Years (clear upward shift with age) */}
      <g transform="translate(76 958)">
        <rect width="928" height="398" rx="20" fill={COLORS.bg} stroke={COLORS.accent} strokeWidth="4.5" />
        <SvgLabel purpose="chart-label" x="32" y="50" fill={COLORS.ink} fontFamily={FONT} fontSize="29" fontWeight="800">
          ПРОШЛЫЕ 10 ЛЕТ
        </SvgLabel>
        <SvgLabel purpose="chart-label" x="896" y="50" textAnchor="end" fill={COLORS.accent} fontFamily={FONT} fontSize="23" fontWeight="800">
          Заметно быстрее у старших
        </SvgLabel>
        <path d="M32 72H896" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {groups.map((g, idx) => {
          const y = 114 + idx * 62;
          const w = 540 * g.pastDecade * barP;
          const hi = idx >= 2;
          return (
            <g key={g.label} transform={`translate(32 ${y})`}>
              <SvgLabel purpose="chart-label" x="0" y="24" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="750">
                {g.label}
              </SvgLabel>
              <rect x="178" y="2" width="540" height="28" rx="14" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
              <rect x="178" y="2" width={w} height="28" rx="14" fill={hi ? COLORS.accent : COLORS.ink} />
              <SvgLabel purpose="chart-value" x="860" y="24" textAnchor="end" fill={hi ? COLORS.accent : COLORS.ink} fontFamily={FONT} fontSize="22" fontWeight="800">
                {hi ? 'быстрее' : 'умеренно'}
              </SvgLabel>
            </g>
          );
        })}
      </g>
    </TimeFrameShell>
    </AnatomyStage>
  );
};
