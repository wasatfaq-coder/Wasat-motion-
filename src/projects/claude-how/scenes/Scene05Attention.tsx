import React from 'react';
import {useCurrentFrame} from 'remotion';
import {AnatomyStage, Kit} from '../../../lib/anatomy';
import {COLORS as C} from '../../../theme/tokens';
import {
  ATTENTION_TOKENS,
  SCENE05_DURATION_FRAMES,
  buildAttentionBridge,
} from '../scene05Attention.parts';

export const scene05Frames = SCENE05_DURATION_FRAMES;

const FONT = 'Rubik, system-ui, sans-serif';

function fitTransform(bounds: [number, number, number, number], targetW = 940, targetH = 680, cy = 960) {
  const [minX, minY, maxX, maxY] = bounds;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const s = Math.min(targetW / bw, targetH / bh, 1.32);
  const cx = (minX + maxX) / 2;
  const mY = (minY + maxY) / 2;
  const tx = 540 - cx * s;
  const ty = cy - mY * s;
  return {
    transform: `translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(4)})`,
    toScreen: ([px, py]: [number, number]): [number, number] => [px * s + tx, py * s + ty],
  };
}

function captionForFrame(frame: number): {lines: [string, string]; key: string} {
  if (frame < 55) {
    return {lines: ['Текущее слово смотрит', 'на весь вопрос'], key: 'смотрит'};
  }
  if (frame < 165) {
    return {lines: ['Призма взвешивает связь', '«глаза» с каждым словом'], key: 'взвешивает'};
  }
  return {lines: ['«Кот» и «закрывает»', 'забирают главный вес'], key: 'вес'};
}

