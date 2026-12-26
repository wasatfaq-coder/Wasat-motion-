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
import {meshStageState} from '../lib/meshGeometryStage';

const GPU_TOTAL_FRAMES = 3690;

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

// Scene 01 (0..480f, 8.0s): CPU command packet triggers wireframe reveal
export const Scene01FrameProblem: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const wire = ease(cue(frame, 20, 260));
  const focus = ease(cue(frame, 140, 320));
  const zoom = 0.92 + 0.08 * ease(cue(frame, 0, 340));
  const scanX = 60 + 960 * ease(cue(frame, 15, 290));
  const cmdP = ease(cue(frame, 0, 95));
  const active = frame >= 240;
  return (
    <GpuFrameShell
      chapter="01 / CPU И КАРКАС КАДРА"
      title="CPU шлёт команду на кадр"
      subtitle="Сцена раскладывается на треугольный каркас"
      progress={(scene.from + frame) / GPU_TOTAL_FRAMES}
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
      progress={(scene.from + frame) / GPU_TOTAL_FRAMES}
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

// Scene 03 (1020..1560f, 9.0s): Isometric 3D mesh assembly (vertices -> edges -> morphContour faces + normal sweep)
export const Scene03MeshAssembly: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const st = meshStageState(frame);
  const active = frame >= 270;
  const plinthD = st.plinthPoly.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z';
  return (
    <GpuFrameShell
      chapter="03 / СБОРКА 3D-СЕТКИ"
      title="Вершины, рёбра и грани"
      subtitle="Чип собирает объёмный каркас горы перед растеризацией"
      progress={(scene.from + frame) / GPU_TOTAL_FRAMES}
      badge="3D-ГЕОМЕТРИЯ · 3 / 7"
      statusCode={`${st.vertexCount}V/${st.faceCount}F`}
      statusLabel={active ? 'СЕТКА ✓' : 'СБОРКА'}
      caption={active ? 'Четыре треугольные грани собраны с нормалью' : 'Шесть вершин соединяются рёбрами в каркас'}
      active={active}
    >
      {/* Grounded isometric plinth */}
      <path d={plinthD} fill={COLORS.fillLight} stroke={COLORS.inkSoft} strokeWidth="3.5" strokeLinejoin="round" />

      {/* Vertical drop stems showing real 3D height above plinth */}
      {st.projectedVertices.map((pt, i) => {
        const base = st.projectedBaseVertices[i];
        return (
          <path
            key={`stem-${i}`}
            d={`M${base[0].toFixed(1)} ${base[1].toFixed(1)}L${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`}
            stroke={COLORS.inkSoft}
            strokeWidth="2"
            strokeDasharray="5 5"
            opacity={st.vertexLift[i] > 0.08 ? 0.65 : 0}
          />
        );
      })}

      {/* Morphed 3D triangular faces */}
      {st.faceMorph > 0.02 &&
        st.projectedFaces.map((f) => (
          <path
            key={f.id}
            d={f.d}
            fill={f.hero && st.heroHighlight > 0.25 ? COLORS.accent : f.fill}
            fillOpacity={f.hero && st.heroHighlight > 0.25 ? 0.28 + 0.45 * st.heroHighlight : 0.88 * Math.min(1, st.faceMorph * 1.4)}
            stroke={f.hero && st.heroHighlight > 0.25 ? COLORS.accent : COLORS.ink}
            strokeWidth={f.hero ? '4' : '2.8'}
            strokeLinejoin="round"
          />
        ))}

      {/* Wireframe edges drawn progressively */}
      {st.projectedEdges.map((e, i) => {
        if (e.drawn <= 0.02) return null;
        const ex = e.from[0] + (e.to[0] - e.from[0]) * e.drawn;
        const ey = e.from[1] + (e.to[1] - e.from[1]) * e.drawn;
        return (
          <path
            key={`edge-${i}`}
            d={`M${e.from[0].toFixed(1)} ${e.from[1].toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`}
            stroke={COLORS.ink}
            strokeWidth="4"
            strokeLinecap="round"
          />
        );
      })}

      {/* Lifted vertex markers */}
      {st.projectedVertices.map((pt, i) => {
        const offsets: ReadonlyArray<[number, number, 'start' | 'middle' | 'end']> = [
          [-24, 6, 'end'],    // V0 far left
          [0, 38, 'middle'],  // V1 front-left
          [0, 40, 'middle'],  // V2 front-right
          [-24, -4, 'end'],   // V3 back-left shoulder (clear of V4 peak)
          [0, -26, 'middle'], // V4 mountain peak
          [24, 8, 'start'],   // V5 far right
        ];
        const [ox, oy, anchor] = offsets[i] ?? [0, -22, 'middle'];
        return (
          <g key={`v-${i}`} opacity={0.35 + 0.65 * st.vertexLift[i]}>
            <circle
              cx={pt[0]}
              cy={pt[1]}
              r={i === 4 ? 15 : 12}
              fill={i === 4 ? COLORS.accent : COLORS.bg}
              stroke={COLORS.ink}
              strokeWidth="4"
            />
            <SvgLabel
              purpose="object-marking"
              x={pt[0] + ox}
              y={pt[1] + oy}
              textAnchor={anchor}
              fill={COLORS.ink}
              fontFamily={FONT}
              fontSize="24"
              fontWeight="800"
            >
              {`V${i}`}
            </SvgLabel>
          </g>
        );
      })}

      {/* Surface normal vector sweeping smoothly toward rasterization */}
      {st.faceMorph > 0.55 && (
        <g>
          <path
            d={`M${st.normalBase[0].toFixed(1)} ${st.normalBase[1].toFixed(1)}L${st.normalTip[0].toFixed(1)} ${st.normalTip[1].toFixed(1)}`}
            stroke={COLORS.accent}
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <circle cx={st.normalBase[0]} cy={st.normalBase[1]} r="8" fill={COLORS.ink} />
          <circle cx={st.normalTip[0]} cy={st.normalTip[1]} r="12" fill={COLORS.accent} stroke={COLORS.ink} strokeWidth="3.5" />
          <SvgLabel purpose="object-marking" x={st.normalTip[0] + 22} y={st.normalTip[1] + 8} fill={COLORS.ink} fontFamily={FONT} fontSize="26" fontWeight="800">
            N
          </SvgLabel>
        </g>
      )}

      {/* Readout strip */}
      <g transform="translate(88 548)">
        <rect width="584" height="62" rx="12" fill={COLORS.bg} stroke={active ? COLORS.accent : COLORS.ink} strokeWidth="3.5" />
        <SvgLabel purpose="object-marking" x="292" y="39" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="22" fontWeight="800">
          {`ВЕРШИНЫ: ${st.vertexCount}/6 · РЁБРА: ${st.edgeCount}/9 · ГРАНИ: ${st.faceCount}/4`}
        </SvgLabel>
      </g>
    </GpuFrameShell>
  );
};

