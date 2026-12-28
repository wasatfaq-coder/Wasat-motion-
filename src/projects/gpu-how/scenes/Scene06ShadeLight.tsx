import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {cue, ease, clamp} from '../../../lib/gpu-frame/FrameArt';
import {ContinuityShade} from '../../../lib/gpu-frame/ContinuityArt';
import {GPU_TOTAL_FRAMES, GpuFrameShell} from '../lib/GpuStage';

export const Scene06ShadeLight: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const p = clamp(frame / ((scene.motion?.duration ?? scene.durationInFrames) - 1));
  const active = frame >= 250;
  const beamSweep = ease(cue(frame, 18, 410));
  const knobX = 140 + 800 * beamSweep;
  return (
    <AnatomyStage>
    <GpuFrameShell
      chapter="06 / ЦВЕТ И СВЕТ"
      title="Текстура плюс угол света"
      subtitle="Шейдер соединяет рисунок склона и свет"
      progress={(scene.from + local) / (scene.episodeFrames ?? GPU_TOTAL_FRAMES)}
      badge="ШЕЙДЕР · 6 / 7"
      statusCode="RGB"
      statusLabel={active ? 'ЦВЕТ ✓' : 'РАСЧЁТ'}
      caption={active ? 'Ячейки получили цвет с учётом света и тени' : 'Угол света меняет яркость текстуры склона'}
      active={active}
    >
      {/* Begin sampling the two patches on the authored texture cue. */}
      <ContinuityShade p={p + 0.1 * (1 - cue(p, 0.1, 0.43))} />
      <g transform="translate(0 1378)">
        <rect x="140" y="0" width="800" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3.5" />
        <rect x="140" y="0" width={Math.max(28, 800 * beamSweep)} height="22" rx="11" fill={COLORS.accent} />
        <circle cx={knobX} cy="11" r="17" fill={COLORS.ink} stroke={COLORS.bg} strokeWidth="4" />
      </g>
    </GpuFrameShell>
    </AnatomyStage>
  );
};
