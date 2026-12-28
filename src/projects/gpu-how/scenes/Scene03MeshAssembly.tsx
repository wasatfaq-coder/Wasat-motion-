import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {FONT} from '../../../lib/gpu-frame/FrameArt';
import {meshStageState} from '../lib/meshGeometryStage';
import {GPU_TOTAL_FRAMES, GpuFrameShell} from '../lib/GpuStage';

export const Scene03MeshAssembly: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const st = meshStageState(frame);
  const active = frame >= 270;
  const plinthD = st.plinthPoly.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z';
  return (
    <AnatomyStage>
    <GpuFrameShell
      chapter="03 / СБОРКА 3D-СЕТКИ"
      title="Вершины, рёбра и грани"
      subtitle="Чип собирает объёмный каркас горы перед растеризацией"
      progress={(scene.from + local) / (scene.episodeFrames ?? GPU_TOTAL_FRAMES)}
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
    </AnatomyStage>
  );
};
