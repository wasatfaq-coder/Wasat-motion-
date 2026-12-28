import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {GameArt, FONT, cue, ease} from '../../../lib/gpu-frame/FrameArt';
import {GPU_TOTAL_FRAMES, GpuFrameShell} from '../lib/GpuStage';

export const Scene01FrameProblem: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const wire = ease(cue(frame, 20, 260));
  const focus = ease(cue(frame, 140, 320));
  const zoom = 0.92 + 0.08 * ease(cue(frame, 0, 340));
  const scanX = 60 + 960 * ease(cue(frame, 15, 290));
  const cmdP = ease(cue(frame, 0, 95));
  const active = frame >= 240;
  return (
    <AnatomyStage>
    <GpuFrameShell
      chapter="01 / CPU И КАРКАС КАДРА"
      title="CPU шлёт команду на кадр"
      subtitle="Сцена раскладывается на треугольный каркас"
      progress={(scene.from + local) / (scene.episodeFrames ?? GPU_TOTAL_FRAMES)}
      badge="СХЕМА КОНВЕЙЕРА · 1 / 7"
      statusCode="ШАГ 1"
      statusLabel={active ? 'КАРКАС ✓' : 'КОМАНДА'}
      caption={active ? 'Команда принята: выделены два участка горы' : 'CPU отправляет команду на расчёт нового кадра'}
      active={active}
    >
      <g transform={`translate(${(1080 - 1000 * zoom) / 2} ${608 - 22 * (zoom - 0.92) / 0.08}) scale(${zoom})`}>
        <GameArt id="gpu-how-s1" wire={wire} focus={focus} />
      </g>
      {frame >= 15 && frame <= 300 && (
        <g opacity={0.85}>
          <rect x={scanX - 18} y="610" width="36" height="585" rx="6" fill={COLORS.accent} opacity="0.22" />
          <path d={`M${scanX} 610V1195`} stroke={COLORS.accent} strokeWidth="6" />
        </g>
      )}
      <g transform="translate(88 522)">
        <rect width="144" height="52" rx="12" fill={COLORS.ink} stroke={COLORS.ink} strokeWidth="3" />
        <SvgLabel purpose="object-marking" x="72" y="34" textAnchor="middle" fill={COLORS.bg} fontFamily={FONT} fontSize="22" fontWeight="800">
          CPU
        </SvgLabel>
        <path d="M144 26H352" stroke={COLORS.inkSoft} strokeWidth="4" strokeDasharray="8 6" />
        <circle cx={144 + 208 * cmdP} cy="26" r="10" fill={COLORS.accent} stroke={COLORS.ink} strokeWidth="3" />
        <rect x="352" y="0" width="166" height="52" rx="12" fill={active ? COLORS.accent : COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3" />
        <SvgLabel purpose="object-marking" x="435" y="34" textAnchor="middle" fill={active ? COLORS.bg : COLORS.ink} fontFamily={FONT} fontSize="21" fontWeight="800">
          DRAW CALL
        </SvgLabel>
      </g>
    </GpuFrameShell>
    </AnatomyStage>
  );
};
