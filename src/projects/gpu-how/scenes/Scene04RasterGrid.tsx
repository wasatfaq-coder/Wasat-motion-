import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {cue, ease, clamp} from '../../../lib/gpu-frame/FrameArt';
import {TrackedRaster} from '../../../lib/gpu-frame/ContinuityArt';
import {GPU_TOTAL_FRAMES, GpuFrameShell} from '../lib/GpuStage';

export const Scene04RasterGrid: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const p = clamp(frame / ((scene.motion?.duration ?? scene.durationInFrames) - 1));
  const scanY = 630 + 570 * ease(cue(frame, 18, 360));
  const active = frame >= 250;
  return (
    <AnatomyStage>
    <GpuFrameShell
      chapter="04 / РАСТЕРИЗАЦИЯ"
      title="Треугольник на сетке"
      subtitle="Проекция отмечает накрытые ячейки пикселей"
      progress={(scene.from + local) / (scene.episodeFrames ?? GPU_TOTAL_FRAMES)}
      badge="СХЕМА СЕТКИ · 4 / 7"
      statusCode="A + B"
      statusLabel={active ? 'ЯЧЕЙКИ ✓' : 'СЕТКА'}
      caption={active ? 'Две ячейки склона выделены для расчёта' : 'Проекция проверяет покрытие сетки'}
      active={active}
    >
      <TrackedRaster p={p} />
      {frame >= 18 && frame <= 370 && (
        <g opacity={0.85}>
          <rect x="130" y={scanY - 12} width="820" height="24" rx="6" fill={COLORS.accent} opacity="0.22" />
          <path d={`M130 ${scanY}H950`} stroke={COLORS.accent} strokeWidth="5" />
        </g>
      )}
    </GpuFrameShell>
    </AnatomyStage>
  );
};
