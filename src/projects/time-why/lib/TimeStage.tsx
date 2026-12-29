import React from 'react';
import {COLORS} from '../../../theme/tokens';
import {FE_MATERIAL_CSS} from '../../../theme/fe-materials';
import {FrontalCaption, SvgLabel} from '../../../components/SvgCopy';

const FONT = 'Rubik, system-ui, sans-serif';
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const ease = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
const cue = (frame: number, start: number, end: number) => clamp((frame - start) / Math.max(1, end - start));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const TimeFrameShell: React.FC<{
  chapter: string;
  title: string;
  subtitle: string;
  progress: number;
  badge: string;
  statusCode: string;
  statusLabel: string;
  caption: string;
  active: boolean;
  children: React.ReactNode;
}> = ({chapter, title, subtitle, progress, badge, statusCode, statusLabel, caption, active, children}) => (
  <>
    <style>{FE_MATERIAL_CSS}</style>
    <svg
      className="iso-svg"
      viewBox="0 0 1080 1920"
      width="100%"
      height="100%"
      role="img"
      aria-label={title}
    >
      <defs>
        <pattern id="time-dots" width="43" height="43" patternUnits="userSpaceOnUse">
          <circle cx="21.5" cy="21.5" r="1.65" fill={COLORS.inkSoft} opacity=".22" />
        </pattern>
      </defs>
      <rect width="1080" height="1920" fill={COLORS.bg} />
      <rect x="47" y="510" width="986" height="900" rx="24" fill="url(#time-dots)" />
      {children}
      <path d="M64 198H1015" fill="none" stroke={COLORS.inkSoft} strokeWidth="2.2" opacity=".55" />
      <path d={`M64 198H${64 + 951 * clamp(progress)}`} fill="none" stroke={COLORS.accent} strokeWidth="3.5" />
      <SvgLabel
        purpose="chapter-mark"
        x="67"
        y="164"
        fill={COLORS.inkSoft}
        fontFamily={FONT}
        fontSize="26"
        fontWeight="750"
        letterSpacing="2.2"
      >
        {chapter}
      </SvgLabel>
      <g transform="translate(650 132)">
        <rect width="365" height="44" rx="10" fill={COLORS.fillLight} stroke={COLORS.inkSoft} strokeWidth="2.2" />
        <SvgLabel
          purpose="object-marking"
          x="182"
          y="30"
          textAnchor="middle"
          fill={COLORS.ink}
          fontFamily={FONT}
          fontSize="21"
          fontWeight="700"
        >
          {badge}
        </SvgLabel>
      </g>
      {/* Caption band y=262..450 reserved for Episode <Captions>; compact scene title sits cleanly in ZONES.chapterTop */}
      <FrontalCaption x="67" y="492" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="28" fontWeight="750">
        {title}
      </FrontalCaption>
      <title>{`${title} — ${subtitle}`}</title>

      {/* Dedicated footer readout below artwork: resultWitness box [64, 1515, 224, 1635] */}
      <g transform="translate(64 1485)">
        <path d="M0 0H952" stroke={COLORS.inkSoft} strokeWidth="2" opacity=".45" />
        <g transform="translate(0 30)">
          <rect
            width="160"
            height="120"
            rx="14"
            fill={active ? COLORS.ink : COLORS.fillLight}
            stroke={active ? COLORS.accent : COLORS.ink}
            strokeWidth="4.5"
          />
          <SvgLabel
            purpose="object-marking"
            x="80"
            y="58"
            textAnchor="middle"
            fill={active ? COLORS.accent : COLORS.inkSoft}
            fontFamily={FONT}
            fontSize="25"
            fontWeight="800"
          >
            {statusCode}
          </SvgLabel>
          <SvgLabel
            purpose="object-marking"
            x="80"
            y="96"
            textAnchor="middle"
            fill={active ? COLORS.bg : COLORS.ink}
            fontFamily={FONT}
            fontSize="20"
            fontWeight="750"
          >
            {statusLabel}
          </SvgLabel>
        </g>
        <SvgLabel
          purpose="object-marking"
          x="194"
          y="80"
          fill={COLORS.inkSoft}
          fontFamily={FONT}
          fontSize="22"
          fontWeight="700"
          letterSpacing="1.6"
        >
          НАБЛЮДАЕМЫЙ СДВИГ
        </SvgLabel>
        <SvgLabel
          purpose="object-marking"
          x="194"
          y="124"
          fill={COLORS.ink}
          fontFamily={FONT}
          fontSize="26"
          fontWeight="750"
        >
          {caption}
        </SvgLabel>
      </g>
    </svg>
  </>
);

// Scene 01 (0..660f, 11.0s): Two 6-second walks on the real AnatomyMemoryStreet — equal clocks, unequal events

export {FONT, ease, cue, lerp, TimeFrameShell};
