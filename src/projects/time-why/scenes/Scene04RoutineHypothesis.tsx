import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame, pacedTravel} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {FONT, TimeFrameShell} from '../lib/TimeStage';

export const Scene04RoutineHypothesis: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const scanP = pacedTravel(frame, 18, 490);
  const active = frame >= 330;
  const filledCols = Math.ceil(scanP * 12) - 1;

  return (
    <AnatomyStage>
    <TimeFrameShell
      chapter="04 / РАБОЧАЯ ГИПОТЕЗА"
      title="Меньше нового — короче оглядка"
      subtitle="Это одна из рабочих гипотез, а не единственная причина"
      progress={(scene.from + local) / (scene.episodeFrames ?? 3240)}
      badge="ОДНА ИЗ РАБОЧИХ ГИПОТЕЗ"
      statusCode="ГИПОТЕЗА"
      statusLabel={active ? 'НЕ ДОГМА ✓' : 'МОДЕЛЬ'}
      caption={active ? 'Плотность новизны — одна из рабочих гипотез эффекта' : 'Сравниваем ровную рутину и насыщенный календарь'}
      active={active}
    >
      {/* Explicit hedge banner */}
      <g transform="translate(76 552)">
        <rect width="928" height="92" rx="16" fill={COLORS.ink} stroke={COLORS.accent} strokeWidth="4" />
        <SvgLabel purpose="object-marking" x="464" y="40" textAnchor="middle" fill={COLORS.accent} fontFamily={FONT} fontSize="22" fontWeight="800" letterSpacing="2">
          Friedman–Janssen 2010
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="464" y="74" textAnchor="middle" fill={COLORS.bg} fontFamily={FONT} fontSize="26" fontWeight="750">
          Рабочая гипотеза
        </SvgLabel>
      </g>

      {/* Left card: High-routine schedule */}
      <g transform="translate(76 680)">
        <rect width="444" height="670" rx="20" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4" />
        <SvgLabel purpose="object-marking" x="28" y="54" fill={COLORS.ink} fontFamily={FONT} fontSize="30" fontWeight="800">
          Повторяющийся год
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="92" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="650">
          Похожие недели
        </SvgLabel>
        <path d="M28 118H416" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {/* 12 month cells: mostly uniform gray, only 2 coral anchor events */}
        {Array.from({length: 12}, (_, i) => {
          const col = i % 3;
          const row = Math.floor(i / 3);
          const x = 32 + col * 130;
          const y = 148 + row * 94;
          const revealed = i <= filledCols;
          const isAnchor = i === 5 || i === 11;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect
                width="112"
                height="76"
                rx="12"
                fill={!revealed ? COLORS.bg : isAnchor ? COLORS.accent : COLORS.fillLight}
                stroke={isAnchor && revealed ? COLORS.ink : COLORS.inkSoft}
                strokeWidth="3"
              />
              <SvgLabel
                purpose="object-marking"
                x="56"
                y="46"
                textAnchor="middle"
                fill={isAnchor && revealed ? COLORS.bg : COLORS.inkSoft}
                fontFamily={FONT}
                fontSize="22"
                fontWeight="800"
              >
                {isAnchor ? 'ВЕХА' : `М${i + 1}`}
              </SvgLabel>
            </g>
          );
        })}

        <rect x="28" y="534" width="388" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="28" y="534" width={Math.max(20, 128 * scanP)} height="22" rx="11" fill={COLORS.inkSoft} />
        <SvgLabel purpose="object-marking" x="28" y="592" fill={COLORS.ink} fontFamily={FONT} fontSize="25" fontWeight="800">
          Вехи 2/12
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="632" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="650">
          Сжатая лента
        </SvgLabel>
      </g>

      {/* Right card: High-novelty schedule */}
      <g transform="translate(560 680)">
        <rect width="444" height="670" rx="20" fill={COLORS.bg} stroke={COLORS.accent} strokeWidth="4.5" />
        <SvgLabel purpose="object-marking" x="28" y="54" fill={COLORS.ink} fontFamily={FONT} fontSize="30" fontWeight="800">
          Насыщенный год
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="92" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="650">
          Новые задачи
        </SvgLabel>
        <path d="M28 118H416" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {/* 12 month cells: 8 distinct coral anchor events */}
        {Array.from({length: 12}, (_, i) => {
          const col = i % 3;
          const row = Math.floor(i / 3);
          const x = 32 + col * 130;
          const y = 148 + row * 94;
          const revealed = i <= filledCols;
          const isAnchor = i % 3 !== 1;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect
                width="112"
                height="76"
                rx="12"
                fill={!revealed ? COLORS.bg : isAnchor ? COLORS.accent : COLORS.fillLight}
                stroke={isAnchor && revealed ? COLORS.ink : COLORS.inkSoft}
                strokeWidth="3"
              />
              <SvgLabel
                purpose="object-marking"
                x="56"
                y="46"
                textAnchor="middle"
                fill={isAnchor && revealed ? COLORS.bg : COLORS.inkSoft}
                fontFamily={FONT}
                fontSize="22"
                fontWeight="800"
              >
                {isAnchor ? 'НОВОЕ' : `М${i + 1}`}
              </SvgLabel>
            </g>
          );
        })}

        <rect x="28" y="534" width="388" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="28" y="534" width={Math.max(20, 360 * scanP)} height="22" rx="11" fill={COLORS.accent} />
        <SvgLabel purpose="object-marking" x="28" y="592" fill={COLORS.accent} fontFamily={FONT} fontSize="25" fontWeight="800">
          Вехи 8/12
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="632" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="650">
          Длинная лента
        </SvgLabel>
      </g>
    </TimeFrameShell>
    </AnatomyStage>
  );
};
