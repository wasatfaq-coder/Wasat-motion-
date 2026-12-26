import React from 'react';
import {useCurrentFrame} from 'remotion';
import {AnatomyStage, Kit, anatomyProjection} from '../../../lib/anatomy';
import {Assembly, Point3} from '../../../lib/assembly';
import {crowd, Figure} from '../../../lib/crowd';
import {strideLength} from '../../../lib/crowd-stride';
import {iso} from '../../../vendor/anatomy/iso-kit';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {FE_MATERIAL_CSS} from '../../../theme/fe-materials';
import {FrontalCaption, SvgLabel} from '../../../components/SvgCopy';
import {attachForkGateToAssembly, forkGateState, type ForkGateState} from '../lib/forkGateMechanism';
import {roomProjection} from '../../../lib/room-projection';

const FONT = 'Rubik, system-ui, sans-serif';
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const ease = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
const cue = (frame: number, start: number, end: number) => clamp((frame - start) / Math.max(1, end - start));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const FORK_P = {...anatomyProjection(13.8), origin: [535, 1015] as [number, number]};
const forkProj = (azimuth = 45) =>
  azimuth === 45 ? FORK_P : {...roomProjection(13.8, azimuth), origin: [535, 1015] as [number, number]};

function pointOnPath(pts: [number, number][], u: number): {x: number; y: number; yaw: number; dist: number} {
  const segs: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segs.push(d);
    total += d;
  }
  const target = clamp(u) * total;
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    const d = segs[i];
    if (acc + d >= target || i === segs.length - 1) {
      const local = d > 1e-6 ? clamp((target - acc) / d) : 0;
      const x = lerp(pts[i][0], pts[i + 1][0], local);
      const y = lerp(pts[i][1], pts[i + 1][1], local);
      const yaw = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
      return {x, y, yaw, dist: target};
    }
    acc += d;
  }
  return {x: pts[0][0], y: pts[0][1], yaw: 0, dist: 0};
}

// Isometric fork walkways: trunk [-28..0, y=0], Branch A goes +x / -y (upper-right), Branch B goes +x / +y (lower-right)
const PATH_A: [number, number][] = [
  [-24, 0],
  [0, 0],
  [28, -22],
];
const PATH_B: [number, number][] = [
  [-24, 0],
  [0, 0],
  [28, 22],
];

