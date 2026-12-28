/**
 * Scene 5 («Внимание») for «Как работает Claude» — 100% ORIGINAL Assembly mechanism (Option B).
 * Does NOT import from src/lib/ai-mechanisms.ts.
 *
 * Metaphor: «Оптический мост внимания» (Optical Attention Bridge) tailored specifically to
 * the running prompt «Почему кот закрывает глаза?».
 *
 * Coordinate convention:
 *   st(s, t) rotates intuitive screen-horizontal (s = right) and depth (t = toward camera)
 *   into the fixed 45° Anatomy room projection so every token tower has generous horizontal
 *   clearance and zero mutual occlusion.
 *
 * Pure TypeScript (zero React/DOM): safe for Remotion and node:test / tsx --test.
 */

import {COLORS} from '../../theme/tokens';
import {Assembly, G, K, type Point3} from '../../lib/assembly';
import {evaluateChoreography} from '../../lib/anatomy-choreography';
import {roomProjection} from '../../lib/room-projection';
import {assertBlueprintContacts, type BlueprintSheet} from '../../lib/blueprint-sheet';

export const SCENE05_DURATION_FRAMES = 300; // 5.0 s preview @ 60 fps

export interface AttentionTokenSpec {
  id: string;
  label: string;
  shortLabel: string;
  rawLogit: number;
  s: number; // screen-right coordinate
  t: number; // toward-camera depth coordinate
}

export const ATTENTION_TOKENS: readonly AttentionTokenSpec[] = [
  {id: 'why', label: 'ПОЧЕМУ', shortLabel: 'ПОЧЕМУ', rawLogit: 0.90, s: 12, t: -26},
  {id: 'cat', label: 'КОТ', shortLabel: 'КОТ', rawLogit: 2.56, s: 38, t: -12},
  {id: 'closes', label: 'ЗАКРЫВАЕТ', shortLabel: 'ЗАКРЫВ.', rawLogit: 2.35, s: 64, t: 2},
  {id: 'eyes', label: 'ГЛАЗА', shortLabel: 'ГЛАЗА', rawLogit: 1.31, s: 90, t: 16},
  {id: 'qmark', label: '?', shortLabel: '?', rawLogit: 0.21, s: 116, t: 30},
] as const;

export function computeSoftmax(logits: readonly number[]): number[] {
  const maxL = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - maxL));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

// Target weights strictly derived from softmax (sum === 1.000)
export const TARGET_WEIGHTS: readonly number[] = (() => {
  // Calibrated logits yield crisp illustrative values ≈ [0.08, 0.42, 0.34, 0.12, 0.04]
  return computeSoftmax(ATTENTION_TOKENS.map((tok) => tok.rawLogit));
})();

/** Map intuitive (screen-right s, toward-camera t) to Anatomy kit (x, y). */
export function st(s: number, t: number): [number, number] {
  const inv = 1 / Math.SQRT2;
  return [(s + t) * inv, (-s + t) * inv];
}

export function st3(s: number, t: number, z: number): Point3 {
  const [x, y] = st(s, t);
  return [x, y, z];
}

// Single shared geometric constants (zero duplicate magic numbers!)
const PLINTH_Z = 0;
const PLINTH_H = 12;
const DECK_Z = PLINTH_Z + PLINTH_H; // 12
const DECK_H = 4;
const DECK_TOP = DECK_Z + DECK_H; // 16

const QUERY_S = -82;
const QUERY_T = 0;
const QUERY_PED_H = 22;
const QUERY_TOP_Z = DECK_TOP + QUERY_PED_H; // 38
const QUERY_CENTER_Z = QUERY_TOP_Z + 8; // 46

const PRISM_S = -36;
const PRISM_T = 0;
const PRISM_SADDLE_H = 10;
const PRISM_AXIS_Z = 46; // shared optical centerline with Query cartridge

const RACK_H = 6;
const RACK_TOP_Z = DECK_TOP + RACK_H; // 22
const TOWER_BASE_Z = RACK_TOP_Z;
const TOWER_FRAME_H = 64; // columns reach z = 86
const PISTON_MIN_H = 8;
const PISTON_MAX_EXTRA = 46; // max piston top reaches z = 76 cleanly inside frame

