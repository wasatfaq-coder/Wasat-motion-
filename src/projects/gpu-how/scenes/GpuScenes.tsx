import React from 'react';
import {useCurrentFrame} from 'remotion';
import {AnatomyStage} from '../../../lib/anatomy';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {FE_MATERIAL_CSS} from '../../../theme/fe-materials';
import {FrontalCaption, SvgLabel} from '../../../components/SvgCopy';
import {DetailLens} from '../../../components/DetailLens';
import {GameArt, FONT, cue, ease, clamp} from '../../../samples/gpu-feature/FrameArt';
import {
  TrackedRaster,
  ContinuityLanes,
  ContinuityShade,
  ContinuityBuffer,
  ContinuityOutput,
  ContinuityCompare,
} from '../../../samples/gpu-feature/ContinuityArt';
import {buildGpuCutawayModel} from '../lib/gpuCutaway';

const GpuFrameShell: React.FC<{
  chapter: string;
  title: string;
  subtitle: string;
  progress: number;
  badge: string;
  statusCode: string;
  statusLabel: string;
  caption: string;
  active: boolean;
  children: React.ReactNode;
}> = ({chapter, title, subtitle, progress, badge, statusCode, statusLabel, caption, active, children}) => (
  <AnatomyStage>
    <style>{FE_MATERIAL_CSS}</style>
    <svg
      className="iso-svg"
      viewBox="0 0 1080 1920"
      width="100%"
      height="100%"
      role="img"
      aria-label={title}
    >
      <defs>
        <pattern id="gpu-how-dots" width="43" height="43" patternUnits="userSpaceOnUse">
          <circle cx="21.5" cy="21.5" r="1.65" fill={COLORS.inkSoft} opacity=".22" />
        </pattern>
      </defs>
      <rect width="1080" height="1920" fill={COLORS.bg} />
      <rect x="47" y="510" width="986" height="900" rx="24" fill="url(#gpu-how-dots)" />
      {children}
      <path d="M64 198H1015" fill="none" stroke={COLORS.inkSoft} strokeWidth="2.2" opacity=".55" />
      <path d={`M64 198H${64 + 951 * clamp(progress)}`} fill="none" stroke={COLORS.accent} strokeWidth="3.5" />
      <SvgLabel
        purpose="chapter-mark"
        x="67"
        y="164"
        fill={COLORS.inkSoft}
        fontFamily={FONT}
        fontSize="26"
        fontWeight="750"
        letterSpacing="2.2"
      >
        {chapter}
      </SvgLabel>
      <g transform="translate(650 132)">
        <rect width="365" height="44" rx="10" fill={COLORS.fillLight} stroke={COLORS.inkSoft} strokeWidth="2.2" />
        <SvgLabel
          purpose="object-marking"
          x="182"
          y="30"
          textAnchor="middle"
          fill={COLORS.ink}
          fontFamily={FONT}
          fontSize="21"
          fontWeight="700"
        >
          {badge}
        </SvgLabel>
      </g>
      {/* Caption band y=262..450 reserved for Episode <Captions>; compact scene title sits cleanly in ZONES.chapterTop */}
      <FrontalCaption x="67" y="492" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="28" fontWeight="750">
        {title}
      </FrontalCaption>
      {/* Subtitle retained in aria-label context; caption band carries live beat text */}
      <title>{`${title} — ${subtitle}`}</title>

      {/* Dedicated footer status bar well below artwork (no artwork overlap, clean 1080px safe margins) */}
      <g transform="translate(64 1485)">
        <path d="M0 0H952" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".45" />
        {/* Working-node stage readout block at [64, 1515, 224, 1635] */}
        <g transform="translate(0 30)">
          <rect
            width="160"
            height="120"
            rx="14"
            fill={active ? COLORS.ink : COLORS.fillLight}
            stroke={active ? COLORS.accent : COLORS.ink}
            strokeWidth="4.5"
          />
          <SvgLabel
            purpose="object-marking"
            x="80"
            y="58"
            textAnchor="middle"
            fill={active ? COLORS.accent : COLORS.inkSoft}
            fontFamily={FONT}
            fontSize="26"
            fontWeight="800"
          >
            {statusCode}
          </SvgLabel>
          <SvgLabel
            purpose="object-marking"
            x="80"
            y="96"
            textAnchor="middle"
            fill={active ? COLORS.fillLight : COLORS.ink}
            fontFamily={FONT}
            fontSize="21"
            fontWeight="700"
          >
            {statusLabel}
          </SvgLabel>
        </g>
        <circle cx="196" cy="90" r="7" fill={active ? COLORS.accent : COLORS.inkSoft} />
        <FrontalCaption x="218" y="101" fill={COLORS.ink} fontFamily={FONT} fontSize="31" fontWeight="700">
          {caption}
        </FrontalCaption>
      </g>
    </svg>
  </AnatomyStage>
);

// Scene 01 (0..480f, 8.0s)
export const Scene01FrameProblem: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const wire = ease(cue(frame, 20, 260));
  const focus = ease(cue(frame, 140, 320));
  const zoom = 0.92 + 0.08 * ease(cue(frame, 0, 340));
  const scanX = 60 + 960 * ease(cue(frame, 15, 290));
  const active = frame >= 240;
  return (
    <GpuFrameShell
      chapter="01 / КАДР И ЗАГАДКА"
      title="Кадр не хранится готовым"
      subtitle="Сцена раскладывается на треугольный каркас"
      progress={(scene.from + frame) / 3240}
      badge="СХЕМА КОНВЕЙЕРА"
      statusCode="ШАГ 1"
      statusLabel={active ? 'КАРКАС ✓' : 'КАДР'}
      caption={active ? 'На склоне выделены два контрольных участка' : 'Откуда берутся пиксели этой горы?'}
      active={active}
    >
      <g transform={`translate(${(1080 - 1000 * zoom) / 2} ${590 - 25 * (zoom - 0.92) / 0.08}) scale(${zoom})`}>
        <GameArt id="gpu-how-s1" wire={wire} focus={focus} />
      </g>
      {frame >= 15 && frame <= 300 && (
        <g opacity={0.85}>
          <rect x={scanX - 18} y="595" width="36" height="600" rx="6" fill={COLORS.accent} opacity="0.22" />
          <path d={`M${scanX} 595V1195`} stroke={COLORS.accent} strokeWidth="6" />
        </g>
      )}
    </GpuFrameShell>
  );
};