function buildForkScene(opts: {
  trioProgress: number;
  trioTurnBack?: number;
  heroPath: 'wait' | 'A' | 'B';
  heroProgress: number;
  highlightA?: boolean;
  highlightB?: boolean;
  gateState?: ForkGateState;
  azimuth?: number;
}): {
  svg: string;
  heroScreen: [number, number];
  signAScreen: [number, number];
  signBScreen: [number, number];
  gateScreen?: [number, number];
  leverScreen?: [number, number];
} {
  const P = forkProj(opts.azimuth ?? 45);
  const A = new Assembly('majority-fork', P, {role: 'mechanism', detail: 'schematic'});

  // Base ground platform and two clear walkway branches
  A.slab('ground-base', {x: -34, y: -32, w: 72, d: 64, r: 4}, -2.4, 2.4, {tone: 'lo', ground: true, bevel: 0.3});
  A.slab('walk-trunk', {x: -30, y: -6, w: 34, d: 12, r: 2}, 0, 1.1, {tone: 'hi', ground: true, bevel: 0.2});
  // Branch A tiles (towards +x, -y)
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.65) / 4;
    const cx = lerp(2, 29, t);
    const cy = lerp(-4, -23, t);
    A.slab(`branch-a-${i}`, {x: cx - 5.2, y: cy - 4.4, w: 10.4, d: 8.8, r: 1.4}, 0, 1.1, {
      tone: opts.highlightA ? 'hi' : 'mid',
      lit: Boolean(opts.highlightA && i === 3),
      ground: true,
      bevel: 0.15,
    });
  }
  // Branch B tiles (towards +x, +y)
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.65) / 4;
    const cx = lerp(2, 29, t);
    const cy = lerp(4, 23, t);
    A.slab(`branch-b-${i}`, {x: cx - 5.2, y: cy - 4.4, w: 10.4, d: 8.8, r: 1.4}, 0, 1.1, {
      tone: opts.highlightB ? 'hi' : 'mid',
      lit: Boolean(opts.highlightB && i === 3),
      ground: true,
      bevel: 0.15,
    });
  }

  // Two physical wooden/metal signposts at end of Branch A and Branch B
  A.cyl('post-a', 31, -24, 0.75, 1.1, 14, {tone: 'lo', bevel: 0.1});
  A.slab('board-a', {x: 28, y: -27, w: 6, d: 1.6, r: 0.4}, 12, 5, {tone: opts.highlightA ? 'hi' : 'mid', lit: Boolean(opts.highlightA)});
  A.cyl('post-b', 31, 24, 0.75, 1.1, 14, {tone: 'lo', bevel: 0.1});
  A.slab('board-b', {x: 28, y: 25.4, w: 6, d: 1.6, r: 0.4}, 12, 5, {tone: opts.highlightB ? 'hi' : 'mid', lit: Boolean(opts.highlightB)});

  // Three passers-by walking along Path A
  const trioOffsets: [number, number, number][] = [
    [0.08, -2.5, 0],
    [0.0, 2.6, 0.35],
    [-0.08, -0.4, 0.68],
  ];
  const figs: Figure[] = trioOffsets.map(([du, sideOff, stepSeed], idx) => {
    const u = clamp(0.46 + opts.trioProgress * 0.46 + du, 0.18, 0.96);
    const pt = pointOnPath(PATH_A, u);
    const nx = -Math.sin(pt.yaw);
    const ny = Math.cos(pt.yaw);
    const moving = opts.trioProgress > 0.02 && opts.trioProgress < 0.98;
    const baseYaw = pt.yaw;
    const turn = opts.trioTurnBack ? lerp(baseYaw, Math.PI * 0.85, opts.trioTurnBack) : baseYaw;
    return {
      at: [pt.x + nx * sideOff, pt.y + ny * sideOff, 1.1] as Point3,
      yaw: turn,
      scale: 0.88,
      step: moving ? ((pt.dist / strideLength + stepSeed) % 1 + 1) % 1 : undefined,
      dark: idx !== 1,
      floor: 1.1,
    };
  });

  // Hero figure (lit in coral)
  let heroAt: Point3 = [-10, 0, 1.1];
  let heroYaw = 0;
  let heroStep: number | undefined = undefined;
  if (opts.heroPath === 'wait') {
    const u = lerp(0.18, 0.42, opts.heroProgress);
    const pt = pointOnPath(PATH_A, u);
    heroAt = [pt.x, pt.y, 1.1];
    heroYaw = lerp(0, -0.42, opts.heroProgress);
    heroStep = opts.heroProgress > 0.02 && opts.heroProgress < 0.94 ? (pt.dist / strideLength) % 1 : undefined;
  } else {
    const path = opts.heroPath === 'A' ? PATH_A : PATH_B;
    const u = lerp(0.36, 0.84, opts.heroProgress);
    const pt = pointOnPath(path, u);
    heroAt = [pt.x, pt.y, 1.1];
    heroYaw = pt.yaw;
    heroStep = opts.heroProgress > 0.02 && opts.heroProgress < 0.96 ? (pt.dist / strideLength) % 1 : undefined;
  }
  figs.push({
    at: heroAt,
    yaw: heroYaw,
    scale: 0.95,
    step: heroStep,
    lit: true,
    dark: false,
    floor: 1.1,
  });

  if (opts.gateState) {
    attachForkGateToAssembly(A, opts.gateState);
  }
  crowd(A, figs, {prefix: 'p', lit: figs.length - 1, dark: (i) => i < figs.length - 1 && i !== 1});

  const heroScreen = iso([heroAt[0], heroAt[1], heroAt[2] + 19.5], P);
  const signAScreen = iso([31, -24, 19.5], P);
  const signBScreen = iso([31, 24, -4.5], P);
  const gateScreen = opts.gateState ? iso([opts.gateState.gateHinge[0], opts.gateState.gateHinge[1], opts.gateState.gateHinge[2] + 7], P) : undefined;
  const leverScreen = opts.gateState ? iso([opts.gateState.leverTip[0], opts.gateState.leverTip[1], opts.gateState.leverTip[2] + 3], P) : undefined;
  return {svg: A.svg(), heroScreen, signAScreen, signBScreen, gateScreen, leverScreen};
}

