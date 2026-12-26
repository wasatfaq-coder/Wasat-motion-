import * as K from '../vendor/anatomy/iso-kit';
import {A, Assembly, Dyn, dynSolid, G, Point3} from './assembly';

// Money and flows (MASTER_PROMPT_FINAL §24.3): coins, banknotes and stacks as solids; a flow between two nodes as a
// pipe with dots moving along it (§22.3: flows are dots along routes). Counting objects follow §20.5: a stack either
// equals the number in the voice or never changes count; the value is read on a frontal plate.

const up = (x: number, y: number, z: number) => G.frameAlong([x, y, z], [0, 0, 1]);

/** A coin lying flat at (x, y) on z: a turned body with a raised rim and a relief disc; milled edge lines. */
export const coin = (A: Assembly, name: string, [x, y, z]: Point3, o: {r?: number; t?: number; lit?: boolean; owner?: string; ground?: boolean} = {}) => {
  const r = o.r ?? 4;
  const t = o.t ?? 0.8;
  if (![r, t].every(v => Number.isFinite(v) && v > 0)) throw Error('coin: invalid dimensions');
  const knurl = K.lineSvg(K.knurl(x, y, r, z + t * 0.1, z + t * 0.9, 36, A.P), {tone: 'lo'});
  A.turned(name, [[0, r * 0.9625], [t / 8, r, 1], [t * 0.875, r, 1], [t, r * 0.9]], up(x, y, z), {tone: 'hi', lit: o.lit, over: knurl, ground: o.ground, shadow: o.ground ? 'part' : undefined, meta: o.owner ? {owner: o.owner} : {}});
  A.turned(`${name}.face`, [[0, r * 0.62], [t * 0.15, r * 0.58, 1], [t * 0.225, r * 0.000025]], up(x, y, z + t), {tone: 'mid', meta: {owner: o.owner ?? name}});
};

/** A stack of `n` coins at (x, y) from z, each a hair off-centre (a real stack is never perfectly straight).
 *  `lit` makes the whole stack the coral part (a sum read on a phone); `litTop` only its top coin (a close shot). */
export const coinStack = (A: Assembly, name: string, [x, y, z]: Point3, n: number, o: {r?: number; t?: number; litTop?: boolean; lit?: boolean} = {}) => {
  const t = o.t ?? 0.8;
  for (let i = 0; i < n; i++) {
    const j = Math.sin(i * 2.7) * (o.r ?? 4) / 16;
    coin(A, `${name}.${i}`, [x + j, y - j, z + i * t], {r: o.r, t, lit: o.lit || (o.litTop && i === n - 1), owner: `${name}.0`, ground: i === 0});
  }
  return z + n * t;
};

/** A banknote lying flat: paper plate, a printed band, a seal disc, a window strip and a number box (markup on its
 *  top). Long side along +x. */
export const note = (A: Assembly, name: string, [x, y, z]: Point3, o: {w?: number; d?: number; lit?: boolean; owner?: string; ground?: boolean} = {}) => {
  const w = o.w ?? 30;
  const d = o.d ?? 14;
  if (![w, d].every(v => Number.isFinite(v) && v > 0)) throw Error('note: invalid dimensions');
  const u = Math.min(w / 30, d / 14);
  const top = z + 0.3 * u;
  const print =
    K.lineSvg(K.planOutline({x: x + 1.2 * u, y: y + 1.2 * u, w: w - 2.4 * u, d: d - 2.4 * u, r: 0.8 * u}, top, A.P), {tone: 'lo'}) +
    K.lineSvg(K.ring(x + w * 0.72, y + d / 2, 3.92 * u, top, A.P), {tone: 'lo'}) +
    K.lineSvg(K.lineOnTop([x + w * 0.38, y + 1.2 * u], [x + w * 0.38, y + d - 1.2 * u], top, A.P), {tone: 'mid'}) +
    K.lineSvg(K.planOutline({x: x + w * (2.6 / 30), y: y + 2.4 * u, w: w * 0.22, d: 2.2 * u, r: 0.3 * u}, top, A.P), {tone: 'lo'});
  A.slab(name, {x, y, w, d, r: 0.5 * u}, z, 0.3 * u, {tone: 'hi', bevel: 0.08 * u, lit: o.lit, over: print, ground: o.ground, shadow: o.ground ? 'part' : undefined, meta: o.owner ? {owner: o.owner} : {}});
};

