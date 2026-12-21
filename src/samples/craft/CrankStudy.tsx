import {useCurrentFrame} from 'remotion';
import {AnatomyStage} from '../../lib/anatomy';
import {AnatomyCrank} from '../../components/AnatomyCrank';
import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import {crank as D, crankPose} from '../../lib/anatomy-crank';
import {COLORS as C, STROKE} from '../../theme/tokens';
import {FORMAT} from '../../theme/format';

const turn = FORMAT.fps * 3;
export const crankFrames = turn * 4;
const copy = [
  ['Как колесо', 'двигает ползун?', 'Колесо вращается. Ползун идёт по прямой.'],
  ['Шатун', 'качается', 'Один конец идёт по кругу, другой по прямой.'],
  ['Сухарь скользит', 'в пазу', 'Кулиса движется только вверх и вниз.'],
  ['За один оборот', 'два хода', 'Ползун опускается и возвращается.'],
];
const smooth = (t: number) => {
  const f = Math.min(1, Math.max(0, t));
  return f * f * f * (10 + f * (-15 + 6 * f));
};
export function crankStudy(frame: number) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= crankFrames) throw Error('Frame outside crank study');
  const chapter = Math.floor(frame / turn);
  const pose = crankPose(chapter < 2 ? 'rod' : 'yoke', (frame * 2 * Math.PI) / turn);
  const close = smooth((frame / turn - 0.85) * 3) - smooth((frame / turn - 2.85) * 3);
  // Keep the full stand and its contact shadow inside the illustration.
  // Reserve a small amount of space for tracking the pin at both extremes.
  const scale = 1.21 + close * 0.09;
  const focus = 497 - close * 5 * Math.cos(pose.angle);
  return {chapter, pose, scale, focus};
}
export function CrankStudy() {
  const {chapter, pose, scale, focus} = crankStudy(useCurrentFrame());
  const [a, b, note] = copy[chapter];
  return (
    <AnatomyStage>
      <svg width="100%" height="100%" viewBox="0 0 1080 1920" fontFamily="Rubik, system-ui, sans-serif">
        <defs>
          <clipPath id="crankField">
            <rect x="44" y="470" width="992" height="1260" rx="28" />
          </clipPath>
        </defs>
        <rect width="1080" height="1920" fill={C.bg} />
        <path d="M66 142H130" stroke={C.accent} strokeWidth={2 * STROKE.main} strokeLinecap="round" />
        <SvgLabel
          purpose="chapter-mark"
          x="155"
          y="153"
          fontSize="33"
          letterSpacing="3"
          fontWeight="680"
          fill={C.inkSoft}
        >
          {chapter < 2 ? '01   /   ШАТУН' : '02   /   КУЛИСА'}
        </SvgLabel>
        <FrontalCaption x="62" y="269" fontSize="92" fontWeight="780" fill={C.ink}>
          {a}
        </FrontalCaption>
        <FrontalCaption x="62" y="363" fontSize="92" fontWeight="780" fill={C.ink}>
          {b}
        </FrontalCaption>
        <FrontalCaption x="66" y="424" fontSize="38" fontWeight="480" fill={C.inkSoft}>
          {note}
        </FrontalCaption>
        <g clipPath="url(#crankField)">
          <g transform={`translate(540 1100) scale(${scale}) translate(${-D.axisX} ${-focus})`}>
            <AnatomyCrank pose={pose} />
          </g>
        </g>
      </svg>
    </AnatomyStage>
  );
}
