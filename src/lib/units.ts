import {Assembly, Point3} from './assembly';
import * as K from '../vendor/anatomy/iso-kit';

// N bodies are the quantity in the narration. The rim and recessed panels are
// surface marks, never extra countable units or separate floating solids.
export type UnitGridOpts = {cols?: number; cell?: number; gap?: number; marked?: number; height?: number};

export const unitGrid = (A: Assembly, name: string, [x, y, z]: Point3, count: number, o: UnitGridOpts = {}) => {
  const cols = o.cols ?? Math.ceil(Math.sqrt(count));
  const cell = o.cell ?? 4;
  const gap = o.gap ?? cell * 0.3;
  const h = o.height ?? cell * 0.75;
  const marked = o.marked ?? 0;
  if (![count, cols, marked].every(Number.isSafeInteger) || count < 1 || cols < 1 || marked < 0 || marked > count)
    throw Error('unitGrid: invalid count, columns or marked quantity');
  if (![cell, gap, h].every(Number.isFinite) || cell <= 0 || gap < 0 || h <= 0)
    throw Error('unitGrid: invalid dimensions');
  const rows = Math.ceil(count / cols);
  const w = cols * (cell + gap) + gap;
  const d = rows * (cell + gap) + gap;
  const base = cell * 0.2;
  const top = z + base;
  const rim = gap >= cell * 0.2 ? K.lineSvg(K.planOutline({
    x: x - gap / 2, y: y - gap / 2, w: w - gap, d: d - gap, r: cell * 0.18,
  }, top, A.P), {tone: 'lo'}) : '';
  A.slab(`${name}.tray`, {x: x - gap, y: y - gap, w, d, r: cell / 4}, z, base,
    {tone: 'lo', ground: true, bevel: cell / 16, shadow: 'part', bias: -1000, over: rim});
  for (let i = 0; i < count; i++) {
    const cx = x + (i % cols) * (cell + gap);
    const cy = y + Math.floor(i / cols) * (cell + gap);
    const inset = cell * 0.18;
    const panel = K.planOutline({x: cx + inset, y: cy + inset, w: cell - 2 * inset, d: cell - 2 * inset, r: cell * 0.09}, top + h, A.P);
    A.slab(`${name}.u${i}`, {x: cx, y: cy, w: cell, d: cell, r: cell * 0.175}, top, h,
      {tone: 'hi', lit: i < marked, bevel: Math.min(cell / 10, h / 3), over: K.lineSvg(panel, {tone: 'mid'})});
  }
  return {w, d, count};
};
