import React from 'react';
import {useCurrentFrame} from 'remotion';
import {AnatomyStage} from '../../../lib/anatomy';
import {AnatomyMemoryStreet} from '../../../components/AnatomyMemoryStreet';
import {memoryWalkAt} from '../../../lib/anatomy-memory-walk';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {FE_MATERIAL_CSS} from '../../../theme/fe-materials';
import {FrontalCaption, SvgLabel} from '../../../components/SvgCopy';
import {DetailLens} from '../../../components/DetailLens';
import {buildClockworkModel} from '../lib/clockworkDrive';

const FONT = 'Rubik, system-ui, sans-serif';
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const ease = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
const cue = (frame: number, start: number, end: number) => clamp((frame - start) / Math.max(1, end - start));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const TimeFrameShell: React.FC<{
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
        <pattern id="time-dots" width="43" height="43" patternUnits="userSpaceOnUse">
          <circle cx="21.5" cy="21.5" r="1.65" fill={COLORS.inkSoft} opacity=".22" />
        </pattern>
      </defs>
      <rect width="1080" height="1920" fill={COLORS.bg} />
      <rect x="47" y="510" width="986" height="900" rx="24" fill="url(#time-dots)" />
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
      <title>{`${title} — ${subtitle}`}</title>

      {/* Dedicated footer readout below artwork: resultWitness box [64, 1515, 224, 1635] */}
      <g transform="translate(64 1485)">
        <path d="M0 0H952" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".45" />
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
            fontSize="25"
            fontWeight="800"
          >
            {statusCode}
          </SvgLabel>
          <SvgLabel
            purpose="object-marking"
            x="80"
            y="96"
            textAnchor="middle"
            fill={active ? COLORS.bg : COLORS.ink}
            fontFamily={FONT}
            fontSize="20"
            fontWeight="750"
          >
            {statusLabel}
          </SvgLabel>
        </g>
        <SvgLabel
          purpose="object-marking"
          x="194"
          y="80"
          fill={COLORS.inkSoft}
          fontFamily={FONT}
          fontSize="22"
          fontWeight="700"
          letterSpacing="1.6"
        >
          НАБЛЮДАЕМЫЙ СДВИГ
        </SvgLabel>
        <SvgLabel
          purpose="object-marking"
          x="194"
          y="124"
          fill={COLORS.ink}
          fontFamily={FONT}
          fontSize="26"
          fontWeight="750"
        >
          {caption}
        </SvgLabel>
      </g>
    </svg>
  </AnatomyStage>
);