const UNIFORM_WEIGHT = 1 / ATTENTION_TOKENS.length; // 0.20 neutral start

export const SCENE05_BLUEPRINT: BlueprintSheet = {
  objectId: 'attention-bridge',
  kind: 'mechanism',
  units: 'kit',
  bounds: {width: 220, depth: 130, height: 106},
  sources: [
    {
      id: 'S3-vaswani-2017-attention',
      view: 'conceptual-diagram',
      ref: 'https://arxiv.org/abs/1706.03762',
      note: 'Scaled dot-product self-attention: softmax(QK^T / sqrt(d_k)) V — normalized weights sum to 1.00',
    },
  ],
  parts: [
    {id: 'base-plinth', mount: 'ground', dimensions: [204, 108, PLINTH_H], purpose: 'Chamfered graphite stage plinth'},
    {id: 'top-deck', mount: 'base-plinth', dimensions: [194, 98, DECK_H], purpose: 'Satin precision deck plate'},
    {id: 'query-pedestal', mount: 'top-deck', dimensions: [28, 24, QUERY_PED_H], purpose: 'Query token Q pedestal'},
    {id: 'query-cartridge', mount: 'query-pedestal', dimensions: [20, 18, 16], purpose: 'Coral emitter for ГЛАЗА'},
    {id: 'prism-saddle', mount: 'top-deck', dimensions: [26, 28, PRISM_SADDLE_H], purpose: 'Prism yoke bearing saddle'},
    {id: 'prism-core', mount: 'prism-saddle', dimensions: [18, 18, 22], purpose: 'Rotary optical splitter prism'},
    {id: 'rack-plinth', mount: 'top-deck', dimensions: [116, 26, RACK_H], purpose: 'Stepped manifold under 5 towers'},
    ...ATTENTION_TOKENS.map((tok, i) => ({
      id: `key-tower-${i}`,
      mount: 'rack-plinth',
      dimensions: [16, 16, TOWER_FRAME_H] as const,
      purpose: `Token tower ${tok.label}`,
    })),
  ],
  contacts: [
    {id: 'deck-on-plinth', fromPart: 'top-deck', toPart: 'base-plinth', fromPoint: [0, 0, DECK_Z], toPoint: [0, 0, DECK_Z], tolerance: 0.1, mode: 'seat'},
    {id: 'query-on-deck', fromPart: 'query-pedestal', toPart: 'top-deck', fromPoint: st3(QUERY_S, QUERY_T, DECK_TOP), toPoint: st3(QUERY_S, QUERY_T, DECK_TOP), tolerance: 0.1, mode: 'seat'},
    {id: 'cartridge-on-query', fromPart: 'query-cartridge', toPart: 'query-pedestal', fromPoint: st3(QUERY_S, QUERY_T, QUERY_TOP_Z), toPoint: st3(QUERY_S, QUERY_T, QUERY_TOP_Z), tolerance: 0.1, mode: 'seat'},
    {id: 'prism-saddle-on-deck', fromPart: 'prism-saddle', toPart: 'top-deck', fromPoint: st3(PRISM_S, PRISM_T, DECK_TOP), toPoint: st3(PRISM_S, PRISM_T, DECK_TOP), tolerance: 0.1, mode: 'seat'},
    {id: 'prism-on-saddle', fromPart: 'prism-core', toPart: 'prism-saddle', fromPoint: st3(PRISM_S, PRISM_T, PRISM_AXIS_Z), toPoint: st3(PRISM_S, PRISM_T, PRISM_AXIS_Z), tolerance: 0.1, mode: 'hinge'},
    ...ATTENTION_TOKENS.map((tok, i) => ({
      id: `tower-${i}-on-rack`,
      fromPart: `key-tower-${i}`,
      toPart: 'rack-plinth',
      fromPoint: st3(tok.s, tok.t, TOWER_BASE_Z),
      toPoint: st3(tok.s, tok.t, TOWER_BASE_Z),
      tolerance: 0.1,
      mode: 'seat' as const,
    })),
  ],
  simplificationLimit: 'Single representative attention head; illustrative softmax weights summing to 1.00 for «Почему кот закрывает глаза?».',
};

