import {SvgLabel} from './SvgCopy';
import type {ReactNode} from 'react';
import {semanticTransitionAt, type SemanticState, type SemanticTransitionPlan} from '../lib/anatomy-semantic-transition';
import {COLORS} from '../theme/tokens';

type Layer = SemanticState['layers'][number];
export type AnatomySemanticTransitionProps = {
  plan: SemanticTransitionPlan;
  seconds: number;
  /** A typographic height in SVG units. Custom shapes need at least this much clearance when swapping. */
  labelHeight?: number;
  draw?: (value: string, context: {term: SemanticState; layer: Layer; labelHeight: number}) => ReactNode;
  /** Override the default persistent result marker for a scene-specific SVG design. */
  marker?: (term: SemanticState, labelHeight: number) => ReactNode;
};

/** Put inside an SVG. Same semantic id keeps its group key; unchanged terms render once at full opacity.
 * Author comfortable spacing and hold the final pose in the composition for viewers to read the result. */
export function AnatomySemanticTransition({plan, seconds, labelHeight = 58, draw, marker}: AnatomySemanticTransitionProps) {
  if (!Number.isFinite(labelHeight) || labelHeight <= 0) throw new Error('labelHeight must be finite and positive');
  return <g>
    {semanticTransitionAt(plan, seconds).map((term) => (
      <g key={term.id} data-semantic-id={term.id} data-semantic-kind={term.kind}
        transform={`translate(${term.x} ${term.y})`}>
        {term.layers.map((layer) => (
          <g key={layer.key} opacity={layer.opacity} transform={`translate(0 ${layer.lift * labelHeight})`}>
            {draw ? draw(layer.value, {term, layer, labelHeight}) :
              <SvgLabel purpose="chart-label" y={labelHeight * 0.31} fontSize={labelHeight} fontWeight={750} textAnchor="middle" fill={COLORS.ink}>
                {layer.value}
              </SvgLabel>}
          </g>
        ))}
        {term.emphasis > 0 && (marker ? marker(term, labelHeight) :
          <path d={`M${-labelHeight * 0.34} ${labelHeight * 0.61}h${labelHeight * 0.68}`}
            stroke={COLORS.accent} strokeWidth={Math.max(3, labelHeight * 0.08)}
            strokeLinecap="round" opacity={term.emphasis}/>)}
      </g>
    ))}
  </g>;
}