// Scene 02 (480..1020f, 9.0s): Isometric GPU cutaway, PCIe entry, exploded shroud, 45°->60° splice & DetailLens
export const Scene02HardwareInside: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const active = frame >= 270;
  const built = buildGpuCutawayModel(frame);
  const {state, view, anchorsScreen} = built;
  const angleLabel = state.isAfterCut ? '60°' : '45°';
  const showCallouts = state.shroudLift > 0.35;
  return (
    <GpuFrameShell
      chapter="02 / ВНУТРИ ОДНОЙ ПЛАТЫ"
      title="Один чип и видеопамять"
      subtitle="Форма и текстура идут из VRAM в один GPU"
      progress={(scene.from + frame) / 3240}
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
  );
};

// Scene 03 (1020..1560f, 9.0s)
export const Scene03RasterGrid: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const p = clamp(frame / (scene.durationInFrames - 1));
  const scanY = 630 + 570 * ease(cue(frame, 18, 380));
  const active = frame >= 260;
  return (
    <GpuFrameShell
      chapter="03 / РАСТЕРИЗАЦИЯ"
      title="Треугольник на сетке"
      subtitle="Проекция отмечает накрытые ячейки пикселей"
      progress={(scene.from + frame) / 3240}
      badge="СХЕМА СЕТКИ ПИКСЕЛЕЙ"
      statusCode="A + B"
      statusLabel={active ? 'ЯЧЕЙКИ ✓' : 'СЕТКА'}
      caption={active ? 'Две ячейки склона выделены для расчёта' : 'Проекция проверяет покрытие сетки'}
      active={active}
    >
      <TrackedRaster p={p} />
      {frame >= 18 && frame <= 390 && (
        <g opacity={0.85}>
          <rect x="130" y={scanY - 12} width="820" height="24" rx="6" fill={COLORS.accent} opacity="0.22" />
          <path d={`M130 ${scanY}H950`} stroke={COLORS.accent} strokeWidth="5" />
        </g>
      )}
    </GpuFrameShell>
  );
};

// Scene 04 (1560..2160f, 10.0s, PILOT HARDEST SCENE)
export const Scene04ParallelLanes: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const p = clamp(frame / (scene.durationInFrames - 1));
  const active = frame >= 300;
  return (
    <GpuFrameShell
      chapter="04 / ПАРАЛЛЕЛЬНЫЙ РАСЧЁТ"
      title="Две дорожки в одном GPU"
      subtitle="Один чип считает участки одновременно"
      progress={(scene.from + frame) / 3240}
      badge="ОДИН GPU · SIMD-ДОРОЖКИ"
      statusCode="×2 SIMD"
      statusLabel={active ? 'СИНХРОН ✓' : 'В ПУТИ'}
      caption={active ? 'Оба участка вышли за один такт одного GPU' : 'Два участка идут по параллельным дорожкам'}
      active={active}
    >
      <ContinuityLanes p={p} />
    </GpuFrameShell>
  );
};

// Scene 05 (2160..2700f, 9.0s): Smooth light-angle sweep through f=440 so no 4s static hold occurs
export const Scene05ShadeLight: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const p = clamp(frame / (scene.durationInFrames - 1));
  const active = frame >= 260;
  const beamSweep = ease(cue(frame, 18, 430));
  const knobX = 140 + 800 * beamSweep;
  return (
    <GpuFrameShell
      chapter="05 / ЦВЕТ И СВЕТ"
      title="Текстура плюс угол света"
      subtitle="Шейдер соединяет рисунок склона и свет"
      progress={(scene.from + frame) / 3240}
      badge="ФРАГМЕНТНЫЙ ШЕЙДЕР"
      statusCode="RGB"
      statusLabel={active ? 'ЦВЕТ ✓' : 'РАСЧЁТ'}
      caption={active ? 'Ячейки получили цвет с учётом света и тени' : 'Угол света меняет яркость текстуры склона'}
      active={active}
    >
      <ContinuityShade p={p} />
      <g transform="translate(0 1378)">
        <rect x="140" y="0" width="800" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3.5" />
        <rect x="140" y="0" width={Math.max(28, 800 * beamSweep)} height="22" rx="11" fill={COLORS.accent} />
        <circle cx={knobX} cy="11" r="17" fill={COLORS.ink} stroke={COLORS.bg} strokeWidth="4" />
      </g>
    </GpuFrameShell>
  );
};

// Scene 06 (2700..3240f, 9.0s)
export const Scene06BufferOutput: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const active = frame >= 270;
  const phase = frame < 180 ? 0 : frame < 340 ? 1 : 2;
  return (
    <GpuFrameShell
      chapter="06 / БУФЕР И НОВЫЙ КАДР"
      title="Буфер уходит на экран"
      subtitle="Сдвиг камеры запускает расчёт нового кадра"
      progress={(scene.from + frame) / 3240}
      badge="БУФЕР → ЭКРАН"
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
  );
};
