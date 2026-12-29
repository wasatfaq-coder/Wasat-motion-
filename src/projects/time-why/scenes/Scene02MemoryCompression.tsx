import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame, pacedTravel} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {FONT, lerp, TimeFrameShell} from '../lib/TimeStage';

export const Scene02MemoryCompression: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const foldP = pacedTravel(frame, 30, 420);
  const active = frame >= 330;

  const novelTags = ['ДОМ', 'МОСТ', 'ПАРК', 'ПОЕЗД', 'ПЛОЩАДЬ', 'МУЗЕЙ'];
  const frameW = 128;
  const frameH = 152;

  return (
    <AnatomyStage>
    <TimeFrameShell
      chapter="02 / ПЛОТНОСТЬ ПАМЯТИ"
      title="Повторы сжимаются в стопку"
      subtitle="В памяти интервал измеряется числом различимых кадров"
      progress={(scene.from + local) / (scene.episodeFrames ?? 3240)}
      badge="РЕТРОСПЕКТИВНАЯ ОЦЕНКА"
      statusCode="1 vs 6"
      statusLabel={active ? 'СЖАТО ✓' : 'ЛЕНТА'}
      caption={active ? '6 похожих дней слились в один узкий след' : 'Сравниваем 6 похожих и 6 разных эпизодов'}
      active={active}
    >
      {/* Top strip: 6 identical routine frames folding together into 1 narrow stack */}
      <g transform="translate(76 556)">
        <rect width="928" height="360" rx="20" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4" />
        <SvgLabel purpose="object-marking" x="32" y="48" fill={COLORS.ink} fontFamily={FONT} fontSize="28" fontWeight="800">
          6 повторов
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="896" y="48" textAnchor="end" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="24" fontWeight="750">
          {active ? 'Итог: 1 общий след' : '6 одинаковых кадров'}
        </SvgLabel>
        <path d="M32 70H896" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {/* Dynamic routine reel frames sliding left to collapse into a stack */}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const openX = 36 + i * 144;
          const stackedX = 36 + i * 12;
          const x = lerp(openX, stackedX, foldP);
          return (
            <g key={i} transform={`translate(${x} 102)`}>
              <rect
                width={frameW}
                height={frameH}
                rx="12"
                fill={COLORS.fillLight}
                stroke={COLORS.ink}
                strokeWidth="3.5"
              />
              {/* Identical gray street/desk icon on every routine frame */}
              <rect x="20" y="26" width="88" height="58" rx="6" fill={COLORS.fillMid} stroke={COLORS.inkSoft} strokeWidth="2.5" />
              <path d="M34 55H94M34 70H78" stroke={COLORS.inkSoft} strokeWidth="4" strokeLinecap="round" />
              <SvgLabel purpose="object-marking" x="64" y="124" textAnchor="middle" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="21" fontWeight="750">
                ТО ЖЕ
              </SvgLabel>
            </g>
          );
        })}

        {/* Remaining empty collapsed length ruler */}
        <g transform="translate(36 284)">
          <rect width="856" height="28" rx="14" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
          <rect width={lerp(856, 196, foldP)} height="28" rx="14" fill={COLORS.inkSoft} />
        </g>
        <SvgLabel purpose="object-marking" x="892" y="340" textAnchor="end" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="22" fontWeight="750">
          {active ? 'В памяти отрезок выглядит короче' : 'Похожие следы накладываются друг на друга'}
        </SvgLabel>
      </g>

      {/* Bottom strip: 6 distinct novel frames remaining full width */}
      <g transform="translate(76 962)">
        <rect width="928" height="392" rx="20" fill={COLORS.bg} stroke={COLORS.accent} strokeWidth="4.5" />
        <SvgLabel purpose="object-marking" x="32" y="48" fill={COLORS.ink} fontFamily={FONT} fontSize="27" fontWeight="800">
          6 событий
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="896" y="48" textAnchor="end" fill={COLORS.accent} fontFamily={FONT} fontSize="24" fontWeight="800">
          6 кадров
        </SvgLabel>
        <path d="M32 70H896" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {novelTags.map((tag, i) => {
          const x = 36 + i * 144;
          const lit = foldP > i / 6;
          return (
            <g key={tag} transform={`translate(${x} 102)`}>
              <rect
                width={frameW}
                height={frameH}
                rx="12"
                fill={lit ? COLORS.bg : COLORS.fillLight}
                stroke={lit ? COLORS.accent : COLORS.ink}
                strokeWidth={lit ? '4' : '3'}
              />
              {/* Distinct geometric icon per frame */}
              {i === 0 && <path d="M34 74L64 34L94 74Z" fill={COLORS.accent} stroke={COLORS.ink} strokeWidth="3" />}
              {i === 1 && <path d="M26 72Q64 26 102 72" fill="none" stroke={COLORS.accent} strokeWidth="7" strokeLinecap="round" />}
              {i === 2 && <circle cx="64" cy="54" r="22" fill={COLORS.accent} stroke={COLORS.ink} strokeWidth="3" />}
              {i === 3 && <rect x="30" y="38" width="68" height="36" rx="8" fill={COLORS.ink} stroke={COLORS.accent} strokeWidth="3" />}
              {i === 4 && <polygon points="64,30 92,56 64,82 36,56" fill={COLORS.accent} stroke={COLORS.ink} strokeWidth="3" />}
              {i === 5 && <path d="M32 76V40H96V76M48 76V48M80 76V48" fill="none" stroke={COLORS.ink} strokeWidth="5" />}
              <SvgLabel purpose="object-marking" x="64" y="124" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="19" fontWeight="800">
                {tag}
              </SvgLabel>
            </g>
          );
        })}

        <g transform="translate(36 286)">
          <rect width="856" height="28" rx="14" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
          <rect width={Math.max(40, 856 * foldP)} height="28" rx="14" fill={COLORS.accent} />
        </g>
        <SvgLabel purpose="object-marking" x="892" y="352" textAnchor="end" fill={COLORS.ink} fontFamily={FONT} fontSize="23" fontWeight="800">
          {active ? 'Каждое событие удерживает свою ширину в памяти' : 'Различимые кадры не сливаются в один'}
        </SvgLabel>
      </g>
    </TimeFrameShell>
    </AnatomyStage>
  );
};
