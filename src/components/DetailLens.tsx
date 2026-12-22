import type {ReactNode} from 'react';
import type {detailView} from '../lib/anatomy-art';
import {COLORS as C, STROKE} from '../theme/tokens';

type Props = {
  inset: ReturnType<typeof detailView>['inset'];
  clipPath: string;
  children: ReactNode;
};

/** Place alongside the overview in screen space. Pass a local SVG use
 * of the same mechanism, with the overview transform outside its id. */
export function DetailLens({inset, clipPath, children}: Props) {
  const {at: [x, y], cx, cy, radius, opacity, transform} = inset;
  const clipId = /^url\(#([A-Za-z][\w.-]*)\)$/.exec(clipPath)?.[1];
  if (!clipId) throw Error('Expected a local SVG clip path');
  if (opacity === 0) return null;
  const length = Math.hypot(cx - x, cy - y);
  const unitX = (cx - x) / length;
  const unitY = (cy - y) / length;
  const ring = 23;
  const leader = `M${x + ring * unitX} ${y + ring * unitY}L${cx - radius * unitX} ${cy - radius * unitY}`;
  return (
    <g data-detail-lens={clipId} opacity={opacity}>
      <defs>
        <clipPath id={clipId}><circle cx={cx} cy={cy} r={radius} /></clipPath>
      </defs>
      <g fill="none" strokeLinecap="round">
        {[C.fillLight, C.ink].map((stroke, i) => (
          <g key={stroke} stroke={stroke} strokeWidth={i === 0 ? 3 * STROKE.secondary : STROKE.secondary}>
            <circle cx={x} cy={y} r={ring} />
            <path d={leader} />
          </g>
        ))}
      </g>
      <circle cx={cx} cy={cy} r={radius} fill={C.fillLight} />
      <g clipPath={clipPath}>
        <g transform={transform}>{children}</g>
      </g>
      <circle cx={cx} cy={cy} r={radius} fill="none" stroke={C.ink} strokeWidth={STROKE.main} />
    </g>
  );
}