// Scene 01 (0..660f, 11.0s): Two 6-second walks on the real AnatomyMemoryStreet — equal clocks, unequal events
export const Scene01TwoWalks: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  // Map scene frames 0..480 across Walk 1 (ordinary) -> Walk 2 (bakery opens + bread tray) -> hold
  const isSecondWalk = frame >= 240;
  const streetFrame = !isSecondWalk
    ? Math.round(lerp(40, 380, cue(frame, 10, 235)))
    : Math.round(lerp(450, 790, cue(frame, 240, 480)));
  const walkState = memoryWalkAt(streetFrame);
  const clock1 = !isSecondWalk ? lerp(0, 6.0, cue(frame, 10, 235)) : 6.0;
  const clock2 = isSecondWalk ? lerp(0, 6.0, cue(frame, 240, 480)) : 0;
  const active = frame >= 340;

  return (
    <TimeFrameShell
      chapter="01 / ДВЕ ПРОГУЛКИ"
      title="Две прогулки по 6 секунд"
      subtitle="Почему равный отрезок помнится по-разному?"
      progress={(scene.from + frame) / 3240}
      badge="ОДНА УЛИЦА · 6 С = 6 С"
      statusCode="6с = 6с"
      statusLabel={active ? 'СОБЫТИЕ ✓' : 'ПРОГУЛКА'}
      caption={active ? 'Часы равны, но во второй прогулке есть событие' : 'Первая прогулка проходит без заметных отличий'}
      active={active}
    >
      {/* Framed Anatomy isometric street stage */}
      <rect x="76" y="544" width="928" height="632" rx="22" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4" />
      <svg x="82" y="550" width="916" height="620" viewBox="175 292 396 320" preserveAspectRatio="xMidYMid slice">
        <rect x="175" y="292" width="396" height="320" fill={COLORS.bg} />
        <AnatomyMemoryStreet state={walkState} />
      </svg>

      {/* Top-left walk indicator pill inside street frame */}
      <g transform="translate(102 570)">
        <rect
          width="408"
          height="56"
          rx="12"
          fill={isSecondWalk ? COLORS.ink : COLORS.bg}
          stroke={isSecondWalk ? COLORS.accent : COLORS.ink}
          strokeWidth="3.5"
        />
        <SvgLabel
          purpose="object-marking"
          x="204"
          y="36"
          textAnchor="middle"
          fill={isSecondWalk ? COLORS.bg : COLORS.ink}
          fontFamily={FONT}
          fontSize="22"
          fontWeight="800"
        >
          {isSecondWalk ? 'ПРОГУЛКА 2 · НОВЫЙ ЭПИЗОД' : 'ПРОГУЛКА 1 · ПРИВЫЧНЫЙ ПУТЬ'}
        </SvgLabel>
      </g>

      {/* Paired 6.0s clock bars directly below street frame */}
      <g transform="translate(76 1210)">
        <rect width="444" height="162" rx="18" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="3.5" />
        <SvgLabel purpose="chart-label" x="24" y="46" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          ПРОГУЛКА 1 · ОБЫЧНО
        </SvgLabel>
        <SvgLabel purpose="chart-value" x="418" y="48" textAnchor="end" fill={COLORS.ink} fontFamily={FONT} fontSize="34" fontWeight="800">
          {clock1.toFixed(1).replace('.', ',')} с
        </SvgLabel>
        <rect x="24" y="72" width="396" height="24" rx="12" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="24" y="72" width={Math.max(18, 396 * (clock1 / 6))} height="24" rx="12" fill={COLORS.inkSoft} />
        <SvgLabel purpose="object-marking" x="24" y="134" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="22" fontWeight="700">
          Замеченных эпизодов: 0
        </SvgLabel>
      </g>

      <g transform="translate(560 1210)">
        <rect
          width="444"
          height="162"
          rx="18"
          fill={COLORS.bg}
          stroke={active ? COLORS.accent : COLORS.ink}
          strokeWidth={active ? '4.5' : '3.5'}
        />
        <SvgLabel purpose="chart-label" x="24" y="46" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          ПРОГУЛКА 2 · ПЕКАРНЯ
        </SvgLabel>
        <SvgLabel purpose="chart-value" x="418" y="48" textAnchor="end" fill={COLORS.ink} fontFamily={FONT} fontSize="34" fontWeight="800">
          {clock2.toFixed(1).replace('.', ',')} с
        </SvgLabel>
        <rect x="24" y="72" width="396" height="24" rx="12" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="24" y="72" width={Math.max(18, 396 * (clock2 / 6))} height="24" rx="12" fill={COLORS.accent} />
        <SvgLabel purpose="object-marking" x="24" y="134" fill={active ? COLORS.accent : COLORS.inkSoft} fontFamily={FONT} fontSize="22" fontWeight="800">
          {active ? 'Замечено: ставня + хлеб ✓' : 'Ожидание второй прогулки'}
        </SvgLabel>
      </g>
    </TimeFrameShell>
  );
};

// Scene 02 (660..1320f, 11.0s, PILOT HARDEST SCENE): Routine frames physically fold into a narrow stack vs 6 distinct novel frames
export const Scene02MemoryCompression: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const foldP = ease(cue(frame, 36, 420));
  const active = frame >= 330;

  const novelTags = ['ДОМ', 'МОСТ', 'ПАРК', 'ПОЕЗД', 'ПЛОЩАДЬ', 'МУЗЕЙ'];
  const frameW = 128;
  const frameH = 152;

  return (
    <TimeFrameShell
      chapter="02 / ПЛОТНОСТЬ ПАМЯТИ"
      title="Повторы сжимаются в стопку"
      subtitle="В памяти интервал измеряется числом различимых кадров"
      progress={(scene.from + frame) / 3240}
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
          6 ОДИНАКОВЫХ ДНЕЙ (РУТИНА)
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
          6 РАЗНЫХ ДНЕЙ (НОВИЗНА)
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="896" y="48" textAnchor="end" fill={COLORS.accent} fontFamily={FONT} fontSize="24" fontWeight="800">
          Итог: 6 отдельных кадров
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
  );
};