const MajorityFrameShell: React.FC<{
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
        <pattern id="maj-dots" width="43" height="43" patternUnits="userSpaceOnUse">
          <circle cx="21.5" cy="21.5" r="1.65" fill={COLORS.inkSoft} opacity=".22" />
        </pattern>
      </defs>
      <rect width="1080" height="1920" fill={COLORS.bg} />
      <rect x="47" y="510" width="986" height="900" rx="24" fill="url(#maj-dots)" />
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
            fill={active ? COLORS.bg : COLORS.ink}
            fontFamily={FONT}
            fontSize={statusLabel.length > 9 ? '17' : '21'}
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
          НАБЛЮДАЕМЫЙ ШАГ
        </SvgLabel>
        <SvgLabel
          purpose="object-marking"
          x="194"
          y="124"
          fill={COLORS.ink}
          fontFamily={FONT}
          fontSize="28"
          fontWeight="750"
        >
          {caption}
        </SvgLabel>
      </g>
    </svg>
  </AnatomyStage>
);

const PathPin: React.FC<{x: number; y: number; label: string; hot?: boolean}> = ({x, y, label, hot}) => (
  <g transform={`translate(${x} ${y})`}>
    <rect
      x="-62"
      y="-40"
      width="124"
      height="46"
      rx="10"
      fill={hot ? COLORS.ink : COLORS.fillLight}
      stroke={hot ? COLORS.accent : COLORS.ink}
      strokeWidth="3.5"
    />
    <SvgLabel
      purpose="object-marking"
      x="0"
      y="-10"
      textAnchor="middle"
      fill={hot ? COLORS.bg : COLORS.ink}
      fontFamily={FONT}
      fontSize="24"
      fontWeight="800"
    >
      {label}
    </SvgLabel>
  </g>
);

const HeroCard: React.FC<{
  x: number;
  y: number;
  text: string;
  accent?: boolean;
  crossed?: boolean;
  opacity?: number;
}> = ({x, y, text, accent, crossed, opacity = 1}) => {
  const width = Math.max(168, Math.round(text.length * 16.5 + 44));
  const half = width / 2;
  return (
    <g transform={`translate(${x} ${y - 26})`} opacity={opacity}>
      <rect
        x={-half}
        y="-56"
        width={width}
        height="58"
        rx="12"
        fill={accent ? COLORS.accent : COLORS.bg}
        stroke={COLORS.ink}
        strokeWidth="4"
      />
      <path d="M-12 2L0 16L12 2Z" fill={COLORS.ink} />
      <SvgLabel
        purpose="object-marking"
        x="0"
        y="-19"
        textAnchor="middle"
        fill={accent ? COLORS.bg : COLORS.ink}
        fontFamily={FONT}
        fontSize="24"
        fontWeight="800"
      >
        {text}
      </SvgLabel>
      {crossed && (
        <rect x={-half + 6} y="-50" width={width - 12} height="46" rx="8" fill="none" stroke={COLORS.accent} strokeWidth="3.5" strokeDasharray="8 6" />
      )}
    </g>
  );
};

// Scene 01 (0..480f, 8.0s): Fork opens, trio walks Path A, hero stops at fork
export const Scene01ForkQuestion: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const trioP = ease(cue(frame, 18, 300));
  const heroP = ease(cue(frame, 60, 320));
  const active = frame >= 240;
  const built = buildForkScene({
    trioProgress: trioP,
    heroPath: 'wait',
    heroProgress: heroP,
    highlightA: frame >= 150,
  });

  return (
    <MajorityFrameShell
      chapter="01 / РАЗВИЛКА"
      title="Трое уходят на путь А"
      subtitle="Почему прохожий часто повторяет шаг группы?"
      progress={(scene.from + frame) / 2760}
      badge="ГРУППА 3 К 1 · РАЗВИЛКА"
      statusCode="3 → А"
      statusLabel={active ? 'РАЗВИЛКА ✓' : 'ВЫБОР'}
      caption={active ? 'Трое ушли по пути А — герой решает шаг' : 'Трое прохожих направляются по пути А'}
      active={active}
    >
      <Kit svg={built.svg} />
      <PathPin x={built.signAScreen[0]} y={built.signAScreen[1]} label="ПУТЬ А" hot={active} />
      <PathPin x={built.signBScreen[0]} y={built.signBScreen[1]} label="ПУТЬ Б" />
      <HeroCard x={built.heroScreen[0]} y={built.heroScreen[1]} text="А или Б?" />
    </MajorityFrameShell>
  );
};

