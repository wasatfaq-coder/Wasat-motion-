import {FORMAT} from '../theme/format';
import {SAFE, ZONES} from '../theme/layout';
import {STROKE} from '../theme/tokens';

export type Bounds = readonly [left: number, top: number, right: number, bottom: number];
export type Joint = readonly [x: number, y: number];

// Use the union of the poses, including the ground shadow. Never fit a moving part frame by frame.
export function artView(bounds: Bounds, fill = 1, top: number = ZONES.graphicsTop) {
  const [l, t, r, b] = bounds;
  if (
    ![...bounds, fill, top].every(Number.isFinite) ||
    r <= l ||
    b <= t ||
    fill <= 0 ||
    fill > 1 ||
    top < SAFE.top ||
    top >= ZONES.graphicsBottom - 16
  )
    throw Error('Invalid study bounds');
  const w = FORMAT.width - SAFE.left - SAFE.right;
  const h = ZONES.graphicsBottom - top;
  const scale = fill * Math.min((w - 16) / (r - l), (h - 16) / (b - t));
  const x = SAFE.left + w / 2,
    y = top + h / 2;
  const focus = (b + t) / 2;
  return {
    x,
    y,
    scale,
    focus,
    transform: `translate(${x} ${y}) scale(${scale}) translate(${-(l + r) / 2} ${-focus})`,
  };
}

// Scope to drawings only. Do not turn the thickness of filled mechanical parts into hairlines.
export const ART_LINES = `.iso .art-object :is(path,rect,ellipse,circle,line,polygon,polyline):not([data-section]){vector-effect:non-scaling-stroke}`;
export const lineArt = {strokeWidth: STROKE.main, strokeLinecap: 'round', strokeLinejoin: 'round'} as const;

export function hinge(pin: Joint, degrees: number) {
  if (![...pin, degrees].every(Number.isFinite)) throw Error('Invalid joint');
  const [x, y] = pin,
    a = (degrees * Math.PI) / 180;
  return {
    transform: `rotate(${degrees} ${x} ${y})`,
    point: ([u, v]: Joint): Joint => [
      x + (u - x) * Math.cos(a) - (v - y) * Math.sin(a),
      y + (u - x) * Math.sin(a) + (v - y) * Math.cos(a),
    ],
  };
}
