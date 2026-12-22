import {useCurrentFrame} from 'remotion';
import {StudyFrame} from './StudyFrame';
import {AnatomyCrank} from '../../components/AnatomyCrank';
import {DetailLens} from '../../components/DetailLens';
import {detailView} from '../../lib/anatomy-art';
import {crank as D, crankPose} from '../../lib/anatomy-crank';
import {FORMAT} from '../../theme/format';

const turn = FORMAT.fps * 3;
export const crankFrames = turn * 4;
const copy = [
  ['Как едет ползун?', 'Колесо вращается. Ползун идёт по прямой.'],
  ['Шатун качается', 'Палец колеса движется по кругу.'],
  ['Сухарь скользит в пазу', 'Кулиса идёт вверх и вниз.'],
  ['За один оборот два хода', 'Ползун опускается и возвращается.'],
];

export function crankStudy(frame: number) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= crankFrames) throw Error('Frame outside crank study');
  const chapter = Math.floor(frame / turn);
  const pose = crankPose(chapter < 2 ? 'rod' : 'yoke', (frame * 2 * Math.PI) / turn);
  const progress = Math.max(0, Math.min(1, (frame - turn) / FORMAT.fps + 1, (3 * turn - frame) / FORMAT.fps + 1));
  // Follow the vertical stroke, but only half the horizontal excursion.
  // This keeps the shoe inside the detail while showing travel in the slot.
  const view = detailView(
    [D.axisX - 329, 20, D.axisX + 329, 972],
    [D.axisX + pose.dx, pose.pinY],
    [D.axisX + pose.dx / 2, pose.pinY],
    D.radius / 2 + D.shoe + 31,
    progress,
  );
  return {chapter, pose, ...view};
}
export function CrankFrame({frame}: {frame: number}) {
  const {chapter, pose, transform, inset} = crankStudy(frame);
  const [title, note] = copy[chapter];
  return (
    <StudyFrame title={title} note={note} label={chapter < 2 ? '01   /   ШАТУН' : '02   /   КУЛИСА'}>
      <g transform={transform}>
        <g id="crank-drive"><AnatomyCrank pose={pose} /></g>
      </g>
      <DetailLens inset={inset} clipPath="url(#crank-detail)">
        <use href="#crank-drive" />
      </DetailLens>
    </StudyFrame>
  );
}

export function CrankStudy() {
  return <CrankFrame frame={useCurrentFrame()} />;
}