// Scene 03 (1320..1980f, 11.0s): Wittmann & Lehnhoff (2005) survey N=1865 separating past year vs past decade
export const Scene03SurveyEvidence: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const barP = ease(cue(frame, 24, 490));
  const active = frame >= 330;

  // Real qualitative contrast reported in Wittmann & Lehnhoff (2005, N=1865, ages 14-94):
  // Past-year ratings show minimal age trend; past-10-year ratings rise clearly with age (strongest increase up to ~50s).
  const groups = [
    {label: '20–29 лет', pastYear: 0.56, pastDecade: 0.42},
    {label: '30–49 лет', pastYear: 0.58, pastDecade: 0.64},
    {label: '50–69 лет', pastYear: 0.61, pastDecade: 0.81},
    {label: '70+ лет', pastYear: 0.60, pastDecade: 0.84},
  ];

  return (
    <TimeFrameShell
      chapter="03 / ЧТО ПОКАЗАЛИ ОПРОСЫ"
      title="Год схож, десятилетие быстрее"
      subtitle="Опрос 1 865 человек (Wittmann & Lehnhoff, 2005)"
      progress={(scene.from + frame) / 3240}
      badge="ДАННЫЕ ОПРОСА · N = 1 865"
      statusCode="10 ЛЕТ"
      statusLabel={active ? 'РАЗРЫВ ✓' : 'ЗАМЕР'}
      caption={active ? 'Оценка года ровная, а 10 лет растут с возрастом' : 'Сравниваем ответы про прошлый год и 10 лет'}
      active={active}
    >
      {/* Top chart: Past Year (nearly flat) */}
      <g transform="translate(76 554)">
        <rect width="928" height="368" rx="20" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4" />
        <SvgLabel purpose="chart-label" x="32" y="50" fill={COLORS.ink} fontFamily={FONT} fontSize="29" fontWeight="800">
          ПРОШЛЫЙ ГОД
        </SvgLabel>
        <SvgLabel purpose="chart-label" x="896" y="50" textAnchor="end" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="750">
          Возрастной сдвиг слабый
        </SvgLabel>
        <path d="M32 72H896" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {groups.map((g, idx) => {
          const y = 112 + idx * 60;
          const w = 540 * g.pastYear * barP;
          return (
            <g key={g.label} transform={`translate(32 ${y})`}>
              <SvgLabel purpose="chart-label" x="0" y="24" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="750">
                {g.label}
              </SvgLabel>
              <rect x="178" y="2" width="540" height="28" rx="14" fill={COLORS.fillLight} stroke={COLORS.inkSoft} strokeWidth="2" />
              <rect x="178" y="2" width={Math.max(18, w)} height="28" rx="14" fill={COLORS.inkSoft} />
              <SvgLabel purpose="chart-value" x="860" y="24" textAnchor="end" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="22" fontWeight="750">
                схоже
              </SvgLabel>
            </g>
          );
        })}
      </g>

      {/* Bottom chart: Past 10 Years (clear upward shift with age) */}
      <g transform="translate(76 958)">
        <rect width="928" height="398" rx="20" fill={COLORS.bg} stroke={COLORS.accent} strokeWidth="4.5" />
        <SvgLabel purpose="chart-label" x="32" y="50" fill={COLORS.ink} fontFamily={FONT} fontSize="29" fontWeight="800">
          ПРОШЛЫЕ 10 ЛЕТ
        </SvgLabel>
        <SvgLabel purpose="chart-label" x="896" y="50" textAnchor="end" fill={COLORS.accent} fontFamily={FONT} fontSize="23" fontWeight="800">
          Заметно быстрее у старших
        </SvgLabel>
        <path d="M32 72H896" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {groups.map((g, idx) => {
          const y = 114 + idx * 62;
          const w = 540 * g.pastDecade * barP;
          const hi = idx >= 2;
          return (
            <g key={g.label} transform={`translate(32 ${y})`}>
              <SvgLabel purpose="chart-label" x="0" y="24" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="750">
                {g.label}
              </SvgLabel>
              <rect x="178" y="2" width="540" height="28" rx="14" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
              <rect x="178" y="2" width={Math.max(18, w)} height="28" rx="14" fill={hi ? COLORS.accent : COLORS.ink} />
              <SvgLabel purpose="chart-value" x="860" y="24" textAnchor="end" fill={hi ? COLORS.accent : COLORS.ink} fontFamily={FONT} fontSize="22" fontWeight="800">
                {hi ? 'быстрее' : 'умеренно'}
              </SvgLabel>
            </g>
          );
        })}
      </g>
    </TimeFrameShell>
  );
};