// Scene 02 (480..1080f, 10.0s): Informational conformity — hero has [?] (no cue), uses trio as hint
export const Scene02InfoConformity: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const trioP = ease(cue(frame, 16, 260));
  const heroP = ease(cue(frame, 150, 410));
  const active = frame >= 300;
  const built = buildForkScene({
    trioProgress: trioP,
    heroPath: 'A',
    heroProgress: heroP,
    highlightA: frame >= 220,
  });

  return (
    <MajorityFrameShell
      chapter="02 / ИНФОРМАЦИОННЫЙ МОТИВ"
      title="Нет карты — группа как подсказка"
      subtitle="Когда путь неизвестен, чужой выбор служит ориентиром"
      progress={(scene.from + frame) / 2760}
      badge="МОТИВ 1 · ПОИСК ПОДСКАЗКИ"
      statusCode="? → А"
      statusLabel={active ? 'ПОДСКАЗКА ✓' : 'НЕЯСНО'}
      caption={active ? 'Без своих данных герой идёт за тройкой на А' : 'У героя нет ориентира — он смотрит на группу'}
      active={active}
    >
      <Kit svg={built.svg} />
      <PathPin x={built.signAScreen[0]} y={built.signAScreen[1]} label="ПУТЬ А" hot={active} />
      <PathPin x={built.signBScreen[0]} y={built.signBScreen[1]} label="ПУТЬ Б" />
      <HeroCard x={built.heroScreen[0]} y={built.heroScreen[1]} text={active ? 'А = подсказка' : 'Карта: ?'} accent={active} />
      {/* Explicit non-verbal cue card strip in upper artwork */}
      <g transform="translate(88 552)">
        <rect width="330" height="84" rx="14" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="3.5" />
        <SvgLabel purpose="object-marking" x="24" y="34" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          СВОЙ ОРИЕНТИР
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="24" y="67" fill={COLORS.ink} fontFamily={FONT} fontSize="26" fontWeight="800">
          НЕТ ДАННЫХ [ ? ]
        </SvgLabel>
      </g>
    </MajorityFrameShell>
  );
};

// Scene 03 (1080..1680f, 10.0s, PILOT HARDEST SCENE): Normative conformity — Path B barrier stays locked, hero yields to A
export const Scene03NormConformity: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const trioP = ease(cue(frame, 14, 220));
  const trioTurn = ease(cue(frame, 160, 260));
  const yieldP = ease(cue(frame, 200, 420));
  const active = frame >= 310;
  const gateState = forkGateState('normative-locked', frame);
  const built = buildForkScene({
    trioProgress: trioP,
    trioTurnBack: trioTurn,
    heroPath: 'A',
    heroProgress: yieldP,
    highlightA: active,
    highlightB: !active,
    gateState,
  });

  return (
    <MajorityFrameShell
      chapter="03 / НОРМАТИВНЫЙ МОТИВ"
      title="Знает путь Б, но идёт на А"
      subtitle="Даже со своим ориентиром человек уступает группе"
      progress={(scene.from + frame) / 2760}
      badge="МОТИВ 2 · НЕ ВЫДЕЛЯТЬСЯ"
      statusCode="Б ✕ → А"
      statusLabel={active ? 'УСТУПКА ✓' : 'ЗАМОК'}
      caption={active ? 'Барьер Б закрыт — герой повернул к тройке на А' : 'У героя ориентир Б, но рычаг не нажат'}
      active={active}
    >
      <Kit svg={built.svg} />
      <PathPin x={built.signAScreen[0]} y={built.signAScreen[1]} label="ПУТЬ А" hot={active} />
      <PathPin x={built.signBScreen[0]} y={built.signBScreen[1]} label="ПУТЬ Б" hot={!active} />
      <HeroCard
        x={built.heroScreen[0]}
        y={built.heroScreen[1]}
        text={active ? 'Б ✕ → А' : 'Мой: Б'}
        accent={!active}
        crossed={frame >= 245}
      />
      {/* Explicit own-cue vs group pressure gauge + mechanical lock badge */}
      <g transform="translate(88 552)">
        <rect width="420" height="92" rx="14" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="3.5" />
        <SvgLabel purpose="object-marking" x="24" y="36" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          {`ШЛАГБАУМ Б: ЗАКРЫТ (${Math.round(gateState.gateAngleDeg)}°)`}
        </SvgLabel>
        <rect x="24" y="52" width="372" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="24" y="52" width={Math.max(24, 372 * yieldP)} height="22" rx="11" fill={COLORS.accent} />
      </g>
    </MajorityFrameShell>
  );
};

