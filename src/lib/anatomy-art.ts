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

// A moving detail and a fixed overview share a single source drawing.
// Only the focus of the inset follows the mechanism. Fit the full stroke
// once so the scale never pumps as the linkage changes direction.
export function detailView(bounds: Bounds, anchor: Joint, focus: Joint, fieldRadius: number, progress: number) {
  const overview = artView(bounds, 0.96);
  const [left, top, right, bottom] = bounds;
  if (![...anchor, ...focus, fieldRadius, progress].every(Number.isFinite) ||
      progress < 0 || progress > 1 || fieldRadius <= 0 ||
      anchor[0] < left || anchor[0] > right || anchor[1] < top || anchor[1] > bottom ||
      Math.hypot(anchor[0] - focus[0], anchor[1] - focus[1]) >= fieldRadius) {
    throw Error('Invalid detail view or anchor outside the drawing');
  }
  const ease = (value: number) => {
    const t = Math.max(0, Math.min(1, value));
    return t * t * t * (10 + t * (-15 + 6 * t));
  };
  const shift = ease(progress / 0.75);
  const opacity = ease((progress - 0.75) / 0.25);
  const width = FORMAT.width - SAFE.left - SAFE.right - 16;
  const radius = Math.min(width * 0.235, (ZONES.graphicsBottom - ZONES.graphicsTop - 16) / 2);
  const available = width - 2 * radius - 24;
  const splitScale = Math.min(overview.scale, available / (right - left));
  const scale = overview.scale + (splitScale - overview.scale) * shift;
  const x = overview.x - (radius + 12) * shift;
  const y = overview.y;
  const originX = (left + right) / 2;
  const originY = overview.focus;
  const at: Joint = [x + scale * (anchor[0] - originX), y + scale * (anchor[1] - originY)];
  const cx = FORMAT.width - SAFE.right - 8 - radius;
  const zoom = radius / fieldRadius;
  return {
    x, y, scale, focus: originY,
    transform: `translate(${x} ${y}) scale(${scale}) translate(${-originX} ${-originY})`,
    inset: {
      at, cx, cy: y, radius, opacity, zoom, focus,
      transform: `translate(${cx} ${y}) scale(${zoom}) translate(${-focus[0]} ${-focus[1]})`,
    },
  };
}
