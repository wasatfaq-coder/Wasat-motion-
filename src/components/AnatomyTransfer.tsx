import {COLORS as C} from '../theme/tokens';
import {progressAt} from './AnatomyDemonstration';

export type GridPose = {x: number; y: number; step: number; tilt: number};
export function transferPose(a: GridPose, b: GridPose, t: number, start: number, end: number): GridPose {
  const q = progressAt(t, start, end);
  const mix = (x: number, y: number) => x + (y - x) * q;
  return {x: mix(a.x, b.x), y: mix(a.y, b.y), step: mix(a.step, b.step), tilt: mix(a.tilt, b.tilt)};
}

// Orthographic projection of a square plate rotating down onto a carrier.
export function gridTransform({x, y, step, tilt}: GridPose) {
  const yaw = (tilt * Math.PI) / 4,
    pitch = (tilt * Math.PI) / 3;
  const u = Math.cos(yaw) * step,
    v = Math.sin(yaw) * step,
    k = Math.cos(pitch);
  return `matrix(${u} ${v * k} ${-v} ${u * k} ${x} ${y})`;
}

export const TileGrid = ({
  pose,
  colors,
  marked = false,
}: {
  pose: GridPose;
  colors: readonly string[];
  marked?: boolean;
}) => {
  if (colors.length !== 9) throw new Error('TileGrid expects a 3 × 3 sample');
  return (
    <g transform={gridTransform(pose)} strokeLinejoin="round">
      {colors.map((fill, i) => (
        <rect
          key={i}
          x={(i % 3) - 1.48}
          y={Math.floor(i / 3) - 1.48}
          width=".96"
          height=".96"
          rx=".06"
          fill={fill}
          stroke={C.inkSoft}
          strokeWidth=".038"
        />
      ))}
      {marked && (
        <rect
          x="-1.53"
          y="-1.53"
          width="3.06"
          height="3.06"
          rx=".09"
          stroke={C.accent}
          strokeWidth=".085"
          fill="none"
        />
      )}
    </g>
  );
};

// The recess, contacts and the moving square share the same projection.
export const Carrier = ({pose}: {pose: GridPose}) => (
  <g stroke={C.ink} strokeWidth="3.6" strokeLinejoin="round">
    {Array.from({length: 3}, (_, i) => (
      <g key={i} transform={`translate(0 ${(2 - i) * 16})`}>
        <path d="M-148 0L0-74 148 0v15L0 89l-148-74Z" fill={i === 1 ? C.inkSoft : C.fillDark} />
        <path d="M0 74L148 0v15L0 89Z" fill={i === 1 ? C.plateDark : C.inkSoft} />
      </g>
    ))}
    <path d="M-148 0L0-74 148 0 0 74Z" fill={C.fillLight} />
    <g transform={gridTransform({...pose, x: 0, y: 0})} strokeWidth=".055">
      <rect x="-1.63" y="-1.63" width="3.26" height="3.26" rx=".12" fill={C.plateDark} />
      {[0, 90, 180, 270].map((a) => (
        <g key={a} transform={`rotate(${a})`}>
          {Array.from({length: 7}, (_, i) => (
            <path key={i} d={`M${(i - 3) * 0.43} 1.68v.33`} strokeWidth=".13" stroke={C.inkSoft} />
          ))}
          <circle cx="1.84" cy="1.84" r=".12" fill={C.fillDark} />
        </g>
      ))}
    </g>
  </g>
);