// Scene 04 (1680..2220f, 9.0s): Side-by-side motive comparison separating identical outer steps
export const Scene04MotiveContrast: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const splitP = ease(cue(frame, 20, 340));
  const active = frame >= 270;
  const barW = 340 * splitP;

  return (
    <MajorityFrameShell
      chapter="04 / ДВА РАЗНЫХ МОТИВА"
      title="Один шаг — две причины"
      subtitle="Снаружи оба раза путь А, внутри разные задачи"
      progress={(scene.from + frame) / 2760}
      badge="СРАВНЕНИЕ МОТИВОВ"
      statusCode="1 / 2"
      statusLabel={active ? 'РАЗЛИЧИЕ ✓' : 'СВЕРКА'}
      caption={active ? 'Подсказка при незнании и страх выделяться' : 'Сопоставляем оба перехода на путь А'}
      active={active}
    >
      {/* Top shared outer observation */}
      <g transform="translate(100 568)">
        <rect width="880" height="126" rx="18" fill={COLORS.ink} stroke={COLORS.ink} strokeWidth="4" />
        <SvgLabel purpose="object-marking" x="440" y="50" textAnchor="middle" fill={COLORS.accent} fontFamily={FONT} fontSize="24" fontWeight="800" letterSpacing="2">
          ВНЕШНЕЕ ДЕЙСТВИЕ ОДИНАКОВОЕ
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="440" y="96" textAnchor="middle" fill={COLORS.bg} fontFamily={FONT} fontSize="34" fontWeight="800">
          ПОВОРОТ ЗА ТРОЙКОЙ НА ПУТЬ А
        </SvgLabel>
      </g>

      {/* Split connector arrows */}
      <path
        d={`M380 694V${694 + 86 * splitP}H295V${694 + 132 * splitP}`}
        fill="none"
        stroke={COLORS.ink}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={`M700 694V${694 + 86 * splitP}H785V${694 + 132 * splitP}`}
        fill="none"
        stroke={COLORS.accent}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Left card: Informational */}
      <g transform="translate(88 835)">
        <rect width="430" height="515" rx="20" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4.5" />
        <rect x="28" y="28" width="110" height="44" rx="10" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3" />
        <SvgLabel purpose="object-marking" x="83" y="58" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="800">
          [ ? ]
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="128" fill={COLORS.ink} fontFamily={FONT} fontSize="34" fontWeight="800">
          Информационный
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="170" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="26" fontWeight="650">
          Нет своего ориентира
        </SvgLabel>
        <path d="M28 206H402" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".4" />
        <SvgLabel purpose="object-marking" x="28" y="258" fill={COLORS.ink} fontFamily={FONT} fontSize="26" fontWeight="750">
          Цель: найти верный путь
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="302" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="24" fontWeight="650">
          Группа = источник данных
        </SvgLabel>
        <rect x="28" y="356" width="374" height="32" rx="16" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3" />
        <rect x="28" y="356" width={Math.max(28, barW)} height="32" rx="16" fill={COLORS.inkSoft} />
        <SvgLabel purpose="object-marking" x="28" y="446" fill={COLORS.ink} fontFamily={FONT} fontSize="25" fontWeight="800">
          Меняется от новых фактов
        </SvgLabel>
      </g>

      {/* Right card: Normative */}
      <g transform="translate(562 835)">
        <rect width="430" height="515" rx="20" fill={COLORS.bg} stroke={COLORS.accent} strokeWidth="5" />
        <rect x="28" y="28" width="136" height="44" rx="10" fill={COLORS.accent} stroke={COLORS.ink} strokeWidth="3" />
        <SvgLabel purpose="object-marking" x="96" y="58" textAnchor="middle" fill={COLORS.bg} fontFamily={FONT} fontSize="24" fontWeight="800">
          [ Б → А ]
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="128" fill={COLORS.ink} fontFamily={FONT} fontSize="34" fontWeight="800">
          Нормативный
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="170" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="26" fontWeight="650">
          Свой ориентир Б уже есть
        </SvgLabel>
        <path d="M28 206H402" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".4" />
        <SvgLabel purpose="object-marking" x="28" y="258" fill={COLORS.ink} fontFamily={FONT} fontSize="26" fontWeight="750">
          Цель: не остаться одному
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="28" y="302" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="24" fontWeight="650">
          Группа = социальная норма
        </SvgLabel>
        <rect x="28" y="356" width="374" height="32" rx="16" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="3" />
        <rect x="28" y="356" width={Math.max(28, barW)} height="32" rx="16" fill={COLORS.accent} />
        <SvgLabel purpose="object-marking" x="28" y="446" fill={COLORS.ink} fontFamily={FONT} fontSize="25" fontWeight="800">
          Уступка ради группы
        </SvgLabel>
      </g>
    </MajorityFrameShell>
  );
};