export interface AttentionBridgeState {
  phase: 'anticipation' | 'action' | 'hold';
  sweepProgress: number; // 0 = neutral uniform, 1 = locked softmax weights
  prismAngleRad: number; // yaw around vertical axis (screen-plane pointing toward weighted centroid)
  weights: number[]; // always sums to 1.000
  sumWeights: number;
  dominantIndex: number;
  pulsePhase: number; // 0..1 continuous optical pulse along active channels
}

export function attentionBridgeState(frame: number): AttentionBridgeState {
  const clamped = Math.max(0, Math.min(SCENE05_DURATION_FRAMES, frame));
  const choreo = evaluateChoreography(clamped, 18, 175, {
    anticipationFrames: 24,
    anticipationShare: 0.08,
    mainFrames: 118,
    overlapStepFrames: 10,
    overlapDurFrames: 36,
  });

  // Blend uniform weights → target softmax weights smoothly per tower with staggered overlap
  const rawWeights = TARGET_WEIGHTS.map((target, idx) => {
    const t = choreo.phase === 'anticipation' ? Math.max(-0.18, choreo.anticipation) : choreo.overlap(idx);
    // Keep weights strictly positive during anticipation recoil
    const v = UNIFORM_WEIGHT + (target - UNIFORM_WEIGHT) * t;
    return Math.max(0.02, v);
  });
  const sumRaw = rawWeights.reduce((a, b) => a + b, 0);
  const weights = rawWeights.map((w) => w / sumRaw);

  // Weighted centroid direction from prism to key towers
  let cs = 0;
  let ct = 0;
  for (let i = 0; i < ATTENTION_TOKENS.length; i++) {
    cs += ATTENTION_TOKENS[i].s * weights[i];
    ct += ATTENTION_TOKENS[i].t * weights[i];
  }
  const baseAngle = Math.atan2(ct - PRISM_T, cs - PRISM_S);
  const recoilAngle = choreo.phase === 'anticipation' ? choreo.anticipation * 0.65 : 0;
  const prismAngleRad = baseAngle + recoilAngle;

  let dominantIndex = 0;
  for (let i = 1; i < weights.length; i++) {
    if (weights[i] > weights[dominantIndex]) dominantIndex = i;
  }

  return {
    phase: choreo.phase === 'hold' ? 'hold' : choreo.phase === 'action' ? 'action' : 'anticipation',
    sweepProgress: Math.max(0, Math.min(1, choreo.main)),
    prismAngleRad,
    weights,
    sumWeights: weights.reduce((a, b) => a + b, 0),
    dominantIndex,
    pulsePhase: (clamped % 90) / 90,
  };
}

function rectInST(s0: number, s1: number, t0: number, t1: number, chamfer = 0): [number, number][] {
  if (chamfer <= 0) {
    return [st(s0, t0), st(s1, t0), st(s1, t1), st(s0, t1)];
  }
  const c = chamfer;
  return [
    st(s0 + c, t0),
    st(s1 - c, t0),
    st(s1, t0 + c),
    st(s1, t1 - c),
    st(s1 - c, t1),
    st(s0 + c, t1),
    st(s0, t1 - c),
    st(s0, t0 + c),
  ];
}

function screenBoundsOf(P: ReturnType<typeof roomProjection>): [number, number, number, number] {
  const corners: Point3[] = [
    st3(-106, -42, 0),
    st3(132, -42, 0),
    st3(132, 48, 0),
    st3(-106, 48, 0),
    st3(-106, -42, 92),
    st3(132, 48, 92),
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of corners) {
    const [sx, sy] = K.iso(pt, P);
    if (sx < minX) minX = sx;
    if (sy < minY) minY = sy;
    if (sx > maxX) maxX = sx;
    if (sy > maxY) maxY = sy;
  }
  return [minX, minY, maxX, maxY];
}

