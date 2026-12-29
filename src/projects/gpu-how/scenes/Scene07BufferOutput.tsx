import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {clamp} from '../../../lib/gpu-frame/FrameArt';
import {ContinuityBuffer, ContinuityOutput, ContinuityCompare} from '../../../lib/gpu-frame/ContinuityArt';
import {GPU_TOTAL_FRAMES, GpuFrameShell} from '../lib/GpuStage';

export const Scene07BufferOutput: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const active = frame >= 270;
  const phase = frame < 180 ? 0 : frame < 340 ? 1 : 2;
  return (
    <AnatomyStage>
    <GpuFrameShell
      chapter="07 / БУФЕР И НОВЫЙ КАДР"
      title="Буфер уходит на экран"
      subtitle="Сдвиг камеры запускает расчёт нового кадра"
      progress={(scene.from + local) / (scene.episodeFrames ?? GPU_TOTAL_FRAMES)}
      badge="БУФЕР → ЭКРАН · 7 / 7"
      statusCode={phase === 2 ? 'КАДР +1' : 'КАДР 1'}
      statusLabel={active ? 'ЭКРАН ✓' : 'БУФЕР'}
      caption={active ? 'Пиксели встали на место и обновились' : 'Готовые пиксели заполняют буфер кадра'}
      active={active}
    >
      <g transform="translate(0 28)">
        {phase === 0 ? (
          <ContinuityBuffer p={clamp(frame / 180)} />
        ) : phase === 1 ? (
          <ContinuityOutput p={clamp((frame - 180) / 160)} />
        ) : (
          <ContinuityCompare p={clamp((frame - 340) / 200)} />
        )}
      </g>
    </GpuFrameShell>
    </AnatomyStage>
  );
};