// Scene 05 (2220..2760f, 9.0s): Independent choice — hero pulls lever, signal opens barrier gate, hero walks Path B
export const Scene05IndependentChoice: React.FC<{scene: SceneData}> = ({scene}) => {
  const frame = useCurrentFrame();
  const trioP = ease(cue(frame, 14, 300));
  const gateState = forkGateState('independent-release', frame);
  // Hero strictly walks Path B only AFTER barrier opens (gateState.heroPathProgress > 0!)
  const heroP = gateState.heroPathProgress;
  const isAfterCut = frame >= 268;
  const azimuth = isAfterCut ? 60 : 45;
  const active = frame >= 270;
  const built = buildForkScene({
    trioProgress: trioP,
    heroPath: 'B',
    heroProgress: heroP,
    highlightA: false,
    highlightB: true,
    gateState,
    azimuth,
  });

  const stageLabel =
    gateState.gateOpen >= 0.85
      ? 'ПУТЬ Б ОТКРЫТ ✓'
      : gateState.signalProgress > 0.05
        ? 'СИГНАЛ → ЗАМОК'
        : gateState.leverProgress > 0.05
          ? 'РЫЧАГ ↓'
          : 'КОНТАКТ С РЫЧАГОМ';

  return (
    <MajorityFrameShell
      chapter="05 / СВОЙ ОРИЕНТИР"
      title="Своя опора открывает путь Б"
      subtitle="Различая подсказку и давление, проще удержать свой шаг"
      progress={(scene.from + frame) / 2760}
      badge={`НЕЗАВИСИМЫЙ ВЫБОР · ${azimuth}°`}
      statusCode="1 → Б"
      statusLabel={active ? 'ПУТЬ Б ✓' : 'ОТКРЫТИЕ'}
      caption={active ? 'Рычаг → сигнал → барьер открыт: путь Б пройден' : 'Герой нажимает рычаг и снимает замок с пути Б'}
      active={active}
    >
      <Kit svg={built.svg} />
      <PathPin x={built.signAScreen[0]} y={built.signAScreen[1]} label="ПУТЬ А" />
      <PathPin x={built.signBScreen[0]} y={built.signBScreen[1]} label="ПУТЬ Б" hot />
      <HeroCard x={built.heroScreen[0]} y={built.heroScreen[1]} text={gateState.gateOpen >= 0.85 ? 'Мой путь Б ✓' : 'Открываю Б'} accent />
      {/* Physical causal chain readout chip inside top-left artwork */}
      <g transform="translate(88 552)">
        <rect width="456" height="92" rx="14" fill={COLORS.bg} stroke={gateState.gateOpen >= 0.85 ? COLORS.accent : COLORS.ink} strokeWidth="3.5" />
        <SvgLabel purpose="object-marking" x="24" y="36" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          {`${stageLabel} · ${Math.round(gateState.gateAngleDeg)}° · ${azimuth}°`}
        </SvgLabel>
        <rect x="24" y="52" width="408" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="24" y="52" width={Math.max(24, 408 * gateState.gateOpen)} height="22" rx="11" fill={COLORS.accent} />
      </g>
    </MajorityFrameShell>
  );
};
