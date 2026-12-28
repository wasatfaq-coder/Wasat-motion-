import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame, pacedTravel, comparisonCards} from './layout.motion';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {FONT, MajorityFrameShell} from '../lib/MajorityStage';

export const Scene04MotiveContrast: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const [left, right] = comparisonCards(frame);
  const splitP = pacedTravel(frame, 20, 340);
  const active = frame >= 270;
  const barW = 340 * splitP;

  return (
    <AnatomyStage>
    <MajorityFrameShell
      chapter="04 / ДВА РАЗНЫХ МОТИВА"
      title="Один шаг — две причины"
      subtitle="Снаружи оба раза путь А, внутри разные задачи"
      progress={(scene.from + local) / (scene.episodeFrames ?? 2760)}
      badge="СРАВНЕНИЕ МОТИВОВ"
      statusCode="1 / 2"
      statusLabel={active ? 'РАЗЛИЧИЕ ✓' : 'СВЕРКА'}
      caption={active ? 'Подсказка при незнании и страх выделяться' : 'Сопоставляем оба перехода на путь А'}
      active={active}
    >
      {/* Top shared outer observation */}
      <g transform="translate(100 568)">
        <rect width="880" height="126" rx="18" fill={COLORS.ink} stroke={COLORS.ink} strokeWidth="4" />
        <SvgLabel purpose="object-marking" x="440" y="50" textAnchor="middle" fill={COLORS.accent} fontFamily={FONT} fontSize="24" fontWeight="800" letterSpacing="2">
          ВНЕШНЕЕ ДЕЙСТВИЕ ОДИНАКОВОЕ
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="440" y="96" textAnchor="middle" fill={COLORS.bg} fontFamily={FONT} fontSize="34" fontWeight="800">
          ПУТЬ А
        </SvgLabel>
      </g>

      {/* Split connector arrows */}
      <path
        d={`M380 694V${694 + 86 * splitP}H295V${694 + 132 * splitP}`}
        fill="none"
        stroke={COLORS.ink}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={`M700 694V${694 + 86 * splitP}H785V${694 + 132 * splitP}`}
        fill="none"
        stroke={COLORS.accent}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Left card: Informational */}
      <g transform={`translate(${left.x} ${left.y})`} opacity={left.opacity}>
        <rect width="430" height="515" rx="20" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4.5" />
        <rect x="28" y="28" width="110" height="44" rx="10" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3" />
        <SvgLabel purpose="object-marking" x="83" y="58" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="800">
          [ ? ]
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="128" fill={COLORS.ink} fontFamily={FONT} fontSize="34" fontWeight="800">
          Информационный
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="170" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="26" fontWeight="650">
          Нет своего ориентира
        </SvgLabel>
        <path d="M28 206H402" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".4" />
        <SvgLabel purpose="object-marking" x="28" y="258" fill={COLORS.ink} fontFamily={FONT} fontSize="26" fontWeight="750">
          Поиск пути
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="302" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="24" fontWeight="650">
          Группа = источник данных
        </SvgLabel>
        <rect x="28" y="356" width="374" height="32" rx="16" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3" />
        <rect x="28" y="356" width={Math.max(28, barW)} height="32" rx="16" fill={COLORS.inkSoft} />
        <SvgLabel purpose="object-marking" x="28" y="446" fill={COLORS.ink} fontFamily={FONT} fontSize="25" fontWeight="800">
          Новые факты
        </SvgLabel>
      </g>

      {/* Right card: Normative */}
      <g transform={`translate(${right.x} ${right.y})`} opacity={right.opacity}>
        <rect width="430" height="515" rx="20" fill={COLORS.bg} stroke={COLORS.accent} strokeWidth="5" />
        <rect x="28" y="28" width="136" height="44" rx="10" fill={COLORS.accent} stroke={COLORS.ink} strokeWidth="3" />
        <SvgLabel purpose="object-marking" x="96" y="58" textAnchor="middle" fill={COLORS.bg} fontFamily={FONT} fontSize="24" fontWeight="800">
          [ Б → А ]
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="128" fill={COLORS.ink} fontFamily={FONT} fontSize="34" fontWeight="800">
          Нормативный
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="170" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="26" fontWeight="650">
          Ориентир Б
        </SvgLabel>
        <path d="M28 206H402" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".4" />
        <SvgLabel purpose="object-marking" x="28" y="258" fill={COLORS.ink} fontFamily={FONT} fontSize="26" fontWeight="750">
          Принятие группой
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="302" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="24" fontWeight="650">
          Группа = социальная норма
        </SvgLabel>
        <rect x="28" y="356" width="374" height="32" rx="16" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3" />
        <rect x="28" y="356" width={Math.max(28, barW)} height="32" rx="16" fill={COLORS.accent} />
        <SvgLabel purpose="object-marking" x="28" y="446" fill={COLORS.ink} fontFamily={FONT} fontSize="25" fontWeight="800">
          Уступка ради группы
        </SvgLabel>
      </g>
    </MajorityFrameShell>
    </AnatomyStage>
  );
};
