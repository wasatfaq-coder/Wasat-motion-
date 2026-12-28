import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {clamp} from '../../../lib/gpu-frame/FrameArt';
import {ContinuityLanes} from '../../../lib/gpu-frame/ContinuityArt';
import {GPU_TOTAL_FRAMES, GpuFrameShell} from '../lib/GpuStage';

export const Scene05ParallelLanes: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const p = clamp(frame / ((scene.motion?.duration ?? scene.durationInFrames) - 1));
  const active = frame >= 280;
  return (
    <AnatomyStage>
    <GpuFrameShell
      chapter="05 / ПАРАЛЛЕЛЬНЫЙ РАСЧЁТ"
      title="Две дорожки в одном GPU"
      subtitle="Один чип считает участки одновременно"
      progress={(scene.from + local) / (scene.episodeFrames ?? GPU_TOTAL_FRAMES)}
      badge="ОДИН GPU · 5 / 7"
      statusCode="×2 SIMD"
      statusLabel={active ? 'СИНХРОН ✓' : 'В ПУТИ'}
      caption={active ? 'Оба участка вышли за один такт одного GPU' : 'Два участка идут по параллельным дорожкам'}
      active={active}
    >
      <ContinuityLanes p={p} />
    </GpuFrameShell>
    </AnatomyStage>
  );
};
