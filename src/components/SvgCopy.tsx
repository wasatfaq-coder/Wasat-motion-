import React from 'react';

/** Closed roles for SVG annotations, not a way to place a spoken sentence on the artwork. */
export type SvgLabelPurpose = 'callout' | 'chart-label' | 'chart-value' | 'chapter-mark' | 'ui-label' | 'object-marking' | 'cover-title';
type TextProps = React.SVGProps<SVGTextElement>;

const drawCopy = (purpose: SvgLabelPurpose | 'frontal-caption', props: TextProps) =>
  <text {...props} data-wasat-copy={purpose}/>;

/** Object/diagram labels, panel UI and explicit data. Supply a literal purpose at the call site. */
export const SvgLabel = ({purpose, ...props}: TextProps & {purpose: SvgLabelPurpose}) => drawCopy(purpose, props);

/**
 * Screen-space caption layer, separate from the drawing and its projected surfaces.
 * Preserves the common 1080×1920 coordinate system and typography of the other frontal plates.
 * Put this outside the drawing's world-space/transformed groups; leave only captions of an
 * observable event, never use it in place of animating the event itself.
 */
export const FrontalCaption = (props: TextProps) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" overflow="visible" pointerEvents="none">
    {drawCopy('frontal-caption', props)}
  </svg>
);
