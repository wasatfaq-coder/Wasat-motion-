import type {ReactNode} from 'react';
import {AnatomyStage} from '../../lib/anatomy';
import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import {ART_LINES, artView} from '../../lib/anatomy-art';
import {SAFE, ZONES} from '../../theme/layout';
import {COLORS as C, STROKE} from '../../theme/tokens';

export function studyView(halfWidth: number, top: number, bottom: number, fill = 1) {
  const {x, y, scale, focus} = artView([-halfWidth, top, halfWidth, bottom], fill);
  return {x, y, scale, focus};
}
type Props = {label: string; title: string; note: string; children: ReactNode; hideCopy?: boolean};
export function StudyFrame({label, title, note, children, hideCopy = false}: Props) {
  const x = SAFE.left + 6;
  return (
    <AnatomyStage>
      <style>{ART_LINES}</style>
      <svg width="100%" height="100%" viewBox="0 0 1080 1920" fontFamily="Rubik, system-ui, sans-serif">
        <rect width="1080" height="1920" fill={C.bg} />
        {!hideCopy && <>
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
        </>}
        <g className="art-object">{children}</g>
      </svg>
    </AnatomyStage>
  );
}
