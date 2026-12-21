import type {ReactNode} from 'react';
import {AnatomyStage} from '../../lib/anatomy';
import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import {FORMAT} from '../../theme/format';
import {SAFE, ZONES} from '../../theme/layout';
import {COLORS as C, STROKE} from '../../theme/tokens';

const width = FORMAT.width - SAFE.left - SAFE.right;
const height = ZONES.graphicsBottom - ZONES.graphicsTop;
// Front elevation. Include the complete stand and its shadow in the bounds.
// Keep a single scale for both axes so the link lengths and contacts survive.
export function studyView(halfWidth: number, top: number, bottom: number, fill = 1) {
  if (
    ![halfWidth, top, bottom, fill].every(Number.isFinite) ||
    halfWidth <= 0 ||
    bottom <= top ||
    fill <= 0 ||
    fill > 1
  )
    throw Error('Invalid study bounds');
  const scale = fill * Math.min((width - 16) / (2 * halfWidth), (height - 16) / (bottom - top));
  const x = SAFE.left + width / 2;
  const y = ZONES.graphicsTop + height / 2;
  return {x, y, scale, focus: (top + bottom) / 2};
}
type Props = {label: string; title: string; note: string; children: ReactNode};
export function StudyFrame({label, title, note, children}: Props) {
  const x = SAFE.left + 6;
  return (
    <AnatomyStage>
      <svg width="100%" height="100%" viewBox="0 0 1080 1920" fontFamily="Rubik, system-ui, sans-serif">
        <rect width="1080" height="1920" fill={C.bg} />
        <FrontalCaption x={x} y={ZONES.captionsTop + 68} fontSize="56" fontWeight="780" fill={C.ink}>
          {title}
        </FrontalCaption>
        <FrontalCaption x={x} y={ZONES.captionsTop + 130} fontSize="37" fontWeight="480" fill={C.inkSoft}>
          {note}
        </FrontalCaption>
        <path
          d={`M${x} ${ZONES.chapterTop + 10}h54`}
          stroke={C.accent}
          strokeWidth={2 * STROKE.main}
          strokeLinecap="round"
        />
        <SvgLabel
          purpose="chapter-mark"
          x={x + 78}
          y={ZONES.chapterTop + 20}
          fontSize="32"
          letterSpacing="3"
          fontWeight="680"
          fill={C.inkSoft}
        >
          {label}
        </SvgLabel>
        {children}
      </svg>
    </AnatomyStage>
  );
}