export interface AttentionBridgeBuild {
  assembly: Assembly;
  svg: string;
  partCount: number;
  lintIssues: string[];
  bounds: [number, number, number, number];
  state: AttentionBridgeState;
  anchorsScreen: {
    queryBadge: [number, number];
    prismCenter: [number, number];
    prismRingOut: [number, number];
    beamStarts: [number, number][];
    beamEnds: [number, number][];
    towersTop: [number, number][];
    towersBase: [number, number][];
    pistonTops: [number, number][];
    dialAnchor: [number, number];
    rackBadge: [number, number];
    plinthBottomY: number;
  };
}

export function buildAttentionBridge(frame: number): AttentionBridgeBuild {
  // Use fixed Anatomy projection scaled to fit portrait viewport cleanly
  const P = roomProjection(10, 45);
  const A = new Assembly('attentionBridge', P, {role: 'mechanism'});
  const state = attentionBridgeState(frame);

  // ── 1) Stepped chamfered base plinth & satin deck (floor bias so wide plates stay strictly underneath) ──
  const plinthRing = rectInST(-102, 130, -40, 46, 9);
  A.extruded('base-plinth', plinthRing, PLINTH_Z, PLINTH_H, {
    tone: 'lo',
    ground: true,
    shadow: 'hero',
    bias: -120,
    meta: {purpose: 'main machined plinth'},
  });

  const deckRing = rectInST(-96, 124, -34, 40, 6);
  A.extruded('top-deck', deckRing, DECK_Z, DECK_H, {
    tone: 'mid',
    bias: -100,
    meta: {owner: 'base-plinth'},
  });

  // 4 corner anchor bolts around the plinth perimeter
  for (const [bi, [bs, bt]] of [
    [-90, -28],
    [118, -28],
    [118, 34],
    [-90, 34],
  ].entries()) {
    const [bx, by] = st(bs, bt);
    A.cyl(`deck-bolt-${bi}`, bx, by, 2.3, DECK_TOP, 2.4, {
      tone: 'lo',
      bias: -80,
      meta: {owner: 'top-deck'},
    });
  }

  // Calibration groove inlaid directly between Query pedestal and Prism saddle
  const guideStrip = rectInST(QUERY_S + 10, PRISM_S - 10, -10, 10, 1.5);
  A.extruded('deck-strip-left', guideStrip, DECK_TOP, 0.9, {
    tone: 'hi',
    bias: -90,
    meta: {owner: 'top-deck'},
  });

  // ── 2) Left Query Station (Q = ГЛАЗА) ──
  const qPedRing = rectInST(QUERY_S - 14, QUERY_S + 14, QUERY_T - 12, QUERY_T + 12, 3);
  A.extruded('query-pedestal', qPedRing, DECK_TOP, QUERY_PED_H, {
    tone: 'mid',
    bias: -15,
    meta: {owner: 'top-deck'},
  });
  const [qx, qy] = st(QUERY_S, QUERY_T);
  A.cyl('query-flange', qx, qy, 12, DECK_TOP, 3.2, {
    tone: 'lo',
    bias: -20,
    meta: {owner: 'top-deck'},
  });

  // Twin steel calibration rails seated cleanly inside BOTH pedestal (16..38) and saddle (16..26) faces
  const dirS = st(1, 0); // unit vector along screen-right (s)
  for (const [ri, rt] of [-6.5, 6.5].entries()) {
    const pA = st3(QUERY_S + 14, QUERY_T + rt, DECK_TOP + 5.2);
    const pB = st3(PRISM_S - 14, PRISM_T + rt, DECK_TOP + 5.2);
    A.pipe(`query-rail-${ri}`, [pA, pB], 1.6, {
      tone: 'hi',
    });
  }

  // Query coral emitter cartridge (Q = ГЛАЗА)
  const qCartRing = rectInST(QUERY_S - 10, QUERY_S + 10, QUERY_T - 9, QUERY_T + 9, 2.5);
  A.extruded('query-cartridge', qCartRing, QUERY_TOP_Z, 16, {
    tone: 'hi',
    lit: true,
    bias: 5,
    meta: {owner: 'query-pedestal'},
  });
  // Cap bezel on top of Query cartridge
  const qCapRing = rectInST(QUERY_S - 7.5, QUERY_S + 7.5, QUERY_T - 6.5, QUERY_T + 6.5, 1.8);
  A.extruded('query-cap', qCapRing, QUERY_TOP_Z + 16, 2.4, {
    tone: 'lo',
    bias: 8,
    meta: {owner: 'query-cartridge'},
  });
  // Forward brass collimator lens barrel pointing toward the prism along +s
  const qLensFrame = G.frameAlong(st3(QUERY_S + 10, QUERY_T, QUERY_CENTER_Z), [dirS[0], dirS[1], 0]);
  A.disc('query-lens-collar', 0, 2.8, 5.8, qLensFrame, {
    tone: 'lo',
    bias: 12,
    meta: {owner: 'query-cartridge'},
  });
  A.disc('query-lens-glass', 2.8, 5.2, 4.1, qLensFrame, {
    tone: 'hi',
    lit: true,
    bias: 14,
    meta: {owner: 'query-lens-collar'},
  });

  // ── 3) Center Rotary Glass Prism Bridge (Pivot = PRISM_S, PRISM_T, PRISM_AXIS_Z) ──
  const pSadRing = rectInST(PRISM_S - 14, PRISM_S + 14, PRISM_T - 15, PRISM_T + 15, 3);
  A.extruded('prism-saddle', pSadRing, DECK_TOP, PRISM_SADDLE_H, {
    tone: 'lo',
    bias: -12,
    meta: {owner: 'top-deck'},
  });

  // Graduated vertical arc dial positioned cleanly BEHIND the back yoke & beam plane
  const dialFrontT = PRISM_T - 22.5;
  const dialBaseZ = DECK_TOP + PRISM_SADDLE_H;
  const dialRing = rectInST(PRISM_S - 15, PRISM_S + 15, PRISM_T - 26, dialFrontT, 1.5);
  const dialTicksSvg: string[] = [];
  const dialCenterZ = dialBaseZ + 12;
  // Semi-circular protractor arc + 7 radial graduation ticks in exact 3D projection
  const arcPts: string[] = [];
  for (let k = 0; k <= 24; k++) {
    const a = Math.PI * 0.14 + (k / 24) * Math.PI * 0.72;
    const [ax, ay] = K.iso(st3(PRISM_S + Math.cos(a) * 11.2, dialFrontT + 0.15, dialCenterZ + Math.sin(a) * 18.5), P);
    arcPts.push(`${k === 0 ? 'M' : 'L'}${ax.toFixed(1)},${ay.toFixed(1)}`);
  }
  dialTicksSvg.push(`<path d="${arcPts.join(' ')}" fill="none" stroke="${COLORS.ink}" stroke-width="0.9" stroke-opacity="0.55"/>`);
  for (let k = 0; k <= 6; k++) {
    const a = Math.PI * 0.14 + (k / 6) * Math.PI * 0.72;
    const r0 = k % 3 === 0 ? 7.6 : 9.1;
    const [x0, y0] = K.iso(st3(PRISM_S + Math.cos(a) * r0, dialFrontT + 0.15, dialCenterZ + Math.sin(a) * (r0 * 1.65)), P);
    const [x1, y1] = K.iso(st3(PRISM_S + Math.cos(a) * 11.8, dialFrontT + 0.15, dialCenterZ + Math.sin(a) * 19.5), P);
    dialTicksSvg.push(`<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${k === 3 ? COLORS.accent : COLORS.ink}" stroke-width="${k % 3 === 0 ? '1.3' : '0.8'}" stroke-opacity="${k === 3 ? '0.9' : '0.6'}"/>`);
  }
  // Live dial indicator needle reflecting dominant sweepProgress
  const needleAng = Math.PI * (0.76 - state.sweepProgress * 0.42);
  const [nx0, ny0] = K.iso(st3(PRISM_S, dialFrontT + 0.2, dialCenterZ), P);
  const [nx1, ny1] = K.iso(st3(PRISM_S + Math.cos(needleAng) * 10.6, dialFrontT + 0.2, dialCenterZ + Math.sin(needleAng) * 17.5), P);
  dialTicksSvg.push(`<line x1="${nx0.toFixed(1)}" y1="${ny0.toFixed(1)}" x2="${nx1.toFixed(1)}" y2="${ny1.toFixed(1)}" stroke="${COLORS.accent}" stroke-width="1.4" stroke-linecap="round"/>`);
  dialTicksSvg.push(`<circle cx="${nx0.toFixed(1)}" cy="${ny0.toFixed(1)}" r="1.4" fill="${COLORS.ink}"/>`);

  A.extruded('arc-dial', dialRing, dialBaseZ, 42, {
    tone: 'mid',
    bias: -34,
    over: dialTicksSvg.join(''),
    meta: {owner: 'top-deck'},
  });

  // Twin vertical trunnion arms flanking the prism cleanly along t = ±13
  for (const [yi, yt] of [-13, 13].entries()) {
    const [tx, ty] = st(PRISM_S, PRISM_T + yt);
    const armRing = rectInST(PRISM_S - 5, PRISM_S + 5, PRISM_T + yt - 2.6, PRISM_T + yt + 2.6, 1.0);
    A.extruded(`yoke-arm-${yi}`, armRing, DECK_TOP + PRISM_SADDLE_H, 27, {
      tone: 'mid',
      bias: yi === 0 ? -10 : 28,
      meta: {owner: 'prism-saddle'},
    });
    // Bearing cap on each trunnion top
    A.cyl(`yoke-hub-${yi}`, tx, ty, 3.8, DECK_TOP + PRISM_SADDLE_H + 27, 4.0, {
      tone: 'lo',
      bias: yi === 0 ? -8 : 30,
      meta: {owner: `yoke-arm-${yi}`},
    });
  }

  // Incoming optical feed pipe seated flush between Query lens disc and Prism input ferrule
  const pInFrame = G.frameAlong(st3(PRISM_S - 12.2, PRISM_T, PRISM_AXIS_Z), [dirS[0], dirS[1], 0]);
  A.disc('prism-in-ferrule', 0, 2.8, 3.8, pInFrame, {
    tone: 'lo',
    bias: 12,
    meta: {owner: 'prism-saddle'},
  });
  A.pipe(
    'query-beam',
    [st3(QUERY_S + 15.2, QUERY_T, QUERY_CENTER_Z), st3(PRISM_S - 12.2, PRISM_T, PRISM_AXIS_Z)],
    2.0,
    {
      tone: 'hi',
      lit: true,
      bias: 16,
    },
  );

  // Rotating stepped hexagonal acrylic prism mounted on vertical pedestal pin
  const [px, py] = st(PRISM_S, PRISM_T);
  A.cyl('prism-pivot-base', px, py, 6.2, DECK_TOP + PRISM_SADDLE_H, 9.0, {
    tone: 'lo',
    bias: 0,
    meta: {owner: 'prism-saddle'},
  });
  A.cyl('prism-pivot-collar', px, py, 8.6, DECK_TOP + PRISM_SADDLE_H + 9.0, 2.5, {
    tone: 'hi',
    bias: 2,
    meta: {owner: 'prism-pivot-base'},
  });

  // Rotated prism body (hexagonal optical splitter faceted toward current weighted direction)
  const prismBottom = DECK_TOP + PRISM_SADDLE_H + 11.5; // 37.5
  const prismHeight = 17; // top = 54.5
  const prismR = 9.5;
  const prismPoly: [number, number][] = [];
  for (let k = 0; k < 6; k++) {
    const ang = state.prismAngleRad + (k * Math.PI) / 3;
    const ps = PRISM_S + Math.cos(ang) * prismR;
    const pt = PRISM_T + Math.sin(ang) * prismR;
    prismPoly.push(st(ps, pt));
  }
  A.extruded('prism-core', prismPoly, prismBottom, prismHeight, {
    tone: 'hi',
    bias: 14,
    meta: {owner: 'prism-pivot-collar'},
  });

  // Coral cap & pointer fin rotating directly atop the prism
  const pointerPoly: [number, number][] = [
    st(PRISM_S + Math.cos(state.prismAngleRad) * 11.5, PRISM_T + Math.sin(state.prismAngleRad) * 11.5),
    st(PRISM_S + Math.cos(state.prismAngleRad + 2.45) * 6.0, PRISM_T + Math.sin(state.prismAngleRad + 2.45) * 6.0),
    st(PRISM_S + Math.cos(state.prismAngleRad - 2.45) * 6.0, PRISM_T + Math.sin(state.prismAngleRad - 2.45) * 6.0),
  ];
  A.extruded('prism-pointer', pointerPoly, prismBottom + prismHeight, 3.2, {
    tone: 'hi',
    lit: true,
    bias: 20,
    meta: {owner: 'prism-core'},
  });

  // ── 4) Stepped Arc Rack Manifold under the 5 Key Token Towers ──
  const rackRing = [
    st(0, -39),
    st(126, 21),
    st(126, 43),
    st(0, -17),
  ];
  A.extruded('rack-plinth', rackRing, DECK_TOP, RACK_H, {
    tone: 'lo',
    bias: -60,
    meta: {owner: 'top-deck'},
  });

  // ── 5) Five Key Token Towers with Weighted Glass Pistons (strictly ordered back → front!) ──
  const towersTopScreen: [number, number][] = [];
  const towersBaseScreen: [number, number][] = [];
  const pistonTopsScreen: [number, number][] = [];
  const beamStartsScreen: [number, number][] = [];
  const beamEndsScreen: [number, number][] = [];

  for (let i = 0; i < ATTENTION_TOKENS.length; i++) {
    const tok = ATTENTION_TOKENS[i];
    const w = state.weights[i];
    const isStrong = w >= 0.25;
    const isDominant = i === state.dominantIndex && state.sweepProgress > 0.35;
    const [tx, ty] = st(tok.s, tok.t);
    // Strict depth bias stepping gently forward along tower index (back-left -> front-right)
    const tBias = -12 + i * 10;

    // Socket flange seated cleanly on rack plinth
    A.cyl(`tower-socket-${i}`, tx, ty, 8.6, TOWER_BASE_Z, 3.6, {
      tone: 'lo',
      bias: tBias - 2,
      meta: {owner: 'rack-plinth'},
    });

    // Twin vertical guide rods flanking each piston (slotted brass rail look)
    for (const [ri, ds] of [-6.4, 6.4].entries()) {
      const [rx, ry] = st(tok.s + ds, tok.t);
      A.cyl(`tower-rod-${i}-${ri}`, rx, ry, 1.35, TOWER_BASE_Z + 3.6, TOWER_FRAME_H - 6.6, {
        tone: 'mid',
        bias: tBias + (ri === 0 ? -1 : 1),
        meta: {owner: `tower-socket-${i}`},
      });
    }

    // Weighted glass indicator piston — height literally equals normalized softmax weight!
    const pistonH = PISTON_MIN_H + Math.min(1, w / 0.48) * PISTON_MAX_EXTRA;
    const pistonBottom = TOWER_BASE_Z + 3.6;
    A.cyl(`tower-piston-${i}`, tx, ty, 5.2, pistonBottom, pistonH, {
      tone: isStrong ? 'hi' : 'mid',
      lit: isDominant || isStrong,
      bias: tBias,
      meta: {owner: `tower-socket-${i}`},
    });

    // Piston crown collar ring riding on top of piston
    A.cyl(`tower-crown-${i}`, tx, ty, 6.0, pistonBottom + pistonH, 3.0, {
      tone: isStrong ? 'lo' : 'mid',
      bias: tBias + 1,
      meta: {owner: `tower-piston-${i}`},
    });

    // Upper collector collar ring mounted on top of the two guide rods
    const capZ = TOWER_BASE_Z + TOWER_FRAME_H - 3.0;
    const capRing = rectInST(tok.s - 8.2, tok.s + 8.2, tok.t - 5.2, tok.t + 5.2, 2.0);
    A.extruded(`tower-cap-${i}`, capRing, capZ, 3.2, {
      tone: isDominant ? 'lo' : 'mid',
      bias: tBias + 2,
      meta: {owner: `tower-rod-${i}-0`},
    });

    // Optical attention beam pipe: machined emitter nozzle → straight channel → machined tower ferrule
    const angToTower = Math.atan2(tok.t - PRISM_T, tok.s - PRISM_S);
    const beamStart = st3(
      PRISM_S + Math.cos(angToTower) * 11.4,
      PRISM_T + Math.sin(angToTower) * 11.4,
      PRISM_AXIS_Z,
    );
    const beamEnd = st3(tok.s - 8.2, tok.t, pistonBottom + pistonH + 1.5);
    const beamRadius = 0.65 + Math.min(1, w / 0.45) * 1.95;

    const dxB = beamEnd[0] - beamStart[0];
    const dyB = beamEnd[1] - beamStart[1];
    const dzB = beamEnd[2] - beamStart[2];
    const lenB = Math.hypot(dxB, dyB, dzB) || 1;
    const dirB: Point3 = [dxB / lenB, dyB / lenB, dzB / lenB];
    const negDirB: Point3 = [-dirB[0], -dirB[1], -dirB[2]];

    // Flat perpendicular nozzle ferrule seated right at beamStart (zero lint gap!)
    const startNozzleFrame = G.frameAlong(beamStart, negDirB);
    A.disc(`attn-nozzle-${i}`, 0, 2.2, beamRadius + 1.25, startNozzleFrame, {
      tone: isStrong ? 'lo' : 'mid',
      bias: tBias + 2,
      meta: {owner: 'prism-core'},
    });

    // Flat perpendicular receiver ferrule seated right at beamEnd (zero lint gap!)
    const endFerruleFrame = G.frameAlong(beamEnd, dirB);
    A.disc(`attn-ferrule-${i}`, 0, 2.4, beamRadius + 1.35, endFerruleFrame, {
      tone: isStrong ? 'lo' : 'mid',
      bias: tBias + 2,
      meta: {owner: `tower-crown-${i}`},
    });

    A.pipe(`attn-beam-${i}`, [beamStart, beamEnd], beamRadius, {
      tone: isStrong ? 'hi' : 'mid',
      lit: isStrong,
      bias: tBias + 3,
    });

    towersTopScreen.push(K.iso(st3(tok.s, tok.t, capZ + 3.2), P));
    towersBaseScreen.push(K.iso(st3(tok.s, tok.t, TOWER_BASE_Z), P));
    pistonTopsScreen.push(K.iso(st3(tok.s, tok.t, pistonBottom + pistonH + 3.0), P));
    beamStartsScreen.push(K.iso(beamStart, P));
    beamEndsScreen.push(K.iso(beamEnd, P));
  }

  // Lowest screen Y along front plinth edge for clean, non-overlapping baseline labels
  const plinthBottomY = Math.max(
    K.iso(st3(-96, 46, 0), P)[1],
    K.iso(st3(124, 46, 0), P)[1],
  );

  return {
    assembly: A,
    get svg() { return A.svg(); },
    partCount: A.parts,
    lintIssues: A.lint(),
    bounds: screenBoundsOf(P),
    state,
    anchorsScreen: {
      queryBadge: K.iso(st3(QUERY_S, QUERY_T, QUERY_TOP_Z + 19), P),
      prismCenter: K.iso(st3(PRISM_S, PRISM_T, PRISM_AXIS_Z), P),
      prismRingOut: K.iso(st3(PRISM_S + 11, PRISM_T, PRISM_AXIS_Z), P),
      beamStarts: beamStartsScreen,
      beamEnds: beamEndsScreen,
      towersTop: towersTopScreen,
      towersBase: towersBaseScreen,
      pistonTops: pistonTopsScreen,
      dialAnchor: K.iso(st3(PRISM_S, PRISM_T - 22.5, DECK_TOP + PRISM_SADDLE_H + 40), P),
      rackBadge: K.iso(st3(64, 42, DECK_TOP), P),
      plinthBottomY,
    },
  };
}

export function assertScene05Invariants(): void {
  assertBlueprintContacts(SCENE05_BLUEPRINT);
  const sum = TARGET_WEIGHTS.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-6) {
    throw new Error(`TARGET_WEIGHTS must sum to 1.0, got ${sum}`);
  }
}
