import {Assembly, A as geometry, G, PART_NORM, type Point3} from './assembly';
import {evaluateChoreography} from './anatomy-choreography';
import {
  assertBlueprintContacts,
  type BlueprintSheet,
} from './blueprint-sheet';
import {roomProjection} from './room-projection';
import {iso, type Flat} from '../vendor/anatomy/iso-kit';

/**
 * Reusable high-craft Anatomy `Assembly` mechanisms for invisible AI / LLM concepts
 * (e.g. "How Claude works"): Tokenizer Conveyor, Context Window Frame,
 * Attention Prism Matrix, and Probability Selector Gate.
 *
 * Every mechanism:
 * - is pure TypeScript (zero React/DOM; safe for node:test / tsx --test),
 * - builds >= 30 named volumetric Assembly parts with bevels, mounts, pins & depth order,
 * - computes exact normalized math (e.g. softmax probabilities summing to 1.0),
 * - ships a verified BlueprintSheet with shared contact coordinates,
 * - stays deterministic per frame with real anticipation + mechanical settle.
 */

export const AI_MECHANISM_FPS = 60;
export const AI_MECHANISM_FRAMES = 300; // 5s per mechanism study

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Softmax over numeric logits; deterministic, strictly sums to 1.0. */
export function softmax(logits: readonly number[], temperature = 1): number[] {
  const temp = Math.max(0.1, temperature);
  const scaled = logits.map((v) => v / temp);
  const maxL = Math.max(...scaled);
  const exps = scaled.map((v) => Math.exp(v - maxL));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

export interface MechanismBuildResult {
  name: string;
  assembly: Assembly;
  svg: string;
  partCount: number;
  lintIssues: string[];
  boundsScreen: [number, number, number, number];
  anchorsScreen: Record<string, Flat>;
}

function screenBoundsOf(P: ReturnType<typeof roomProjection>, pts: readonly Point3[]): [number, number, number, number] {
  const proj = pts.map((p) => iso(p, P));
  const xs = proj.map((p) => p[0]);
  const ys = proj.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Shared helper: 4 machined corner mounting feet + hex bolt caps seated on plinth top. */
function addCornerFeetAndBolts(
  A: Assembly,
  x0: number,
  y0: number,
  w: number,
  d: number,
  topZ: number,
  inset = 2.0,
) {
  const corners: [number, number][] = [
    [x0 + inset + 0.4, y0 + inset + 0.4],
    [x0 + w - inset - 0.4, y0 + inset + 0.4],
    [x0 + inset + 0.4, y0 + d - inset - 0.4],
    [x0 + w - inset - 0.4, y0 + d - inset - 0.4],
  ];
  corners.forEach(([cx, cy], i) => {
    A.cyl(`foot-${i}`, cx, cy, 1.25, 0, 0.9, {tone: 'lo', bevel: 0.14, ground: true, bias: -110});
    A.cyl(`bolt-${i}`, cx, cy, 0.65, topZ, 0.52, {tone: 'hi', bevel: 0.1, bias: -40});
  });
}

// ============================================================================
// 1. TOKENIZER CONVEYOR — slices raw text strip into discrete machined tokens
// ============================================================================

const TOKEN_WIDTHS = [5, 5.6, 4.8, 5.6] as const;
const BLADE_X = 2.3;
const BLADE_WIDTH = 1;
const tokenOffsets = TOKEN_WIDTHS.map((_, i) =>
  TOKEN_WIDTHS.slice(0, i).reduce<number>((x, width) => x + width + BLADE_WIDTH, 0));
const feedAtSeam = (right: number) => BLADE_X + BLADE_WIDTH / 2 - tokenOffsets[right];

export const TOKENIZER_BLUEPRINT: BlueprintSheet = {
  objectId: 'tokenizer-conveyor',
  kind: 'mechanism',
  units: 'kit',
  bounds: {width: 50, depth: 22, height: 25},
  sources: [
    {id: 'spec-1', view: 'three-quarter', ref: 'docs/ai-mechanisms.md#tokenizer-conveyor'},
  ],
  parts: [
    {id: 'plinth', mount: 'ground', dimensions: [48, 22, 2.2], purpose: 'Станина конвейера'},
    {id: 'rail-bed', mount: 'plinth', dimensions: [44, 14.4, 1.5], purpose: 'Ложе транспортных роликов'},
    {id: 'gantry-left', mount: 'plinth', dimensions: [3.4, 3.2, 14.5], purpose: 'Левая стойка резака'},
    {id: 'gantry-right', mount: 'plinth', dimensions: [3.4, 3.2, 14.5], purpose: 'Правая стойка резака'},
    {id: 'cutter-bar', mount: 'gantry-left', dimensions: [3.8, 11.6, 2.4], purpose: 'Каретка вертикального ножа'},
    {id: 'cutter-blade', mount: 'cutter-bar', dimensions: [1, 9.6, 2.4], purpose: 'Лезвие в зазоре между блоками'},
    ...TOKEN_WIDTHS.map((width, i) => ({id: 'tok-' + i, mount: 'rail-bed', dimensions: [width, 8.4, 2.35] as Point3, purpose: 'Блок на роликах'})),
  ],
  contacts: [
    {
      id: 'bed-on-plinth',
      fromPart: 'rail-bed',
      toPart: 'plinth',
      fromPoint: [0, 0, 3.1],
      toPoint: [0, 0, 3.1],
      mode: 'seat',
      tolerance: 0.05,
    },
    {
      id: 'cutter-blade-seat',
      fromPart: 'cutter-blade',
      toPart: 'tok-2',
      fromPoint: [1.8, 0, 6.6],
      toPoint: [1.8, 0, 6.6],
      mode: 'slide',
      tolerance: 0.05,
    },
  ],
  simplificationLimit: 'Символьная метафора деления текста на токены; не отражает конкретную таблицу BPE.',
};

export interface TokenizerState {
  frame: number;
  beltProgress: number;
  tokens: {x: number; width: number}[];
  bladeZ: number;
  cuts: number;
  cutterDrop: number; // 0 = raised, 1 = seated down on strip
  cutFlash: number;
  activeTokenIndex: number;
}

export function tokenizerState(frameInput: number): TokenizerState {
  const frame = Math.max(0, Math.min(AI_MECHANISM_FRAMES - 1, frameInput));
  // Hold the entire train still while a blade is between two adjacent blocks.
  const feed = (start: number, duration: number) => {
    const t = clamp01((frame - start) / duration);
    return t * t * (3 - 2 * t);
  };
  const stroke = (start: number) => {
    const down = evaluateChoreography(frame, start, 32, {
      anticipationFrames: 8, anticipationShare: 0.06, mainFrames: 20,
    });
    return down.travel - feed(start + 32, 24);
  };
  const strokes = [68, 162].map((start) => ({start, depth: stroke(start)}));
  const cutterDrop = strokes.reduce((sum, s) => sum + s.depth, 0);
  const approach = feed(8, 60);
  const advance = feed(124, 38);
  const exit = feed(218, 60);
  const origin = lerp(-19.5, feedAtSeam(3), approach) +
    (feedAtSeam(2) - feedAtSeam(3)) * advance + 1.8 * exit;
  const tokens = TOKEN_WIDTHS.map((width, i) => ({
    x: origin + tokenOffsets[i] + (i >= 3 ? 0.8 * advance : 0) + (i >= 2 ? 0.8 * exit : 0),
    width,
  }));
  const bladeZ = 11.1 - cutterDrop * 4.7;
  const engaged = bladeZ <= 8.05;
  // Count each bottom-out once, retaining it during withdrawal and the next feed.
  const cuts = strokes.filter(({start, depth}) => depth >= 1 || frame > start + 32).length;
  return {
    frame, tokens, bladeZ, cuts,
    beltProgress: (origin + 19.5) / (feedAtSeam(2) + 1.8 + 19.5),
    cutterDrop, cutFlash: engaged ? 1 : 0, activeTokenIndex: 3 - cuts,
  };
}

export function buildTokenizerConveyor(frame: number, unitsPerRoom = 6.2): MechanismBuildResult {
  const st = tokenizerState(frame);
  const P = roomProjection(unitsPerRoom, 45);
  const A = new Assembly('tokenizer', P, {role: 'mechanism'});

  // Base plinth grounded on floor
  A.slab('plinth', {x: -24, y: -11, w: 48, d: 22, r: 2.0}, 0.9, 2.2, {
    tone: 'lo',
    bevel: 0.22,
    ground: true,
    shadow: 'hero',
    bias: -100,
  });
  addCornerFeetAndBolts(A, -24, -11, 48, 22, 3.1, 2.2);

  // Conveyor bed & side guide rails
  A.slab('rail-bed', {x: -22, y: -7.2, w: 44, d: 14.4, r: 1.0}, 3.1, 1.5, {tone: 'mid', bevel: 0.16, bias: -70});
  A.slab('rail-front', {x: -22, y: 6.4, w: 44, d: 1.4, r: 0.4}, 4.6, 1.6, {tone: 'hi', bevel: 0.12, bias: -10});
  A.slab('rail-back', {x: -22, y: -7.8, w: 44, d: 1.4, r: 0.4}, 4.6, 1.6, {tone: 'hi', bevel: 0.12, bias: -60});

  // 7 turned rollers along conveyor bed
  for (let i = 0; i < 7; i++) {
    const rx = -18 + i * 6.0;
    const F = G.frameAlong([rx, -6.1, 4.75], [0, 1, 0]);
    A.disc(`roller-${i}`, 0, 12.2, 0.95, F, {tone: i % 2 === 0 ? 'hi' : 'mid', bias: -30});
  }

  // Input feed chute (left) & output tray lip (right)
  A.slab('in-chute', {x: -24.5, y: -5.4, w: 4.5, d: 10.8, r: 0.6}, 4.6, 2.6, {tone: 'mid', bevel: 0.14});
  A.slab('out-tray', {x: 19.8, y: -6.2, w: 5.2, d: 12.4, r: 0.8}, 3.1, 2.2, {tone: 'lo', bevel: 0.14});

  // Token blocks moving across rollers, separating visibly after the cutter gate
  st.tokens.forEach(({x: tx, width: w}, i) => {
    const t = {id: 'tok-' + i, w, tone: i % 2 ? 'mid' as const : 'hi' as const};
    const lit = i === st.activeTokenIndex;
    A.slab(t.id, {x: tx, y: -4.2, w: t.w, d: 8.4, r: 0.7}, 5.7, 2.35, {
      tone: lit ? 'hi' : t.tone,
      lit,
      bevel: 0.18,
    });
    // Machined registration notch on top of each token block
    A.slab(`${t.id}-cap`, {x: tx + 0.9, y: -2.4, w: Math.max(1.8, t.w - 1.8), d: 4.8, r: 0.4}, 8.05, 0.5, {
      tone: lit ? 'hi' : 'lo',
      lit,
      bevel: 0.08,
    });
  });

  // Heavy cutter gantry arch centered at x = 2
  const gx = BLADE_X - 1.7;
  A.slab('gantry-left', {x: gx, y: -9.8, w: 3.4, d: 3.2, r: 0.6}, 3.1, 14.5, {tone: 'mid', bevel: 0.15});
  A.slab('gantry-right', {x: gx, y: 6.6, w: 3.4, d: 3.2, r: 0.6}, 3.1, 14.5, {tone: 'mid', bevel: 0.15});
  A.slab('gantry-bridge', {x: gx - 0.6, y: -10.2, w: 4.6, d: 20.4, r: 1.0}, 17.6, 2.8, {tone: 'hi', bevel: 0.2});
  A.cyl('actuator-housing', gx + 1.7, 0, 2.2, 20.4, 3.0, {tone: 'mid', bevel: 0.2});
  A.cyl('actuator-cap', gx + 1.7, 0, 1.3, 23.4, 0.9, {tone: 'hi', lit: st.cutFlash > 0.5, bevel: 0.12});

  // Dual vertical guide rods for the cutter carriage
  A.cyl('guide-rod-b', gx + 1.7, -5.2, 0.48, 4.6, 13.0, {tone: 'hi', bevel: 0.08});
  A.cyl('guide-rod-f', gx + 1.7, 5.2, 0.48, 4.6, 13.0, {tone: 'hi', bevel: 0.08});

  // Moving cutter bar & coral blade edge (the carriage clears the token caps)
  const dropZ = st.bladeZ + 2.4;
  A.slab('cutter-bar', {x: gx - 0.2, y: -5.8, w: 3.8, d: 11.6, r: 0.6}, dropZ, 2.4, {
    tone: 'hi',
    bevel: 0.16,
  });
  A.slab('cutter-blade', {x: BLADE_X - BLADE_WIDTH / 2, y: -4.8, w: BLADE_WIDTH, d: 9.6, r: 0.25}, st.bladeZ, 2.4, {
    tone: 'hi',
    lit: st.cutFlash > 0.35,
    bevel: 0.06,
  });

  // Status side housing + graduated marker lamp
  A.slab('ctrl-box', {x: -6.2, y: 7.8, w: 6.4, d: 2.6, r: 0.5}, 3.1, 4.8, {tone: 'lo', bevel: 0.12});
  A.ball('ctrl-lamp', [-3.0, 9.1, 8.6], 0.85, {tone: 'hi', lit: st.cutFlash > 0.35});

  const svg = A.svg();
  const boundsScreen = screenBoundsOf(P, [
    [-25, -11, 0],
    [25, 11, 0],
    [0, 0, 24.5],
    [-25, 11, 0],
    [25, -11, 0],
  ]);

  return {
    name: 'tokenizer-conveyor',
    svg,
    assembly: A,
    partCount: A.parts,
    lintIssues: A.lint(),
    boundsScreen,
    anchorsScreen: {
      cutterTip: iso([BLADE_X, 0, st.bladeZ], P),
      activeToken: iso([st.tokens[st.activeTokenIndex].x + TOKEN_WIDTHS[st.activeTokenIndex] / 2, 0, 8.55], P),
      inChute: iso([-22.5, 0, 7.2], P),
      outTray: iso([22.0, 0, 5.5], P),
    },
  };
}

// ============================================================================
// 2. CONTEXT WINDOW FRAME — sliding aperture reveals active memory slots
// ============================================================================

export const CONTEXT_WINDOW_BLUEPRINT: BlueprintSheet = {
  objectId: 'context-window-frame',
  kind: 'mechanism',
  units: 'kit',
  bounds: {width: 48, depth: 18, height: 18},
  sources: [
    {id: 'spec-1', view: 'three-quarter', ref: 'docs/ai-mechanisms.md#context-window-frame'},
  ],
  parts: [
    {id: 'plinth', mount: 'ground', dimensions: [48, 18, 2.0], purpose: 'Базовая плита памяти'},
    {id: 'rack-rail', mount: 'plinth', dimensions: [44, 10.4, 2.1], purpose: 'Направляющая рейка слотов'},
    {id: 'stanchion-l', mount: 'plinth', dimensions: [2.2, 13.6, 10.8], purpose: 'Стойка привода'},
    {id: 'mask-left', mount: 'rack-rail', dimensions: [1.35, 12.8, 1.9], purpose: 'Скользящее окно контекста'},
  ],
  contacts: [
    {
      id: 'rail-on-plinth',
      fromPart: 'rack-rail',
      toPart: 'plinth',
      fromPoint: [0, 0, 2.9],
      toPoint: [0, 0, 2.9],
      mode: 'seat',
      tolerance: 0.05,
    },
  ],
  simplificationLimit: 'Показывает конечную ширину окна контекста (5 активных из 8 слотов).',
};

export interface ContextWindowState {
  frame: number;
  windowStart: number; // fractional 0..3
  activeSlot: number; // integer 0..7
  windowSize: number;
  evictedCount: number;
}

export function contextWindowState(frameInput: number): ContextWindowState {
  const frame = Math.max(0, Math.min(AI_MECHANISM_FRAMES - 1, frameInput));
  const ch = evaluateChoreography(frame, 36, 200, {
    fps: AI_MECHANISM_FPS,
    anticipationFrames: 10,
    anticipationShare: 0.03,
    mainFrames: 165,
  });
  const windowStart = Math.max(0, Math.min(3, ch.main * 3));
  const windowSize = 5;
  const evictedCount = Math.round(windowStart);
  const activeSlot = evictedCount + windowSize - 1;
  return {frame, windowStart, activeSlot, windowSize, evictedCount};
}

export function buildContextWindowFrame(frame: number, unitsPerRoom = 6.1): MechanismBuildResult {
  const st = contextWindowState(frame);
  const P = roomProjection(unitsPerRoom, 45);
  const A = new Assembly('context-window', P, {role: 'mechanism'});

  // Base plinth
  A.slab('plinth', {x: -24, y: -9, w: 48, d: 18, r: 2.0}, 0.9, 2.0, {
    tone: 'lo',
    bevel: 0.22,
    ground: true,
    shadow: 'hero',
    bias: -100,
  });
  addCornerFeetAndBolts(A, -24, -9, 48, 18, 2.9, 2.0);

  // Machined rack rail bed
  A.slab('rack-rail', {x: -22, y: -5.2, w: 44, d: 10.4, r: 1.0}, 2.9, 2.1, {tone: 'mid', bevel: 0.16, bias: -70});

  // End stanchions holding dual lead screws
  A.slab('stanchion-l', {x: -23.0, y: -6.8, w: 2.2, d: 13.6, r: 0.6}, 2.9, 10.8, {tone: 'mid', bevel: 0.14, bias: -55});
  A.slab('stanchion-r', {x: 20.8, y: -6.8, w: 2.2, d: 13.6, r: 0.6}, 2.9, 10.8, {tone: 'mid', bevel: 0.14, bias: 20});

  // Dual lead screw rods spanning stanchions
  const screwBack = G.frameAlong([-20.8, -5.6, 11.4], [1, 0, 0]);
  const screwFront = G.frameAlong([-20.8, 5.6, 11.4], [1, 0, 0]);
  A.disc('screw-back', 0, 41.6, 0.52, screwBack, {tone: 'hi'});
  A.disc('screw-front', 0, 41.6, 0.52, screwFront, {tone: 'hi'});
  // Drive handwheel on right stanchion
  const wheelF = G.frameAlong([23.0, 5.6, 11.4], [1, 0, 0]);
  A.disc('drive-wheel', 0, 1.3, 2.1, wheelF, {tone: 'hi'});

  // 8 token memory slots seated inside rack rail
  const slotPitch = 5.05;
  const startX = -19.8;
  for (let i = 0; i < 8; i++) {
    const sx = startX + i * slotPitch;
    const inWindow = i >= st.evictedCount && i <= st.activeSlot;
    const isNewest = i === st.activeSlot;
    const zH = inWindow ? (isNewest ? 5.8 : 4.7) : 2.9;
    A.slab(`slot-${i}`, {x: sx, y: -3.2, w: 4.15, d: 6.4, r: 0.55}, 5.0, zH, {
      tone: isNewest ? 'hi' : inWindow ? 'hi' : 'lo',
      lit: isNewest,
      bevel: 0.14,
    });
    // Small index pin seated flush on top of each token block
    A.cyl(`slot-pin-${i}`, sx + 2.08, 0, 0.62, 5.0 + zH, 0.55, {
      tone: isNewest ? 'hi' : 'mid',
      lit: isNewest,
      bevel: 0.08,
    });
  }

  // Sliding caliper mask gantry (bridges front & back lead screws cleanly)
  const wx0 = startX - 0.6 + st.windowStart * slotPitch;
  const windowW = st.windowSize * slotPitch + 0.35;
  A.slab('mask-left', {x: wx0, y: -6.4, w: 1.35, d: 12.8, r: 0.4}, 11.5, 1.9, {tone: 'hi', bevel: 0.12});
  A.slab('mask-right', {x: wx0 + windowW - 1.35, y: -6.4, w: 1.35, d: 12.8, r: 0.4}, 11.5, 1.9, {
    tone: 'hi',
    lit: true,
    bevel: 0.12,
  });
  A.slab('mask-bar-back', {x: wx0, y: -6.5, w: windowW, d: 1.6, r: 0.35}, 12.2, 1.5, {tone: 'mid', bevel: 0.1});
  A.slab('mask-bar-front', {x: wx0, y: 4.9, w: windowW, d: 1.6, r: 0.35}, 12.2, 1.5, {tone: 'mid', bevel: 0.1});
  // Sliding pointer nub riding the front window bar
  A.cyl('mask-pointer', wx0 + windowW - 0.68, 5.7, 0.9, 13.7, 1.2, {tone: 'hi', lit: true, bevel: 0.1});

  const svg = A.svg();
  const boundsScreen = screenBoundsOf(P, [
    [-25, -9, 0],
    [25, 9, 0],
    [0, 0, 15.5],
    [-25, 9, 0],
    [25, -9, 0],
  ]);

  return {
    name: 'context-window-frame',
    svg,
    assembly: A,
    partCount: A.parts,
    lintIssues: A.lint(),
    boundsScreen,
    anchorsScreen: {
      windowLeft: iso([wx0, 5.7, 12.8], P),
      windowRight: iso([wx0 + windowW, 5.7, 12.8], P),
      newestToken: iso([startX + st.activeSlot * slotPitch + 2.08, 0, 11.2], P),
    },
  };
}

// ============================================================================
// 3. ATTENTION PRISM MATRIX — Query carriage links to weighted Key/Value columns
// ============================================================================

export const ATTENTION_BLUEPRINT: BlueprintSheet = {
  objectId: 'attention-prism-matrix',
  kind: 'mechanism',
  units: 'kit',
  bounds: {width: 44, depth: 30, height: 22},
  sources: [
    {id: 'spec-1', view: 'three-quarter', ref: 'docs/ai-mechanisms.md#attention-prism-matrix'},
  ],
  parts: [
    {id: 'plinth', mount: 'ground', dimensions: [44, 30, 2.2], purpose: 'Опорная плита матрицы внимания'},
    {id: 'q-bed', mount: 'plinth', dimensions: [7.5, 24, 2], purpose: 'Направляющая запроса (Query)'},
    {id: 'kv-bed', mount: 'plinth', dimensions: [9.5, 24, 2], purpose: 'Основание банка ключей (Key/Value)'},
    {id: 'q-carriage', mount: 'q-bed', dimensions: [5.5, 5.2, 4.4], purpose: 'Каретка запроса'},
  ],
  contacts: [
    {
      id: 'q-rail-seat',
      fromPart: 'q-bed',
      toPart: 'plinth',
      fromPoint: [-14, 0, 3.1],
      toPoint: [-14, 0, 3.1],
      mode: 'seat',
      tolerance: 0.05,
    },
    {
      id: 'kv-bank-seat',
      fromPart: 'kv-bed',
      toPart: 'plinth',
      fromPoint: [12, 0, 3.1],
      toPoint: [12, 0, 3.1],
      mode: 'seat',
      tolerance: 0.05,
    },
  ],
  simplificationLimit: 'Один шаг внимания из одной Query-позиции к шести Key-колонкам.',
};

export interface AttentionState {
  frame: number;
  queryIndex: number; // 0..2 animated focus shift
  queryY: number;
  weights: number[]; // 6 normalized weights summing to 1.0
  topKeyIndex: number;
}

const KEY_LABELS = ['КТО', 'КОТ', 'СПАЛ', 'НА', 'ТЁПЛОЙ', 'КРЫШЕ'] as const;
const ATTENTION_LOGITS: readonly (readonly number[])[] = [
  [0.2, 2.2, 0.9, -0.5, 0.3, 0.8],
  [0.4, 1.1, 2.1, 0.1, 0.5, 1.6],
  [0.1, 1.8, 0.7, 0.3, 1.5, 2.6],
];

export function attentionState(frameInput: number): AttentionState {
  const frame = Math.max(0, Math.min(AI_MECHANISM_FRAMES - 1, frameInput));
  const phase = clamp01((frame - 20) / 240);
  const queryIndex = phase < 0.35 ? 0 : phase < 0.7 ? 1 : 2;
  const t = clamp01((frame - 20) / 220);
  const aIdx = t < 0.5 ? 0 : 1;
  const localT = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const logits = ATTENTION_LOGITS[aIdx].map((v, i) => lerp(v, ATTENTION_LOGITS[aIdx + 1][i], localT));
  const weights = softmax(logits, 0.9);
  const topKeyIndex = weights.reduce((best, w, i) => (w > weights[best] ? i : best), 0);
  const qCh = evaluateChoreography(frame, 20, 220, {
    fps: AI_MECHANISM_FPS,
    anticipationFrames: 8,
    anticipationShare: 0.02,
    mainFrames: 195,
  });
  const queryY = -6.0 + qCh.travel * 12.0;
  return {frame, queryIndex, queryY, weights, topKeyIndex};
}

export function buildAttentionPrismMatrix(frame: number, unitsPerRoom = 6.2): MechanismBuildResult {
  const st = attentionState(frame);
  const P = roomProjection(unitsPerRoom, 45);
  const A = new Assembly('attention-matrix', P, {role: 'mechanism'});

  // Base datum plinth
  A.slab('plinth', {x: -22, y: -15, w: 44, d: 30, r: 2.0}, 0.9, 2.2, {
    tone: 'lo',
    bevel: 0.22,
    ground: true,
    shadow: 'hero',
    bias: -100,
  });
  addCornerFeetAndBolts(A, -22, -15, 44, 30, 3.1, 2.1);

  // Left Query guide bed (raised cleanly above plinth so its rail never fights bridge-plate key)
  A.slab('q-bed', {x: -18, y: -12, w: 7.5, d: 24, r: 1.0}, 3.1, 2.0, {tone: 'mid', bevel: 0.16, bias: -55});
  // Right Key/Value manifold bed
  A.slab('kv-bed', {x: 8.5, y: -12, w: 9.5, d: 24, r: 1.0}, 3.1, 2.0, {tone: 'mid', bevel: 0.16, bias: -55});

  // Central machined routing bridge plate (seated strictly below beds)
  A.slab('bridge-plate', {x: -10.4, y: -11, w: 18.8, d: 22, r: 0.8}, 3.1, 0.9, {tone: 'lo', bevel: 0.1, bias: -80});
  // 4 guide studs along bridge
  for (let i = 0; i < 4; i++) {
    A.cyl(`bridge-stud-${i}`, -6.5 + (i % 2) * 11, i < 2 ? -8.5 : 8.5, 0.65, 4.0, 0.7, {tone: 'hi', bevel: 0.08});
  }

  // Active Query carriage sliding on left rail
  const qY = st.queryY;
  A.slab('q-carriage', {x: -17.0, y: qY - 2.6, w: 5.5, d: 5.2, r: 0.7}, 5.1, 4.4, {
    tone: 'hi',
    lit: true,
    bevel: 0.18,
    bias: 6,
  });
  A.cyl('q-emitter', -14.25, qY, 1.35, 9.5, 1.8, {tone: 'hi', lit: true, bevel: 0.14, bias: 7});
  // 3 fixed reference ticks along Query bed
  [-8, 0, 8].forEach((ty, i) => {
    A.cyl(`q-tick-${i}`, -17.5, ty, 0.35, 5.1, 0.4, {tone: 'lo', bevel: 0.06});
  });

  // 6 machined Key/Value columns on right bank, height strictly proportional to attention weight!
  const keyYs = [-10.0, -6.0, -2.0, 2.0, 6.0, 10.0];
  keyYs.forEach((ky, i) => {
    const w = st.weights[i];
    const isTop = i === st.topKeyIndex;
    const colH = 3.2 + w * 22.0;
    A.slab(`kv-base-${i}`, {x: 9.8, y: ky - 1.45, w: 6.8, d: 2.9, r: 0.45}, 5.1, 0.9, {
      tone: 'mid',
      bevel: 0.1,
    });
    A.cyl(`kv-col-${i}`, 13.2, ky, 1.28, 6.0, colH, {
      tone: isTop ? 'hi' : 'mid',
      lit: isTop,
      bevel: 0.16,
    });
    A.cyl(`kv-cap-${i}`, 13.2, ky, 0.72, 6.0 + colH, 0.55, {
      tone: 'hi',
      lit: isTop,
      bevel: 0.08,
    });

    // Weighted connection beam running from Query carriage face to each Key column collar
    const beamR = 0.24 + w * 0.92;
    A.pipe(
      `attn-beam-${i}`,
      [
        [-12.1, qY, 7.6],
        [-1.0, lerp(qY, ky, 0.48), 7.6 + w * 4.5],
        [13.2 - 1.28, ky, 6.6],
      ],
      beamR,
      {
        bend: 2.4,
        tone: isTop ? 'hi' : 'mid',
        lit: isTop,
        ends: [false, false],
        free: 'Schematic weighted attention link connecting Query carriage to Key column collar.',
      },
    );
  });

  const svg = A.svg();
  const boundsScreen = screenBoundsOf(P, [
    [-23, -15, 0],
    [23, 15, 0],
    [0, 0, 22],
    [-23, 15, 0],
    [23, -15, 0],
  ]);

  return {
    name: 'attention-prism-matrix',
    svg,
    assembly: A,
    partCount: A.parts,
    lintIssues: A.lint(),
    boundsScreen,
    anchorsScreen: {
      query: iso([-14.25, qY, 11.2], P),
      topKey: iso([13.2, keyYs[st.topKeyIndex], 6.5 + 3.2 + st.weights[st.topKeyIndex] * 22.0], P),
      topKeyLabel: KEY_LABELS[st.topKeyIndex] ? iso([16.8, keyYs[st.topKeyIndex], 5.5], P) : [0, 0],
    },
  };
}

// ============================================================================
// 4. PROBABILITY SELECTOR GATE — ranked chutes, weight bars, latched pawl & drop
// ============================================================================

export const PROBABILITY_GATE_BLUEPRINT: BlueprintSheet = {
  objectId: 'probability-selector-gate',
  kind: 'mechanism',
  units: 'kit',
  bounds: {width: 44, depth: 28, height: 22},
  sources: [
    {id: 'spec-1', view: 'three-quarter', ref: 'docs/ai-mechanisms.md#probability-selector-gate'},
  ],
  parts: [
    {id: 'plinth', mount: 'ground', dimensions: [44, 28, 2.2], purpose: 'Станина селектора вероятностей'},
    {id: 'hopper-bay-2', mount: 'plinth', dimensions: [6.2, 2.2, 9.6], purpose: 'Распределительный бункер кандидатов'},
    {id: 'chute-0', mount: 'plinth', dimensions: [4.8, 13.7, 1.6], purpose: 'Желоб кандидата'},
    {id: 'selector-pawl', mount: 'hopper-bay-2', dimensions: [4, 4, 3.4], purpose: 'Подвижная каретка-защёлка'},
  ],
  contacts: [
    {
      id: 'hopper-seat',
      fromPart: 'hopper-bay-2',
      toPart: 'plinth',
      fromPoint: [0, -12, 3.1],
      toPoint: [0, -12, 3.1],
      mode: 'seat',
      tolerance: 0.05,
    },
  ],
  simplificationLimit: 'Пять главных кандидатов с нормализованным распределением вероятностей.',
};

export interface ProbabilityGateState {
  frame: number;
  probabilities: number[];
  winnerIndex: number;
  pawlPos: number; // 0..4 continuous slide across chutes
  locked: boolean;
  dropProgress: number; // 0..1 winning token sliding into output tray
}

const CANDIDATE_LOGITS = [0.6, 1.3, 2.45, 0.9, 0.1] as const;
export const CANDIDATE_LABELS = ['столе', 'книге', 'крыше', 'доме', 'саду'] as const;

export function probabilityGateState(frameInput: number): ProbabilityGateState {
  const frame = Math.max(0, Math.min(AI_MECHANISM_FRAMES - 1, frameInput));
  const probabilities = softmax(CANDIDATE_LOGITS, 0.95);
  const winnerIndex = probabilities.reduce((b, p, i) => (p > probabilities[b] ? i : b), 0);

  // Selector carriage sweeps across options with anticipation, settles cleanly on winner with ZERO overshoot
  const sweep = evaluateChoreography(frame, 36, 130, {
    fps: AI_MECHANISM_FPS,
    anticipationFrames: 10,
    anticipationShare: 0.03,
    mainFrames: 98,
  });
  const pawlPos = Math.max(0, Math.min(4, sweep.main * winnerIndex + (1 - Math.min(1, frame / 130)) * 0.4));
  const locked = frame >= 158;
  const dropCh = evaluateChoreography(frame, 170, 92, {
    fps: AI_MECHANISM_FPS,
    anticipationFrames: 6,
    anticipationShare: 0.02,
    mainFrames: 65,
  });
  return {
    frame,
    probabilities,
    winnerIndex,
    pawlPos: locked ? winnerIndex : pawlPos,
    locked,
    dropProgress: clamp01(dropCh.main),
  };
}

export function buildProbabilitySelectorGate(frame: number, unitsPerRoom = 6.2): MechanismBuildResult {
  const st = probabilityGateState(frame);
  const P = roomProjection(unitsPerRoom, 45);
  const A = new Assembly('prob-gate', P, {role: 'mechanism'});

  // Base plinth
  A.slab('plinth', {x: -22, y: -14, w: 44, d: 28, r: 2.0}, 0.9, 2.2, {
    tone: 'lo',
    bevel: 0.22,
    ground: true,
    shadow: 'hero',
    bias: -100,
  });
  addCornerFeetAndBolts(A, -22, -14, 44, 28, 3.1, 2.0);

  // Rear distribution hopper segmented into 5 rear bays so every column paints cleanly in front!
  const xs = [-13.2, -6.6, 0, 6.6, 13.2];
  xs.forEach((cx, i) => {
    A.slab(`hopper-bay-${i}`, {x: cx - 3.1, y: -13.0, w: 6.2, d: 2.2, r: 0.45}, 3.1, 9.6, {
      tone: 'mid',
      bevel: 0.12,
      bias: -75,
    });
    A.slab(`hopper-cap-${i}`, {x: cx - 3.25, y: -13.2, w: 6.5, d: 2.6, r: 0.35}, 12.7, 1.1, {
      tone: 'hi',
      bevel: 0.1,
      bias: -70,
    });
  });
  A.slab('pilaster-l', {x: -19.2, y: -12.6, w: 2.0, d: 11.4, r: 0.5}, 3.1, 11.4, {tone: 'lo', bevel: 0.12, bias: -80});
  A.slab('pilaster-r', {x: 17.2, y: -12.6, w: 2.0, d: 11.4, r: 0.5}, 3.1, 11.4, {tone: 'lo', bevel: 0.12, bias: 20});

  // Overhead selector rail spanning pilasters
  const railF = G.frameAlong([-17.2, -3.6, 13.2], [1, 0, 0]);
  A.disc('selector-rail', 0, 34.4, 0.58, railF, {tone: 'hi', bias: 10});

  // 5 ranked probability chutes + visible counterweight columns standing cleanly in front of rear bays
  xs.forEach((cx, i) => {
    const p = st.probabilities[i];
    const isWinner = i === st.winnerIndex;
    const barH = 3.2 + p * 16.5;

    // Chute lane slab
    A.slab(`chute-${i}`, {x: cx - 2.4, y: -5.2, w: 4.8, d: 13.7, r: 0.6}, 3.1, 1.6, {
      tone: isWinner && st.locked ? 'hi' : 'mid',
      bevel: 0.12,
      bias: -40,
    });
    // Weighted counterweight column clearly visible in front of its own hopper bay
    A.slab(`weight-${i}`, {x: cx - 1.9, y: -9.8, w: 3.8, d: 3.4, r: 0.45}, 3.1, barH, {
      tone: isWinner && st.locked ? 'hi' : 'mid',
      lit: isWinner && st.locked,
      bevel: 0.14,
      bias: -25 + i,
    });
    // Machined stop cap on each column
    A.cyl(`weight-cap-${i}`, cx, -8.1, 0.72, 3.1 + barH, 0.55, {
      tone: 'hi',
      lit: isWinner && st.locked,
      bevel: 0.08,
      bias: -24 + i,
    });
    // Side lane dividers
    A.slab(`div-${i}`, {x: cx + 2.5, y: -5.2, w: 0.7, d: 13.2, r: 0.25}, 4.7, 1.1, {tone: 'lo', bevel: 0.06, bias: -30});
  });

  // Front output catch tray
  A.slab('catch-tray', {x: -17.5, y: 8.6, w: 35, d: 4.2, r: 0.9}, 3.1, 2.2, {tone: 'lo', bevel: 0.16, bias: -15});

  // Moving selector pawl carriage sliding cleanly along overhead rail
  const pawlX = lerp(xs[0], xs[4], st.pawlPos / 4);
  A.slab('selector-pawl', {x: pawlX - 2.0, y: -5.6, w: 4.0, d: 4.0, r: 0.6}, 11.4, 3.4, {
    tone: 'hi',
    lit: st.locked,
    bevel: 0.16,
    bias: 15,
  });
  A.cyl('pawl-detent', pawlX, -3.6, 0.95, 14.8, 1.2, {tone: 'hi', lit: st.locked, bevel: 0.1, bias: 16});

  // Winning token block dropping smoothly down the winning chute into output catch tray
  const winX = xs[st.winnerIndex];
  const tokY = lerp(-4.2, 9.6, st.dropProgress);
  const tokZ = lerp(4.7, 5.3, clamp01((tokY - 5.6) / 1.5));
  if (st.locked) A.slab('winner-token', {x: winX - 1.9, y: tokY - 1.5, w: 3.8, d: 3.0, r: 0.55}, tokZ, 2.1, {
    tone: 'hi',
    lit: true,
    bevel: 0.16,
    bias: 20,
  });

  const svg = A.svg();
  const boundsScreen = screenBoundsOf(P, [
    [-23, -14, 0],
    [23, 14, 0],
    [0, 0, 22],
    [-23, 14, 0],
    [23, -14, 0],
  ]);

  return {
    name: 'probability-selector-gate',
    svg,
    assembly: A,
    partCount: A.parts,
    lintIssues: A.lint(),
    boundsScreen,
    anchorsScreen: {
      pawl: iso([pawlX, -3.6, 15.8], P),
      winnerToken: iso([winX, tokY, tokZ + 2.2], P),
    },
  };
}

// ============================================================================
// 5. EMBEDDING SPACE STAGE — semantic coordinates, clusters & active vector probe
// ============================================================================

export const EMBEDDING_SPACE_BLUEPRINT: BlueprintSheet = {
  objectId: 'embedding-space-stage',
  kind: 'mechanism',
  units: 'kit',
  bounds: {width: 44, depth: 32, height: 22},
  sources: [
    {id: 'spec-1', view: 'three-quarter', ref: 'docs/ai-mechanisms.md#embedding-space-stage'},
  ],
  parts: [
    {id: 'plinth', mount: 'ground', dimensions: [44, 32, 2.2], purpose: 'Координатная плита пространства смыслов'},
    {id: 'axis-x-bed', mount: 'plinth', dimensions: [38, 1.8, 1.3], purpose: 'Направляющая оси X'},
    {id: 'axis-y-bed', mount: 'plinth', dimensions: [1.8, 26.4, 1.3], purpose: 'Направляющая оси Y'},
    {id: 'caliper-x-shoe', mount: 'axis-x-bed', dimensions: [2.2, 2, 1.7], purpose: 'Подвижный указатель вектора'},
  ],
  contacts: [
    {
      id: 'axis-x-seat',
      fromPart: 'axis-x-bed',
      toPart: 'plinth',
      fromPoint: [0, -12.3, 3.1],
      toPoint: [0, -12.3, 3.1],
      mode: 'seat',
      tolerance: 0.05,
    },
    {
      id: 'axis-y-seat',
      fromPart: 'axis-y-bed',
      toPart: 'plinth',
      fromPoint: [-18.5, 0, 3.1],
      toPoint: [-18.5, 0, 3.1],
      mode: 'seat',
      tolerance: 0.05,
    },
  ],
  simplificationLimit: 'Трёхмерная проекция векторного пространства (реальные модели имеют тысячи осей).',
};

interface EmbeddingPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  cluster: 'animal' | 'place' | 'action';
}

const EMBEDDING_POINTS: readonly EmbeddingPoint[] = [
  {id: 'cat', label: 'КОТ', x: -8.5, y: -3.5, z: 9.2, cluster: 'animal'},
  {id: 'kitten', label: 'КОТЁНОК', x: -5.2, y: -5.5, z: 7.4, cluster: 'animal'},
  {id: 'dog', label: 'ПЁС', x: -11.5, y: -1.0, z: 6.8, cluster: 'animal'},
  {id: 'roof', label: 'КРЫША', x: 7.5, y: -4.2, z: 8.6, cluster: 'place'},
  {id: 'house', label: 'ДОМ', x: 10.8, y: -1.8, z: 6.4, cluster: 'place'},
  {id: 'room', label: 'КОМНАТА', x: 12.2, y: -6.2, z: 5.5, cluster: 'place'},
  {id: 'sleep', label: 'СПАЛ', x: 1.5, y: 7.2, z: 7.8, cluster: 'action'},
  {id: 'rest', label: 'ДРЕМАЛ', x: -1.8, y: 9.0, z: 6.2, cluster: 'action'},
];

export interface EmbeddingSpaceState {
  frame: number;
  focusIndex: number;
  probeX: number;
  probeY: number;
  probeZ: number;
  nearestDistance: number;
}

export function embeddingSpaceState(frameInput: number): EmbeddingSpaceState {
  const frame = Math.max(0, Math.min(AI_MECHANISM_FRAMES - 1, frameInput));
  // Smooth move from initial offset to "КОТ" cluster node (index 0) and pulse onto neighbor "КОТЁНОК"
  const move = evaluateChoreography(frame, 20, 140, {
    fps: AI_MECHANISM_FPS,
    anticipationFrames: 10,
    anticipationShare: 0.03,
    mainFrames: 105,
  });
  const t = move.travel;
  const start = EMBEDDING_POINTS[6]; // СПАЛ
  const target = EMBEDDING_POINTS[0]; // КОТ
  const probeX = lerp(start.x, target.x, t);
  const probeY = lerp(start.y, target.y, t);
  const probeZ = lerp(start.z, target.z, t);
  const neighbor = EMBEDDING_POINTS[1];
  const nearestDistance = Math.hypot(probeX - neighbor.x, probeY - neighbor.y);
  return {
    frame,
    focusIndex: t > 0.65 ? 0 : 6,
    probeX,
    probeY,
    probeZ,
    nearestDistance,
  };
}

export function buildEmbeddingSpaceStage(frame: number, unitsPerRoom = 6.2): MechanismBuildResult {
  const st = embeddingSpaceState(frame);
  const P = roomProjection(unitsPerRoom, 45);
  const A = new Assembly('embedding-space', P, {role: 'mechanism'});

  // Base datum plinth
  A.slab('plinth', {x: -22, y: -16, w: 44, d: 32, r: 2.0}, 0.9, 2.2, {
    tone: 'lo',
    bevel: 0.22,
    ground: true,
    shadow: 'hero',
    bias: -100,
  });
  addCornerFeetAndBolts(A, -22, -16, 44, 32, 3.1, 2.0);

  // Subtle recessed grid strips defining the semantic coordinate floor
  for (let gx = -12; gx <= 12; gx += 6) {
    A.slab(`grid-x-${gx}`, {x: gx - 0.18, y: -11.5, w: 0.36, d: 23, r: 0.1}, 3.1, 0.28, {tone: 'lo', bias: -85});
  }
  for (let gy = -8; gy <= 8; gy += 4) {
    A.slab(`grid-y-${gy}`, {x: -16.5, y: gy - 0.18, w: 33, d: 0.36, r: 0.1}, 3.1, 0.28, {tone: 'lo', bias: -85});
  }

  // 3 raised semantic cluster pads (animals / places / actions)
  A.slab('pad-animal', {x: -14.2, y: -8.2, w: 11.4, d: 9.8, r: 1.6}, 3.1, 0.9, {tone: 'mid', bevel: 0.14, bias: -70});
  A.slab('pad-place', {x: 4.8, y: -8.6, w: 10.6, d: 9.4, r: 1.6}, 3.1, 0.9, {tone: 'mid', bevel: 0.14, bias: -70});
  A.slab('pad-action', {x: -4.8, y: 4.6, w: 9.8, d: 6.8, r: 1.6}, 3.1, 0.9, {tone: 'mid', bevel: 0.14, bias: -70});

  // Back reference axis rails (X & Y) + end blocks
  A.slab('axis-x-bed', {x: -19, y: -13.2, w: 38, d: 1.8, r: 0.45}, 3.1, 1.3, {tone: 'mid', bevel: 0.1, bias: -60});
  A.slab('axis-y-bed', {x: -19.2, y: -13.2, w: 1.8, d: 26.4, r: 0.45}, 3.1, 1.3, {tone: 'mid', bevel: 0.1, bias: -60});
  const xRailF = G.frameAlong([-18, -12.3, 5.2], [1, 0, 0]);
  const yRailF = G.frameAlong([-18.3, -12.2, 5.2], [0, 1, 0]);
  A.disc('axis-x-rod', 0, 36, 0.42, xRailF, {tone: 'hi', bias: -50});
  A.disc('axis-y-rod', 0, 24.5, 0.42, yRailF, {tone: 'hi', bias: -50});
  A.cyl('origin-post', -18.3, -12.3, 1.05, 4.4, 2.2, {tone: 'hi', bevel: 0.1, bias: -48});

  // Sliding orthogonal coordinate calipers tracking the active probe (X, Y)
  const calXF = G.frameAlong([st.probeX, -12.3, 5.2], [0, 1, 0]);
  A.disc('caliper-x', 0, Math.max(2, st.probeY + 12.3), 0.24, calXF, {tone: 'hi', bias: 4});
  A.slab('caliper-x-shoe', {x: st.probeX - 1.1, y: -13.3, w: 2.2, d: 2.0, r: 0.35}, 4.5, 1.7, {
    tone: 'hi',
    lit: true,
    bevel: 0.08,
    bias: 6,
  });
  A.slab('caliper-y-shoe', {x: -19.3, y: st.probeY - 1.1, w: 2.0, d: 2.2, r: 0.35}, 4.5, 1.7, {
    tone: 'hi',
    lit: true,
    bevel: 0.08,
    bias: 6,
  });

  // Cluster link bars connecting close synonyms inside each cluster
  const links: [number, number][] = [
    [0, 1],
    [0, 2],
    [3, 4],
    [3, 5],
    [6, 7],
  ];
  links.forEach(([aIdx, bIdx], li) => {
    const a = EMBEDDING_POINTS[aIdx];
    const b = EMBEDDING_POINTS[bIdx];
    A.pipe(
      `cluster-link-${li}`,
      [
        [a.x, a.y, a.z + 0.6],
        [b.x, b.y, b.z + 0.6],
      ],
      0.32,
      {
        tone: li < 2 ? 'hi' : 'mid',
        lit: li === 0,
        ends: [false, false],
        free: 'Semantic proximity link between neighboring tokens in embedding space.',
      },
    );
  });

  // 8 token coordinate stems + machined pucks
  EMBEDDING_POINTS.forEach((pt, i) => {
    const isFocus = i === 0;
    const isNeighbor = i === 1;
    A.cyl(`tok-base-${i}`, pt.x, pt.y, 1.15, 4.0, 0.75, {tone: 'lo', bevel: 0.1, bias: -20 + i});
    A.cyl(`tok-stem-${i}`, pt.x, pt.y, 0.42, 4.75, pt.z - 4.75, {
      tone: isFocus ? 'hi' : 'mid',
      lit: isFocus,
      bias: -10 + i,
    });
    A.cyl(`tok-puck-${i}`, pt.x, pt.y, isFocus ? 1.55 : isNeighbor ? 1.25 : 1.08, pt.z, isFocus ? 1.9 : 1.4, {
      tone: isFocus ? 'hi' : 'mid',
      lit: isFocus,
      bevel: 0.16,
      bias: isFocus ? 18 : 2 + i,
    });
  });

  // Moving probe collar framing the active token base cleanly
  A.cyl('probe-ring', st.probeX, st.probeY, 1.95, st.probeZ - 0.55, 0.55, {
    tone: 'hi',
    lit: true,
    bevel: 0.08,
    bias: 12,
  });

  const svg = A.svg();
  const boundsScreen = screenBoundsOf(P, [
    [-23, -16, 0],
    [23, 16, 0],
    [0, 0, 14],
    [-23, 16, 0],
    [23, -16, 0],
  ]);

  return {
    name: 'embedding-space-stage',
    svg,
    assembly: A,
    partCount: A.parts,
    lintIssues: A.lint(),
    boundsScreen,
    anchorsScreen: {
      focusToken: iso([EMBEDDING_POINTS[0].x, EMBEDDING_POINTS[0].y, EMBEDDING_POINTS[0].z + 2.0], P),
      probe: iso([st.probeX, st.probeY, st.probeZ + 1.8], P),
      neighbor: iso([EMBEDDING_POINTS[1].x, EMBEDDING_POINTS[1].y, EMBEDDING_POINTS[1].z + 1.5], P),
    },
  };
}

// ============================================================================
// 6. TRANSFORMER LAYER STACK — multi-deck refinement tower + residual bus bar
// ============================================================================

export const LAYER_STACK_BLUEPRINT: BlueprintSheet = {
  objectId: 'transformer-layer-stack',
  kind: 'mechanism',
  units: 'kit',
  bounds: {width: 34, depth: 28, height: 34},
  sources: [
    {id: 'spec-1', view: 'three-quarter', ref: 'docs/ai-mechanisms.md#transformer-layer-stack'},
  ],
  parts: [
    {id: 'plinth', mount: 'ground', dimensions: [34, 28, 2.2], purpose: 'Основание башни слоёв'},
    {id: 'deck-0', mount: 'pedestal', dimensions: [24.8, 18.8, 1.45], purpose: 'Нижний слой обработки'},
    {id: 'deck-4', mount: 'deck-0', dimensions: [24.8, 18.8, 1.45], purpose: 'Верхний слой обработки'},
    {id: 'pedestal', mount: 'plinth', dimensions: [12, 8, 2.1], purpose: 'Опора нижней платы'},
  ],
  contacts: [
    {
      id: 'deck-0-seat',
      fromPart: 'deck-0',
      toPart: 'pedestal',
      fromPoint: [0, 0, 5.2],
      toPoint: [0, 0, 5.2],
      mode: 'seat',
      tolerance: 0.05,
    },
  ],
  simplificationLimit: 'Пять показательных слоёв вместо десятков реальных блоков трансформера.',
};

export interface LayerStackState {
  frame: number;
  signalProgress: number; // 0..1 bottom → top
  activeLayer: number; // 0..4
  refinementPct: number;
}

export function layerStackState(frameInput: number): LayerStackState {
  const frame = Math.max(0, Math.min(AI_MECHANISM_FRAMES - 1, frameInput));
  const travel = clamp01((frame - 28) / 180);
  const p = travel * travel * (3 - 2 * travel);
  const activeLayer = Math.min(4, Math.floor(p * 4.99));
  return {
    frame,
    signalProgress: p,
    activeLayer,
    refinementPct: Math.round(20 + p * 80),
  };
}

export function buildTransformerLayerStack(frame: number, unitsPerRoom = 6.2): MechanismBuildResult {
  const st = layerStackState(frame);
  const P = roomProjection(unitsPerRoom, 45);
  const A = new Assembly('layer-stack', P, {role: 'mechanism'});

  // Solid base pedestal
  A.slab('plinth', {x: -17, y: -14, w: 34, d: 28, r: 2.0}, 0.9, 2.2, {
    tone: 'lo',
    bevel: 0.22,
    ground: true,
    shadow: 'hero',
    bias: -100,
  });
  addCornerFeetAndBolts(A, -17, -14, 34, 28, 3.1, 2.0);

  A.slab('pedestal', {x: -6, y: -4, w: 12, d: 8, r: 0.8}, 3.1, 2.1, {tone: 'mid', bias: -60});
  // 4 vertical stainless steel corner guide columns spanning all 5 decks
  const cols: [number, number][] = [
    [-11.2, -8.2],
    [11.2, -8.2],
    [-11.2, 8.2],
    [11.2, 8.2],
  ];
  cols.forEach(([cx, cy], i) => {
    const isBack = i < 2;
    A.cyl(`col-base-${i}`, cx, cy, 1.45, 3.1, 1.4, {tone: 'lo', bevel: 0.14, bias: isBack ? -65 : -5});
    A.cyl(`col-rod-${i}`, cx, cy, 0.72, 4.5, 25.4, {tone: 'hi', bevel: 0.08, bias: isBack ? -55 : 22});
    A.cyl(`col-cap-${i}`, cx, cy, 1.25, 29.9, 1.1, {tone: 'hi', bevel: 0.12, bias: isBack ? -50 : 25});
  });

  // 5 stacked transformer decks (L1..L5) with TRUE inter-deck shaft segments so decks properly occlude lower shafts!
  const layerZs = [5.2, 10.6, 16.0, 21.4, 26.8];
  const deckH = 1.45;
  const sigZ = lerp(6.6, 26.0, st.signalProgress);
  const sigH = 1.65;
  const sigBot = sigZ - sigH / 2;
  const sigTop = sigZ + sigH / 2;
  const sigR = lerp(1.55, 2.15, st.signalProgress);

  // Input socket at bottom below deck-0
  A.cyl('in-socket', 0, 0, 2.2, 3.1, 2.1, {tone: 'mid', bevel: 0.16, bias: -46});

  layerZs.forEach((lz, i) => {
    const isActive = i === st.activeLayer;
    const isDone = i < st.activeLayer;
    // Monotonic deck bias so upper decks cleanly paint in front of lower decks & lower shaft spans
    const deckBias = -40 + i * 10;
    A.slab(`deck-${i}`, {x: -12.4, y: -9.4, w: 24.8, d: 18.8, r: 1.2}, lz, deckH, {
      tone: isActive ? 'hi' : isDone ? 'mid' : 'lo',
      lit: isActive,
      bevel: 0.14,
      bias: deckBias,
    });
    // Left attention sub-module block & right MLP sub-module block seated on each deck
    A.slab(`attn-mod-${i}`, {x: -9.2, y: -3.2, w: 5.4, d: 6.4, r: 0.6}, lz + deckH, 1.35, {
      tone: isActive ? 'hi' : 'mid',
      lit: isActive,
      bevel: 0.1,
      bias: deckBias + 2,
    });
    A.slab(`mlp-mod-${i}`, {x: 3.6, y: -3.2, w: 5.6, d: 6.4, r: 0.6}, lz + deckH, 1.35, {
      tone: isActive || isDone ? 'hi' : 'mid',
      bevel: 0.1,
      bias: deckBias + 2,
    });
    // Internal bridge bar connecting sub-modules to central hub
    A.slab(`bridge-${i}`, {x: -3.8, y: -1.1, w: 7.4, d: 2.2, r: 0.3}, lz + deckH, 0.72, {
      tone: 'hi',
      bevel: 0.06,
      bias: deckBias + 1,
    });

    // Inter-deck vertical residual shaft span strictly between deck[i] top and deck[i+1] bottom
    if (i < layerZs.length - 1) {
      const spanBot = lz + deckH;
      const spanTop = layerZs[i + 1];
      const segBias = deckBias + 4;
      if (sigBot > spanBot && sigBot < spanTop) {
        A.cyl(`shaft-${i}-lo`, 0, 0, 1.0, spanBot, sigBot - spanBot, {tone: 'mid', bevel: 0.06, bias: segBias});
      } else if (sigTop <= spanBot || sigBot >= spanTop) {
        A.cyl(`shaft-${i}`, 0, 0, 1.0, spanBot, spanTop - spanBot, {tone: 'mid', bevel: 0.06, bias: segBias});
      }
      if (sigTop > spanBot && sigTop < spanTop) {
        A.cyl(`shaft-${i}-hi`, 0, 0, 1.0, sigTop, spanTop - sigTop, {tone: 'mid', bevel: 0.06, bias: segBias + 2});
      }
      // Signal packet renders cleanly inside its current inter-deck bay (always visible above lower deck, below upper deck!)
      if (sigZ >= spanBot - 0.1 && sigZ <= spanTop + 0.1) {
        A.cyl('signal-packet', 0, 0, sigR, Math.max(spanBot, sigBot), Math.min(sigH, spanTop - Math.max(spanBot, sigBot)), {
          tone: 'hi',
          lit: true,
          bevel: 0.14,
          bias: segBias + 3,
        });
      }
    }
  });

  // Output readout head cleanly mounted on top of deck-4 (never fought by signal-packet!)
  const topDeckZ = layerZs[layerZs.length - 1] + deckH;
  A.cyl('out-head', 0, 0, 2.35, topDeckZ, 1.9, {tone: 'hi', lit: st.activeLayer === 4, bevel: 0.18, bias: 16});
  A.cyl('out-cap', 0, 0, 1.15, topDeckZ + 1.9, 0.75, {tone: 'hi', lit: true, bevel: 0.1, bias: 18});

  const svg = A.svg();
  const boundsScreen = screenBoundsOf(P, [
    [-18, -15, 0],
    [18, 15, 0],
    [-18, -15, 33],
    [18, 15, 33],
    [0, 0, 34],
  ]);

  return {
    name: 'transformer-layer-stack',
    svg,
    assembly: A,
    partCount: A.parts,
    lintIssues: A.lint(),
    boundsScreen,
    anchorsScreen: {
      signal: iso([0, 0, sigZ + 0.9], P),
      topDeck: iso([6.4, 0, 29.6], P),
      residual: iso([0, 0, 16.5], P),
    },
  };
}

// ============================================================================
// 7. AUTOREGRESSIVE LOOP RIG — chosen token returns into the active context slot
// ============================================================================

export const LOOP_RIG_BLUEPRINT: BlueprintSheet = {
  objectId: 'autoregressive-loop-rig',
  kind: 'mechanism',
  units: 'kit',
  bounds: {width: 48, depth: 26, height: 26},
  sources: [
    {id: 'spec-1', view: 'three-quarter', ref: 'docs/ai-mechanisms.md#autoregressive-loop-rig'},
  ],
  parts: [
    {id: 'plinth', mount: 'ground', dimensions: [48, 26, 2.2], purpose: 'Общая станина цикла ответа'},
    {id: 'context-bed', mount: 'plinth', dimensions: [23, 10.6, 1.8], purpose: 'Приёмный желоб окна контекста'},
    {id: 'turret-base', mount: 'plinth', dimensions: [12.6, 13.4, 2.6], purpose: 'Узел выдачи выбранного токена'},
    {id: 'arch-post-r', mount: 'plinth', dimensions: [2.8, 2.8, 13.6], purpose: 'Обратная направляющая цикла'},
  ],
  contacts: [
    {
      id: 'context-bed-seat',
      fromPart: 'context-bed',
      toPart: 'plinth',
      fromPoint: [-11, 3, 3.1],
      toPoint: [-11, 3, 3.1],
      mode: 'seat',
      tolerance: 0.05,
    },
    {
      id: 'emitter-seat',
      fromPart: 'turret-base',
      toPart: 'plinth',
      fromPoint: [14, -2, 3.1],
      toPoint: [14, -2, 3.1],
      mode: 'seat',
      tolerance: 0.05,
    },
  ],
  simplificationLimit: 'Один полный возврат нового токена в следующий слот контекста.',
};

const SOCKET_X = -1.8;
const SOCKET_Y = 3.8;
const SOCKET_TOP = 4.9 + 0.55;

export interface LoopRigState {
  tokX: number;
  tokY: number;
  tokZ: number;
  frame: number;
  loopProgress: number; // 0..1 exit turret → arch apex → land in slot #5
  cycleCount: number;
  seated: boolean;
}

export function loopRigState(frameInput: number): LoopRigState {
  const frame = Math.max(0, Math.min(AI_MECHANISM_FRAMES - 1, frameInput));
  const travel = clamp01((frame - 36) / 160);
  const p = travel * travel * (3 - 2 * travel);
  // Travelling coral token moving smoothly along the closed return arc from emitter → slot #5
  const u = p;
  let tokX: number;
  let tokY: number;
  let tokZ: number;
  if (u < 0.25) {
    const k = u / 0.25;
    tokX = 14.8;
    tokY = lerp(0.5, -9.6, k);
    tokZ = lerp(12.2, 17.8, k);
  } else if (u < 0.75) {
    const k = (u - 0.25) / 0.5;
    tokX = lerp(14.8, SOCKET_X, k);
    tokY = -9.6;
    tokZ = 17.8 + Math.sin(k * Math.PI) * 5.0;
  } else {
    const k = (u - 0.75) / 0.25;
    tokX = SOCKET_X;
    tokY = lerp(-9.6, SOCKET_Y, k);
    tokZ = lerp(17.8, SOCKET_TOP, k);
  }
  const seated = Math.hypot(tokX - SOCKET_X, tokY - SOCKET_Y, tokZ - SOCKET_TOP) < 1e-8;
  return {
    frame, tokX, tokY, tokZ,
    loopProgress: p,
    cycleCount: seated ? 2 : 1,
    seated,
  };
}

export function buildAutoregressiveLoopRig(frame: number, unitsPerRoom = 6.2): MechanismBuildResult {
  const st = loopRigState(frame);
  const P = roomProjection(unitsPerRoom, 45);
  const A = new Assembly('loop-rig', P, {role: 'mechanism'});

  // Base plinth
  A.slab('plinth', {x: -24, y: -13, w: 48, d: 26, r: 2.0}, 0.9, 2.2, {
    tone: 'lo',
    bevel: 0.22,
    ground: true,
    shadow: 'hero',
    bias: -100,
  });
  addCornerFeetAndBolts(A, -24, -13, 48, 26, 3.1, 2.0);

  // Left: Context intake bed holding 4 prior tokens + 1 empty target socket (#5)
  A.slab('context-bed', {x: -21.5, y: -1.5, w: 23.0, d: 10.6, r: 1.0}, 3.1, 1.8, {
    tone: 'mid',
    bevel: 0.16,
    bias: -60,
  });
  // Side stop rails along intake bed
  A.slab('bed-rail-b', {x: -21.5, y: -2.0, w: 23.0, d: 1.1, r: 0.35}, 4.9, 1.5, {tone: 'lo', bevel: 0.08, bias: -55});
  A.slab('bed-rail-f', {x: -21.5, y: 8.4, w: 23.0, d: 1.1, r: 0.35}, 4.9, 1.5, {tone: 'lo', bevel: 0.08, bias: -15});

  // 4 prior token blocks already seated inside the intake track
  const slotXs = [-19.4, -15.0, -10.6, -6.2, SOCKET_X];
  for (let i = 0; i < 4; i++) {
    A.slab(`prior-tok-${i}`, {x: slotXs[i] - 1.55, y: 1.3, w: 3.1, d: 5.0, r: 0.5}, 4.9, 2.8, {
      tone: 'mid',
      bevel: 0.14,
      bias: -32 + i,
    });
    A.cyl(`prior-pip-${i}`, slotXs[i], 3.8, 0.55, 7.7, 0.5, {tone: 'hi', bevel: 0.06, bias: -30 + i});
  }
  // Empty slot #5 collar frame awaiting the returning coral token
  A.slab('target-socket', {x: slotXs[4] - 1.75, y: SOCKET_Y - 2.8, w: 3.5, d: 5.6, r: 0.45}, 4.9, 0.55, {
    tone: 'hi',
    bevel: 0.08,
    bias: -28,
  });

  // Right: Output generation turret (emits the newly picked token)
  A.slab('turret-base', {x: 8.5, y: -6.2, w: 12.6, d: 13.4, r: 1.2}, 3.1, 2.6, {
    tone: 'mid',
    bevel: 0.18,
    bias: -50,
  });
  A.slab('turret-body', {x: 10.2, y: -4.8, w: 9.2, d: 10.6, r: 1.0}, 5.7, 5.2, {
    tone: 'lo',
    bevel: 0.16,
    bias: -40,
  });
  A.cyl('turret-cap', 14.8, 0.5, 2.2, 10.9, 1.4, {tone: 'hi', bevel: 0.12, bias: -30});

  // Twin rear support towers holding the elevated return arch with machined saddle clamps
  A.slab('arch-post-r', {x: 13.4, y: -11.0, w: 2.8, d: 2.8, r: 0.5}, 3.1, 13.6, {tone: 'mid', bevel: 0.12, bias: -70});
  A.slab('arch-post-l', {x: -3.2, y: -11.0, w: 2.8, d: 2.8, r: 0.5}, 3.1, 13.6, {tone: 'mid', bevel: 0.12, bias: -70});
  A.cyl('post-cap-r', 14.8, -9.6, 1.45, 16.7, 1.2, {tone: 'hi', bevel: 0.1, bias: -58});
  A.cyl('post-cap-l', -1.8, -9.6, 1.45, 16.7, 1.2, {tone: 'hi', bevel: 0.1, bias: -58});
  A.cyl('arch-clamp-r', 14.8, -9.6, 1.12, 17.9, 1.0, {tone: 'mid', bevel: 0.08, bias: -55});
  A.cyl('arch-clamp-l', -1.8, -9.6, 1.12, 17.9, 1.0, {tone: 'mid', bevel: 0.08, bias: -55});

  // Elevated feedback return conduit arch bolted onto both saddle clamps
  A.pipe(
    'return-arch',
    [
      [14.8, 0.5, 12.2],
      [14.8, -9.6, 17.8],
      [6.5, -9.6, 22.8],
      [-1.8, -9.6, 17.8],
      [-1.8, 3.8, 8.2],
    ],
    0.92,
    {
      bend: 3.4,
      tone: 'mid',
      ends: [false, false],
      free: 'Autoregressive feedback rail feeding generated token back into next context slot.',
    },
  );

  // Forward inference feed bar connecting intake bed → emitter turret along plinth
  A.slab('forward-feed', {x: 1.5, y: 1.6, w: 7.2, d: 4.4, r: 0.5}, 3.1, 1.3, {
    tone: 'hi',
    bevel: 0.1,
    bias: -45,
  });

  const {tokX, tokY, tokZ} = st;
  A.slab('loop-token', {x: tokX - 1.6, y: tokY - 2.3, w: 3.2, d: 4.6, r: 0.52}, tokZ, 2.8, {
    tone: 'hi',
    lit: true,
    bevel: 0.16,
    bias: 26,
  });
  A.cyl('loop-token-pip', tokX, tokY, 0.58, tokZ + 2.8, 0.55, {
    tone: 'hi',
    lit: true,
    bevel: 0.08,
    bias: 28,
  });

  const svg = A.svg();
  const boundsScreen = screenBoundsOf(P, [
    [-25, -14, 0],
    [25, 14, 0],
    [0, -10, 26],
    [-25, 14, 0],
    [25, -14, 0],
  ]);

  return {
    name: 'autoregressive-loop-rig',
    svg,
    assembly: A,
    partCount: A.parts,
    lintIssues: A.lint(),
    boundsScreen,
    anchorsScreen: {
      loopToken: iso([tokX, tokY, tokZ + 3.4], P),
      targetSlot: iso([slotXs[4], 3.8, 6.2], P),
      turret: iso([14.8, 0.5, 12.6], P),
    },
  };
}

export const ALL_AI_BLUEPRINTS: readonly BlueprintSheet[] = [
  TOKENIZER_BLUEPRINT,
  CONTEXT_WINDOW_BLUEPRINT,
  ATTENTION_BLUEPRINT,
  PROBABILITY_GATE_BLUEPRINT,
  EMBEDDING_SPACE_BLUEPRINT,
  LAYER_STACK_BLUEPRINT,
  LOOP_RIG_BLUEPRINT,
];

// Read back the prisms that produced the SVG, including the actual mount faces.
// The moving blade has a world-space witness only at the first full stroke.
export function assertAiBlueprintPose(bp: BlueprintSheet, assembly: Assembly, frame: number) {
  const part = (id: string) => {
    const name = assembly.name + '.' + id;
    const solid = assembly.R.solids.find((p: {name: string}) => p.name === name);
    if (!solid || solid.kind !== 'prism') throw Error(bp.objectId + ': missing slab ' + name);
    return solid;
  };
  for (const spec of bp.parts) {
    const body = part(spec.id);
    const span = (axis: number) => {
      const values = body.poly.map((p: number[]) => p[axis]);
      return Math.max(...values) - Math.min(...values);
    };
    const dimensions = [span(0), span(1), body.s1 - body.s0];
    if (dimensions.some((n, i) => !Number.isFinite(n) || Math.abs(n - spec.dimensions[i]) > 1e-6))
      throw Error(bp.objectId + ': slab dimensions differ for ' + spec.id);
  }
  for (const c of bp.contacts) {
    if (c.id === 'cutter-blade-seat' && frame !== 96) continue;
    const gap = Math.max(Math.abs(geometry.sdf(part(c.fromPart), c.fromPoint)),
      Math.abs(geometry.sdf(part(c.toPart), c.toPoint)));
    if (!Number.isFinite(gap) || gap > (c.tolerance ?? 0.05))
      throw Error(bp.objectId + ': contact ' + c.id + ' misses its surface by ' + gap);
  }
}

/** Runs contact & invariant validation across all 7 reusable AI/LLM mechanisms. */
export function assertAllAiMechanisms() {
  for (const bp of ALL_AI_BLUEPRINTS) {
    assertBlueprintContacts(bp);
  }
  const builders = [
    buildTokenizerConveyor,
    buildContextWindowFrame,
    buildAttentionPrismMatrix,
    buildProbabilitySelectorGate,
    buildEmbeddingSpaceStage,
    buildTransformerLayerStack,
    buildAutoregressiveLoopRig,
  ];
  const results = [];
  for (const [index, fn] of builders.entries()) {
    for (const f of [0, 90, 96, 180, 190, 196, 270, 299]) {
      const res = fn(f);
      assertAiBlueprintPose(ALL_AI_BLUEPRINTS[index], res.assembly, f);
      if (res.partCount < PART_NORM.mechanism) {
        throw new Error(`${res.name} has too few parts (${res.partCount} < 30)`);
      }
      if (res.lintIssues.length) throw Error(res.name + ' frame ' + f + ': ' + res.lintIssues.join('; '));
      if (!res.boundsScreen.every(Number.isFinite)) {
        throw new Error(`${res.name} produced non-finite bounds at frame ${f}`);
      }
      if (f === 180) results.push({name: res.name, partCount: res.partCount, lintIssues: res.lintIssues});
    }
  }
  const att = attentionState(140);
  const wSum = att.weights.reduce((a, b) => a + b, 0);
  if (Math.abs(wSum - 1) > 1e-6) throw new Error(`Attention weights do not sum to 1: ${wSum}`);
  const prob = probabilityGateState(200);
  const pSum = prob.probabilities.reduce((a, b) => a + b, 0);
  if (Math.abs(pSum - 1) > 1e-6) throw new Error(`Probability gate does not sum to 1: ${pSum}`);
  return results;
}