// Scene 04 (1980..2640f, 11.0s): Explicitly hedged working hypothesis — routine vs novelty density schedules
export const Scene04RoutineHypothesis: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const scanP = ease(cue(frame, 24, 490));
  const active = frame >= 330;
  const filledCols = Math.floor(scanP * 12);

  return (
    <TimeFrameShell
      chapter="04 / РАБОЧАЯ ГИПОТЕЗА"
      title="Меньше нового — короче оглядка"
      subtitle="Это одна из рабочих гипотез, а не единственная причина"
      progress={(scene.from + frame) / 3240}
      badge="ОДНА ИЗ РАБОЧИХ ГИПОТЕЗ"
      statusCode="ГИПОТЕЗА"
      statusLabel={active ? 'НЕ ДОГМА ✓' : 'МОДЕЛЬ'}
      caption={active ? 'Плотность новизны — одна из рабочих гипотез эффекта' : 'Сравниваем ровную рутину и насыщенный календарь'}
      active={active}
    >
      {/* Explicit hedge banner */}
      <g transform="translate(76 552)">
        <rect width="928" height="92" rx="16" fill={COLORS.ink} stroke={COLORS.accent} strokeWidth="4" />
        <SvgLabel purpose="object-marking" x="464" y="40" textAnchor="middle" fill={COLORS.accent} fontFamily={FONT} fontSize="22" fontWeight="800" letterSpacing="2">
          НАУЧНАЯ ОГОВОРКА · FRIEDMAN &amp; JANSSEN (2010)
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="464" y="74" textAnchor="middle" fill={COLORS.bg} fontFamily={FONT} fontSize="26" fontWeight="750">
          Единой доказанной причины нет — это одна из рабочих гипотез
        </SvgLabel>
      </g>

      {/* Left card: High-routine schedule */}
      <g transform="translate(76 680)">
        <rect width="444" height="670" rx="20" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4" />
        <SvgLabel purpose="object-marking" x="28" y="54" fill={COLORS.ink} fontFamily={FONT} fontSize="30" fontWeight="800">
          Повторяющийся год
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="92" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="650">
          Похожие недели, мало новых вех
        </SvgLabel>
        <path d="M28 118H416" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {/* 12 month cells: mostly uniform gray, only 2 coral anchor events */}
        {Array.from({length: 12}, (_, i) => {
          const col = i % 3;
          const row = Math.floor(i / 3);
          const x = 32 + col * 130;
          const y = 148 + row * 94;
          const revealed = i <= filledCols;
          const isAnchor = i === 5 || i === 11;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect
                width="112"
                height="76"
                rx="12"
                fill={!revealed ? COLORS.bg : isAnchor ? COLORS.accent : COLORS.fillLight}
                stroke={isAnchor && revealed ? COLORS.ink : COLORS.inkSoft}
                strokeWidth="3"
              />
              <SvgLabel
                purpose="object-marking"
                x="56"
                y="46"
                textAnchor="middle"
                fill={isAnchor && revealed ? COLORS.bg : COLORS.inkSoft}
                fontFamily={FONT}
                fontSize="22"
                fontWeight="800"
              >
                {isAnchor ? 'ВЕХА' : `М${i + 1}`}
              </SvgLabel>
            </g>
          );
        })}

        <rect x="28" y="534" width="388" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="28" y="534" width={Math.max(20, 128 * scanP)} height="22" rx="11" fill={COLORS.inkSoft} />
        <SvgLabel purpose="object-marking" x="28" y="592" fill={COLORS.ink} fontFamily={FONT} fontSize="25" fontWeight="800">
          Опорных вех: 2 из 12
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="632" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="650">
          Оглядка назад кажется сжатой
        </SvgLabel>
      </g>

      {/* Right card: High-novelty schedule */}
      <g transform="translate(560 680)">
        <rect width="444" height="670" rx="20" fill={COLORS.bg} stroke={COLORS.accent} strokeWidth="4.5" />
        <SvgLabel purpose="object-marking" x="28" y="54" fill={COLORS.ink} fontFamily={FONT} fontSize="30" fontWeight="800">
          Насыщенный год
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="92" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="650">
          Частые смены среды и задач
        </SvgLabel>
        <path d="M28 118H416" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".35" />

        {/* 12 month cells: 8 distinct coral anchor events */}
        {Array.from({length: 12}, (_, i) => {
          const col = i % 3;
          const row = Math.floor(i / 3);
          const x = 32 + col * 130;
          const y = 148 + row * 94;
          const revealed = i <= filledCols;
          const isAnchor = i % 3 !== 1;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect
                width="112"
                height="76"
                rx="12"
                fill={!revealed ? COLORS.bg : isAnchor ? COLORS.accent : COLORS.fillLight}
                stroke={isAnchor && revealed ? COLORS.ink : COLORS.inkSoft}
                strokeWidth="3"
              />
              <SvgLabel
                purpose="object-marking"
                x="56"
                y="46"
                textAnchor="middle"
                fill={isAnchor && revealed ? COLORS.bg : COLORS.inkSoft}
                fontFamily={FONT}
                fontSize="22"
                fontWeight="800"
              >
                {isAnchor ? 'НОВОЕ' : `М${i + 1}`}
              </SvgLabel>
            </g>
          );
        })}

        <rect x="28" y="534" width="388" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="28" y="534" width={Math.max(20, 360 * scanP)} height="22" rx="11" fill={COLORS.accent} />
        <SvgLabel purpose="object-marking" x="28" y="592" fill={COLORS.accent} fontFamily={FONT} fontSize="25" fontWeight="800">
          Опорных вех: 8 из 12
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="632" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="23" fontWeight="650">
          В памяти больше точек отсчёта
        </SvgLabel>
      </g>
    </TimeFrameShell>
  );
};