// Scene 04 (1560..2070f, 8.5s)
export const Scene04RasterGrid: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const p = clamp(frame / (scene.durationInFrames - 1));
  const scanY = 630 + 570 * ease(cue(frame, 18, 360));
  const active = frame >= 250;
  return (
    <GpuFrameShell
      chapter="04 / РАСТЕРИЗАЦИЯ"
      title="Треугольник на сетке"
      subtitle="Проекция отмечает накрытые ячейки пикселей"
      progress={(scene.from + frame) / GPU_TOTAL_FRAMES}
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
  );
};

// Scene 05 (2070..2640f, 9.5s, PILOT HARDEST SCENE)
export const Scene05ParallelLanes: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const p = clamp(frame / (scene.durationInFrames - 1));
  const active = frame >= 280;
  return (
    <GpuFrameShell
      chapter="05 / ПАРАЛЛЕЛЬНЫЙ РАСЧЁТ"
      title="Две дорожки в одном GPU"
      subtitle="Один чип считает участки одновременно"
      progress={(scene.from + frame) / GPU_TOTAL_FRAMES}
      badge="ОДИН GPU · 5 / 7"
      statusCode="×2 SIMD"
      statusLabel={active ? 'СИНХРОН ✓' : 'В ПУТИ'}
      caption={active ? 'Оба участка вышли за один такт одного GPU' : 'Два участка идут по параллельным дорожкам'}
      active={active}
    >
      <ContinuityLanes p={p} />
    </GpuFrameShell>
  );
};

// Scene 06 (2640..3150f, 8.5s): Smooth light-angle sweep through f=410 so no 4s static hold occurs
export const Scene06ShadeLight: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const p = clamp(frame / (scene.durationInFrames - 1));
  const active = frame >= 250;
  const beamSweep = ease(cue(frame, 18, 410));
  const knobX = 140 + 800 * beamSweep;
  return (
    <GpuFrameShell
      chapter="06 / ЦВЕТ И СВЕТ"
      title="Текстура плюс угол света"
      subtitle="Шейдер соединяет рисунок склона и свет"
      progress={(scene.from + frame) / GPU_TOTAL_FRAMES}
      badge="ШЕЙДЕР · 6 / 7"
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

// Scene 07 (3150..3690f, 9.0s)
export const Scene07BufferOutput: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const active = frame >= 270;
  const phase = frame < 180 ? 0 : frame < 340 ? 1 : 2;
  return (
    <GpuFrameShell
      chapter="07 / БУФЕР И НОВЫЙ КАДР"
      title="Буфер уходит на экран"
      subtitle="Сдвиг камеры запускает расчёт нового кадра"
      progress={(scene.from + frame) / GPU_TOTAL_FRAMES}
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
  );
};