export const Scene05Attention: React.FC = () => {
  const frame = useCurrentFrame();
  const build = buildAttentionBridge(frame);
  const {state} = build;
  const fit = fitTransform(build.bounds);
  const cap = captionForFrame(frame);

  const qPos = fit.toScreen(build.anchorsScreen.queryBadge);
  const plinthBottomScreenY = fit.toScreen([0, build.anchorsScreen.plinthBottomY])[1];
  const sumStr = state.sumWeights.toFixed(2);

  // Traveling optical pulse dot dead-center along the dominant beam channel
  const domIdx = state.dominantIndex;
  const beamA = fit.toScreen(build.anchorsScreen.beamStarts[domIdx]);
  const beamB = fit.toScreen(build.anchorsScreen.beamEnds[domIdx]);
  const pulseT = state.pulsePhase;
  const pulseX = beamA[0] + (beamB[0] - beamA[0]) * pulseT;
  const pulseY = beamA[1] + (beamB[1] - beamA[1]) * pulseT;

  return (
    <AnatomyStage>
      <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{background: C.bg}}>
        {/* Subtle technical backdrop hairline frame */}
        <line x1="72" y1="210" x2="1008" y2="210" stroke={C.ink} strokeOpacity="0.14" strokeWidth="2" />
        <line x1="72" y1="1548" x2="1008" y2="1548" stroke={C.ink} strokeOpacity="0.14" strokeWidth="2" />

        {/* Header metadata — crisp Anatomy typography */}
        <text x="72" y="168" fontFamily={FONT} fontSize="28" fontWeight={600} letterSpacing="3" fill={C.inkSoft}>
          СЦЕНА 05 / 08  ·  ВНИМАНИЕ
        </text>
        <text x="1008" y="168" textAnchor="end" fontFamily={FONT} fontSize="26" fontWeight={600} letterSpacing="2" fill={C.accent}>
          Σ = {sumStr}
        </text>

        <text x="72" y="294" fontFamily={FONT} fontSize="58" fontWeight={700} fill={C.ink}>
          Кто важен для «глаза»?
        </text>
        <text x="72" y="348" fontFamily={FONT} fontSize="30" fontWeight={500} fill={C.inkSoft}>
          «Почему кот закрывает глаза?»
        </text>

        {/* Main original Assembly mechanism */}
        <Kit svg={build.svg} transform={fit.transform} />

        {/* Optical pulse indicator along the dominant weight channel */}
        <circle
          cx={pulseX}
          cy={pulseY}
          r={state.sweepProgress > 0.25 ? 8.5 : 5.5}
          fill={C.accent}
          fillOpacity={0.92}
          stroke={C.fillLight}
          strokeWidth="2.5"
        />

        {/* Short crisp Russian/numeric callout badges only — zero prose sentences inside 3D */}
        <g>
          <rect
            x={qPos[0] - 66}
            y={qPos[1] - 78}
            width="132"
            height="46"
            rx="8"
            fill={C.ink}
          />
          <text
            x={qPos[0]}
            y={qPos[1] - 46}
            textAnchor="middle"
            fontFamily={FONT}
            fontSize="24"
            fontWeight={700}
            fill={C.fillLight}
          >
            Q: ГЛАЗА
          </text>
        </g>

        {/* Tower labels (cleanly BELOW plinth edge!) and live numeric softmax weights */}
        {ATTENTION_TOKENS.map((tok, i) => {
          const top = fit.toScreen(build.anchorsScreen.towersTop[i]);
          const base = fit.toScreen(build.anchorsScreen.towersBase[i]);
          const w = state.weights[i];
          const strong = w >= 0.25;
          const labelY = top[1] - (i % 2 === 0 ? 48 : 18);
          const wordY = plinthBottomScreenY + 46 + (i % 2) * 34;
          return (
            <g key={tok.id}>
              <line
                x1={top[0]}
                y1={top[1] - 2}
                x2={top[0]}
                y2={labelY + 12}
                stroke={strong ? C.accent : C.inkSoft}
                strokeWidth="1.8"
                strokeOpacity="0.65"
              />
              <text
                x={top[0]}
                y={labelY}
                textAnchor="middle"
                fontFamily={FONT}
                fontSize={strong ? '30' : '24'}
                fontWeight={700}
                fill={strong ? C.accent : C.ink}
              >
                {w.toFixed(2)}
              </text>
              <line
                x1={base[0]}
                y1={plinthBottomScreenY + 4}
                x2={base[0]}
                y2={wordY - 22}
                stroke={strong ? C.accent : C.inkSoft}
                strokeWidth="1.5"
                strokeOpacity={strong ? '0.6' : '0.32'}
              />
              <text
                x={base[0]}
                y={wordY}
                textAnchor="middle"
                fontFamily={FONT}
                fontSize="24"
                fontWeight={strong ? 700 : 600}
                fill={strong ? C.ink : C.inkSoft}
              >
                {tok.shortLabel}
              </text>
            </g>
          );
        })}

        {/* Quiet technical legend at bottom of graphics band */}
        <text x="72" y="1520" fontFamily={FONT} fontSize="22" fontWeight={600} letterSpacing="1.6" fill={C.inkSoft}>
          ATTENTION-BRIDGE · {build.partCount} ДЕТАЛЕЙ
        </text>
        <text x="1008" y="1520" textAnchor="end" fontFamily={FONT} fontSize="22" fontWeight={600} letterSpacing="1.4" fill={C.inkSoft}>
          {state.phase === 'hold' ? 'ЗАФИКСИРОВАНО' : state.phase === 'action' ? 'ПОВОРОТ ПРИЗМЫ' : 'ЗАМАХ'}
        </text>

        {/* Bottom silent-first 2-line subtitle (strictly inside Shorts + Reels safe zone!) */}
        <text
          x="540"
          y="1654"
          textAnchor="middle"
          fontFamily={FONT}
          fontSize="42"
          fontWeight={600}
          fill={C.ink}
        >
          {cap.lines.map((line, li) => (
            <tspan key={li} x="540" dy={li === 0 ? 0 : 54}>
              {line.split(cap.key).map((part, idx, arr) =>
                idx < arr.length - 1 ? (
                  <React.Fragment key={idx}>
                    {part}
                    <tspan fill={C.accent} fontWeight={700}>
                      {cap.key}
                    </tspan>
                  </React.Fragment>
                ) : (
                  part
                ),
              )}
            </tspan>
          ))}
        </text>
      </svg>
    </AnatomyStage>
  );
};
