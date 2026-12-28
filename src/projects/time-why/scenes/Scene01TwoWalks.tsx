import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {AnatomyMemoryStreet} from '../../../components/AnatomyMemoryStreet';
import {memoryWalkAt} from '../../../lib/anatomy-memory-walk';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {FONT, cue, lerp, TimeFrameShell} from '../lib/TimeStage';

export const Scene01TwoWalks: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  // Map scene frames 0..480 across Walk 1 (ordinary) -> Walk 2 (bakery opens + bread tray) -> hold
  const isSecondWalk = frame >= 240;
  const streetFrame = !isSecondWalk
    ? Math.round(lerp(40, 380, cue(frame, 10, 235)))
    : Math.round(lerp(450, 790, cue(frame, 240, 480)));
  const walkState = memoryWalkAt(streetFrame);
  const clock1 = !isSecondWalk ? lerp(0, 6.0, cue(frame, 10, 235)) : 6.0;
  const clock2 = isSecondWalk ? lerp(0, 6.0, cue(frame, 240, 480)) : 0;
  const active = frame >= 340;

  return (
    <AnatomyStage>
    <TimeFrameShell
      chapter="01 / ДВЕ ПРОГУЛКИ"
      title="Две прогулки по 6 секунд"
      subtitle="Почему равный отрезок помнится по-разному?"
      progress={(scene.from + local) / (scene.episodeFrames ?? 3240)}
      badge="ОДНА УЛИЦА · 6 С = 6 С"
      statusCode="6с = 6с"
      statusLabel={active ? 'СОБЫТИЕ ✓' : 'ПРОГУЛКА'}
      caption={active ? 'Часы равны, но во второй прогулке есть событие' : 'Первая прогулка проходит без заметных отличий'}
      active={active}
    >
      {/* Framed Anatomy isometric street stage */}
      <rect x="76" y="544" width="928" height="632" rx="22" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4" />
      <svg x="82" y="550" width="916" height="620" viewBox="175 292 396 320" preserveAspectRatio="xMidYMid slice">
        <rect x="175" y="292" width="396" height="320" fill={COLORS.bg} />
        <AnatomyMemoryStreet state={walkState} />
      </svg>

      {/* Top-left walk indicator pill inside street frame */}
      <g transform="translate(102 570)">
        <rect
          width="408"
          height="56"
          rx="12"
          fill={isSecondWalk ? COLORS.ink : COLORS.bg}
          stroke={isSecondWalk ? COLORS.accent : COLORS.ink}
          strokeWidth="3.5"
        />
        <SvgLabel
          purpose="object-marking"
          x="204"
          y="36"
          textAnchor="middle"
          fill={isSecondWalk ? COLORS.bg : COLORS.ink}
          fontFamily={FONT}
          fontSize="22"
          fontWeight="800"
        >
          {isSecondWalk ? 'ПРОГУЛКА 2 · НОВЫЙ ЭПИЗОД' : 'ПРОГУЛКА 1 · ПРИВЫЧНЫЙ ПУТЬ'}
        </SvgLabel>
      </g>

      {/* Paired 6.0s clock bars directly below street frame */}
      <g transform="translate(76 1210)">
        <rect width="444" height="162" rx="18" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="3.5" />
        <SvgLabel purpose="chart-label" x="24" y="46" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          ПРОГУЛКА 1 · ОБЫЧНО
        </SvgLabel>
        <SvgLabel purpose="chart-value" x="418" y="48" textAnchor="end" fill={COLORS.ink} fontFamily={FONT} fontSize="34" fontWeight="800">
          {clock1.toFixed(1).replace('.', ',')} с
        </SvgLabel>
        <rect x="24" y="72" width="396" height="24" rx="12" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="24" y="72" width={Math.max(18, 396 * (clock1 / 6))} height="24" rx="12" fill={COLORS.inkSoft} />
        <SvgLabel purpose="object-marking" x="24" y="134" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="22" fontWeight="700">
          Замеченных эпизодов: 0
        </SvgLabel>
      </g>

      <g transform="translate(560 1210)">
        <rect
          width="444"
          height="162"
          rx="18"
          fill={COLORS.bg}
          stroke={active ? COLORS.accent : COLORS.ink}
          strokeWidth={active ? '4.5' : '3.5'}
        />
        <SvgLabel purpose="chart-label" x="24" y="46" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          ПРОГУЛКА 2 · ПЕКАРНЯ
        </SvgLabel>
        <SvgLabel purpose="chart-value" x="418" y="48" textAnchor="end" fill={COLORS.ink} fontFamily={FONT} fontSize="34" fontWeight="800">
          {clock2.toFixed(1).replace('.', ',')} с
        </SvgLabel>
        <rect x="24" y="72" width="396" height="24" rx="12" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="24" y="72" width={Math.max(18, 396 * (clock2 / 6))} height="24" rx="12" fill={COLORS.accent} />
        <SvgLabel purpose="object-marking" x="24" y="134" fill={active ? COLORS.accent : COLORS.inkSoft} fontFamily={FONT} fontSize="22" fontWeight="800">
          {active ? 'Замечено: ставня + хлеб ✓' : 'Ожидание второй прогулки'}
        </SvgLabel>
      </g>
    </TimeFrameShell>
    </AnatomyStage>
  );
};
