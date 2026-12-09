import {type ReactNode} from 'react';
import {ZONES} from '../theme/layout';
import {COLORS} from '../theme/tokens';
import {fontFamily} from '../theme/font';

type Props = {primary: ReactNode; overlays?: ReactNode; label: string; dark?: boolean; height?: number};

/** A deliberate frontal plate: one large cutaway, with optional views pinned to its own coordinate system. */
export const AnatomyAtlas = ({primary, overlays, label, dark = false, height = 1000}: Props) => (
  <svg aria-label={label} role="img" width={1080} height={height} viewBox="0 0 1080 1050"
    style={{position: 'absolute', top: ZONES.graphicsTop - 15, left: 0, overflow: 'visible', fontFamily,
      color: dark ? COLORS.fillLight : COLORS.ink}}>
    <g>{primary}</g>
    {overlays && <g>{overlays}</g>}
  </svg>
);
