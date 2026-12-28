import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {DetailLens} from '../../../components/DetailLens';
import {FONT} from '../../../lib/gpu-frame/FrameArt';
import {buildGpuCutawayModel} from '../lib/gpuCutaway';
import {GPU_TOTAL_FRAMES, GpuFrameShell} from '../lib/GpuStage';

export const Scene02HardwareInside: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const active = frame >= 270;
  const built = buildGpuCutawayModel(frame);
  const {state, view, anchorsScreen} = built;
  const angleLabel = state.isAfterCut ? '60°' : '45°';
  const showCallouts = state.shroudLift > 0.35;
  return (
    <AnatomyStage>
    <GpuFrameShell
      chapter="02 / ВНУТРИ ОДНОЙ ПЛАТЫ"
      title="Один чип и видеопамять"
      subtitle="Форма и текстура идут из VRAM в один GPU"
      progress={(scene.from + local) / (scene.episodeFrames ?? GPU_TOTAL_FRAMES)}
      badge={`РАЗРЕЗ ПЛАТЫ · ${angleLabel}`}
      statusCode="1 GPU"
      statusLabel={active ? 'ДАННЫЕ ✓' : 'VRAM'}
      caption={active ? 'Один чип принял вершины и карту текстуры' : 'Плата раскрыта: PCIe, VRAM и чип GPU'}
      active={active}
    >
      {/* Shared isometric geometry reused by both overview and DetailLens via local <use> */}
      <g transform={view.transform}>
        <g id="gpu-cutaway-model" dangerouslySetInnerHTML={{__html: built.svg}} />
      </g>

      {/* Fixed angle indicator badge (45° -> 60° discrete splice without distortion) */}
      <g transform="translate(88 548)">
        <rect
          width="246"
          height="58"
          rx="12"
          fill={state.isAfterCut ? COLORS.ink : COLORS.fillLight}
          stroke={state.isAfterCut ? COLORS.accent : COLORS.ink}
          strokeWidth="3.5"
        />
        <SvgLabel
          purpose="object-marking"
          x="123"
          y="38"
          textAnchor="middle"
          fill={state.isAfterCut ? COLORS.bg : COLORS.ink}
          fontFamily={FONT}
          fontSize="24"
          fontWeight="800"
        >
          {`РАКУРС ${angleLabel}`}
        </SvgLabel>
      </g>

      {/* Exact iso()-projected callout pointers tracking the real 3D parts with 0.00 px drift */}
      {showCallouts && (
        <g>
          {/* Motherboard PCIe entry */}
          <g>
            <circle cx={anchorsScreen.moboEntry[0]} cy={anchorsScreen.moboEntry[1]} r="8" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3.5" />
            <path d={`M${anchorsScreen.moboEntry[0]} ${anchorsScreen.moboEntry[1]}L154 1318`} fill="none" stroke={COLORS.ink} strokeWidth="2.8" strokeDasharray="6 5" />
            <rect x="78" y="1318" width="164" height="48" rx="10" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="3" />
            <SvgLabel purpose="object-marking" x="160" y="1350" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="21" fontWeight="800">
              PCIe ВХОД
            </SvgLabel>
          </g>
          {/* VRAM bank */}
          <g>
            <circle cx={anchorsScreen.vramBank[0]} cy={anchorsScreen.vramBank[1]} r="8" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3.5" />
            <path d={`M${anchorsScreen.vramBank[0]} ${anchorsScreen.vramBank[1]}L430 1318`} fill="none" stroke={COLORS.ink} strokeWidth="2.8" strokeDasharray="6 5" />
            <rect x="348" y="1318" width="164" height="48" rx="10" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="3" />
            <SvgLabel purpose="object-marking" x="430" y="1350" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="21" fontWeight="800">
              VRAM
            </SvgLabel>
          </g>
          {/* Single coral GPU die */}
          <g>
            <circle cx={anchorsScreen.gpuDie[0]} cy={anchorsScreen.gpuDie[1]} r="9" fill={COLORS.accent} stroke={COLORS.ink} strokeWidth="3.5" />
            <path d={`M${anchorsScreen.gpuDie[0]} ${anchorsScreen.gpuDie[1]}L790 1318`} fill="none" stroke={COLORS.accent} strokeWidth="3" />
            <rect x="650" y="1318" width="286" height="48" rx="10" fill={COLORS.ink} stroke={COLORS.accent} strokeWidth="3.5" />
            <SvgLabel purpose="object-marking" x="793" y="1350" textAnchor="middle" fill={COLORS.bg} fontFamily={FONT} fontSize="21" fontWeight="800">
              {`1 GPU · ${state.arrivedPackets}/3`}
            </SvgLabel>
          </g>
        </g>
      )}

      {/* DetailLens magnifying the exact VRAM -> GPU die bus junction */}
      <DetailLens inset={view.inset} clipPath="url(#gpu-bus-lens)">
        <use href="#gpu-cutaway-model" />
      </DetailLens>
    </GpuFrameShell>
    </AnatomyStage>
  );
};
