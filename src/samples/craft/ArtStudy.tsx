import {useCurrentFrame} from 'remotion';
import {AnatomyKettle} from '../../components/AnatomyKettle';
import {AnatomyHatchback} from '../../components/AnatomyHatchback';
import {AnatomyPress, PressSeal, pressDrive, pressPose, type PressState} from '../../components/AnatomyPress';
import {AnatomyStage, Kit, anatomyProjection} from '../../lib/anatomy';
import {ART_LINES, artView, type Bounds} from '../../lib/anatomy-art';
import {reachAround} from '../../lib/anatomy-reach';
import {drawCharacter, OUTFITS} from '../../lib/character';
import {HAND_POSES, reach, stand, solve} from '../../lib/rig';
import {FE_MATERIAL_CSS} from '../../theme/fe-materials';
import {COLORS as C, SHADOW, STROKE} from '../../theme/tokens';
import {SAFE} from '../../theme/layout';
import {foundersAssembly, coverPart, platedPad, pcbPadFace} from '../gpu-fe/Founders.parts';

export const subjects = ['kettle', 'gpu', 'press', 'car', 'figure'] as const;
type Subject = (typeof subjects)[number];
export const poses = 150;
export const artFrames = poses * subjects.length;
export const envelopes: Record<Subject, Bounds> = {
  kettle: [-4, -75, 740, 827],
  gpu: [-40, -839, 841, 205],
  press: [-40, -24, 934, 651],
  car: [4, 0, 947, 516],
  figure: [-81, -338, 172, 54],
};
const smooth = (f: number, start: number, end: number) => {
  const t = Math.max(0, Math.min(1, (f - start) / (end - start)));
  return t * t * (3 - 2 * t);
};

export function artPose(frame: number) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= artFrames) throw Error('Outside art study');
  const subject = subjects[Math.floor(frame / poses)];
  const f = frame % poses;
  const open = smooth(f, 18, 115);
  const state = {
    feed: smooth(f, 4, 43),
    down: smooth(f, 44, 74),
    lift: smooth(f, 82, 112),
    exit: smooth(f, 114, 144),
  };
  return {
    subject,
    open,
    state,
    cover: smooth(f, 14, 91),
    cooler: smooth(f, 51, 117),
    view: artView(envelopes[subject], 1, SAFE.top),
  };
}

function PressResult({state}: {state: PressState}) {
  const {marked, cardX} = pressPose(state);
  if (!marked || state.exit <= 0.35) return null;
  return (
    <g data-detail="imprint" opacity={smooth(state.exit, 0.35, 0.85)}>
      <path
        d={`M${cardX - 65} ${pressDrive.stop}L146 324`}
        stroke={C.inkSoft}
        strokeDasharray="9 9"
        strokeWidth={STROKE.secondary}
      />
      <circle cx="146" cy="324" r="118" fill={C.fillLight} stroke={C.ink} strokeWidth={STROKE.main} />
      <g transform="translate(146 324) scale(1.48)">
        <PressSeal front />
      </g>
    </g>
  );
}

const card = foundersAssembly();
const radiator = (name: string) =>
  /^(thermal-contact|vapor-chamber|sink-foot|sink-fin-\d+)$/.test(name.replace('founders.', ''));
function Card({cover, cooler}: {cover: number; cooler: number}) {
  const pose = {cover, cooler};
  return (
    <>
      <style>{FE_MATERIAL_CSS}</style>
      <path
        d="M-1 35L628-191L811-22L191 190Z"
        fill={SHADOW.color}
        opacity={SHADOW.opacity}
        transform={`translate(0 ${SHADOW.drop})`}
      />
      <Kit svg={card.svg(pose, {hide: (name) => coverPart(name) || platedPad(name) || radiator(name)})} />
      <Kit
        transform={`translate(0 ${-89 * cooler})`}
        svg={card.svg(pose, {hide: (name) => !radiator(name)})}
      />
      <Kit svg={pcbPadFace()} />
      <Kit
        transform={`translate(0 ${-314 * cover})`}
        svg={card.svg(pose, {hide: (name) => !coverPart(name)})}
      />
    </>
  );
}

const projection = anatomyProjection(14);
export function armPose(open: number) {
  const gesture = reach(
    stand([0, 0, 0], -0.22),
    'L',
    [25, 5, 72],
    open,
    HAND_POSES.point,
    [0.77, -0.32, 0.55],
  );
  return solve(reachAround(gesture, 'L', open, [0, 6, -1.2], 0.6));
}
function Figure({open}: {open: number}) {
  const body = drawCharacter(armPose(open), projection, OUTFITS.plain);
  return (
    <>
      <ellipse cx="9" cy={SHADOW.drop} rx="55" ry="23" fill={SHADOW.color} opacity={SHADOW.opacity} />
      <Kit svg={body.svg} />
    </>
  );
}

// No title, captions, labels or camera moves. Test the drawing independently of narration.
export function ArtPlate({frame}: {frame: number}) {
  const {subject, view, open, state, cover, cooler} = artPose(frame);
  return (
    <>
      <style>{ART_LINES}</style>
      <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%">
        <rect width="1080" height="1920" fill={C.bg} />
        <g className="art-object" data-object={subject} transform={view.transform}>
          {subject === 'kettle' && <AnatomyKettle open={open} />}
          {subject === 'gpu' && <Card cover={cover} cooler={cooler} />}
          {subject === 'press' && (
            <>
              <AnatomyPress state={state} />
              <PressResult state={state} />
            </>
          )}
          {subject === 'car' && <AnatomyHatchback open={open} />}
          {subject === 'figure' && <Figure open={open} />}
        </g>
      </svg>
    </>
  );
}
export function ArtStudy() {
  return (
    <AnatomyStage>
      <ArtPlate frame={useCurrentFrame()} />
    </AnatomyStage>
  );
}