// Scene 05 (2640..3240f, 10.0s): Isometric involute 18T/24T clockwork gear train + DetailLens vs unequal memory strips
export const Scene05ClockVsMemory: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const revP = ease(cue(frame, 18, 400));
  const active = frame >= 300;
  const built = buildClockworkModel(frame);
  const {state, view} = built;

  return (
    <TimeFrameShell
      chapter="05 / ЧАСЫ И ПАМЯТЬ"
      title="Часы ровные, память сжимает"
      subtitle="Время не ускоряется — меняется след в памяти"
      progress={(scene.from + frame) / 3240}
      badge={`ИТОГ · РАКУРС ${state.azimuth}°`}
      statusCode="12 МЕС"
      statusLabel={active ? 'ОТВЕТ ✓' : 'ХОД'}
      caption={active ? 'Ровный ход зубчатых часов и разная лента памяти' : 'Пара шестерён 18/24 ведёт стрелку в постоянном темпе'}
      active={active}
    >
      {/* Top half: real isometric 18T/24T involute clockwork drive + DetailLens magnifying tooth mesh */}
      <g>
        <g transform={view.transform}>
          <g id="time-clockwork-model" dangerouslySetInnerHTML={{__html: built.svg}} />
        </g>
        <DetailLens inset={view.inset} clipPath="url(#clockwork-mesh-lens)">
          <use href="#time-clockwork-model" />
        </DetailLens>
        <g transform="translate(88 536)">
          <rect width="386" height="50" rx="12" fill={COLORS.bg} stroke={state.isAfterCut ? COLORS.accent : COLORS.ink} strokeWidth="3" />
          <SvgLabel purpose="object-marking" x="193" y="33" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="20" fontWeight="800">
            {`ЗАЦЕПЛЕНИЕ 18 : 24 · ${state.azimuth}°`}
          </SvgLabel>
        </g>
        <SvgLabel purpose="chart-value" x="540" y="1028" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="30" fontWeight="800">
          {`ФИЗИЧЕСКИЙ ГОД: ${state.month} / 12 МЕСЯЦЕВ`}
        </SvgLabel>
      </g>

      {/* Bottom half: two contrasting retrospective memory strips for the exact same 12 months */}
      <g transform="translate(88 1076)">
        <rect width="904" height="274" rx="20" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4" />
        <SvgLabel purpose="object-marking" x="32" y="50" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="24" fontWeight="750">
          ОДИНАКОВЫЙ ГОД НА ЧАСАХ — РАЗНАЯ ЛЕНТА В ПАМЯТИ
        </SvgLabel>

        <SvgLabel purpose="chart-label" x="32" y="108" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="750">
          Сжатая рутина
        </SvgLabel>
        <rect x="260" y="84" width="608" height="34" rx="17" fill={COLORS.fillLight} stroke={COLORS.inkSoft} strokeWidth="2.5" />
        <rect x="260" y="84" width={Math.max(28, 224 * revP)} height="34" rx="17" fill={COLORS.inkSoft} />

        <SvgLabel purpose="chart-label" x="32" y="182" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="750">
          Новые события
        </SvgLabel>
        <rect x="260" y="158" width="608" height="34" rx="17" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="260" y="158" width={Math.max(28, 590 * revP)} height="34" rx="17" fill={COLORS.accent} />

        <SvgLabel purpose="object-marking" x="32" y="242" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="22" fontWeight="700">
          Ощущение десятилетий зависит от памяти и возраста
        </SvgLabel>
      </g>
    </TimeFrameShell>
  );
};