/** A bundle of `n` notes with a paper band round the middle. */
export const noteStack = (A: Assembly, name: string, [x, y, z]: Point3, n: number, o: {w?: number; d?: number; lit?: boolean} = {}) => {
  const w = o.w ?? 30;
  const d = o.d ?? 14;
  const u = Math.min(w / 30, d / 14);
  for (let i = 0; i < n; i++) note(A, `${name}.${i}`, [x + Math.sin(i * 1.9) * 0.3 * u, y + Math.cos(i * 2.3) * 0.3 * u, z + i * 0.3 * u], {w, d, owner: `${name}.0`, ground: i === 0});
  // the band sits on top of the stack (a band round it would encircle the notes: no paint order)
  A.slab(`${name}.band`, {x: x + w * 5 / 12, y: y - 0.2 * u, w: w / 6, d: d + 0.4 * u, r: 0.3 * u}, z + n * 0.3 * u, 0.25 * u, {tone: 'mid', bevel: 0.05 * u, lit: o.lit, meta: {owner: `${name}.0`}});
  return z + (n * 0.3 + 0.25) * u;
};

/** Dots moving along a route at `speed` kit units/s: the visible direction and rate of a flow (money, data, water,
 *  current). Draw them over the pipe they travel in. `spacing` is the gap between dots. */
export const flowDots = (P: K.Projection, route: Point3[], t: number, o: {speed?: number; spacing?: number; size?: number; tone?: K.Tone} = {}) => {
  // a route dot under 1.5 kit units is a 4 px speck on a phone: refused (gate round 3 of the showcase)
  if ((o.size ?? 1.8) < 1.5) throw new Error(`flowDots: size ${o.size} is too small to read on a phone (≥ 1.5)`);
  const total = G.pathLength(route) as number;
  const gap = o.spacing ?? 6;
  if (!(gap > 0) || !Number.isFinite(gap)) throw Error('flowDots: expected positive finite spacing');
  const shift = (((o.speed ?? 12) * t) % gap + gap) % gap;
  const pts: [number, number][] = [];
  for (let s = shift; s <= total; s += gap) pts.push(K.iso(G.pointAlong(route, s), P));
  // 0.8 drew 2–3 px dots that no phone shows (gate round 1 of the showcase)
  return K.dotsSvg(pts, {size: o.size ?? 1.8, tone: o.tone ?? 'lo'});
};

/** An arc between two points (kit units), rising `lift` over the straight line: the visible route of a money flow. */
export const arcRoute = (from: Point3, to: Point3, lift: number, n = 16): Point3[] =>
  Array.from({length: n + 1}, (_, i) => {
    const t = i / n;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t + 4 * lift * t * (1 - t)] as Point3;
  });

/** Money moving: `n` coins (moving solids, ordered by depth) running along the route at time t; draw the route
 *  as a dotted line by the caller (flowDots with spacing ≈ 1.6: the route must be visible). Root cause (docs/root-causes.md): a flow of 2–3 px dots with no route line did not show
 *  a flow on a phone; coins a third of a stack wide and the route itself do. */
export const coinFlow = (P: K.Projection, route: Point3[], t: number, o: {n?: number; r?: number; speed?: number} = {}): Dyn[] => {
  const n = o.n ?? 4;
  const r = o.r ?? 2.2;
  const total = G.pathLength(route) as number;
  const coins: Dyn[] = Array.from({length: n}, (_, i) => {
    const s = ((((o.speed ?? 10) * t) / total + i / n) % 1) * total;
    const p = G.pointAlong(route, s) as Point3;
    const prof = [[0, r - 0.1], [0.08, r, 1], [0.52, r, 1], [0.6, r - 0.3]];
    const F = up(p[0], p[1], p[2] - 0.3);
    return dynSolid(`flow.coin${i}`, p, K.solidSvg(G.solidOf(prof, F, P, {}), {tone: 'hi'}), A.solid(F, prof));
  });
  return coins;
};
