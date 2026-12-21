import {useCurrentFrame} from 'remotion';
import {StudyFrame, studyView} from './StudyFrame';
import {AnatomyCrank} from '../../components/AnatomyCrank';
import {crank as D, crankPose} from '../../lib/anatomy-crank';
import {FORMAT} from '../../theme/format';

const turn = FORMAT.fps * 3;
export const crankFrames = turn * 4;
const copy = [
  ['Как едет ползун?', 'Колесо вращается. Ползун идёт по прямой.'],
  ['Шатун качается', 'Внизу шарнир идёт по кругу, вверху прямо.'],
  ['Сухарь скользит в пазу', 'Кулиса движется только вверх и вниз.'],
  ['За один оборот два хода', 'Ползун опускается и возвращается.'],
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
  const view = studyView(329, 20, 972, 0.93 + 0.07 * close);
  const focus = view.focus - close * 5 * Math.cos(pose.angle);
  return {chapter, pose, ...view, focus};
}
export function CrankStudy() {
  const {chapter, pose, x, y, scale, focus} = crankStudy(useCurrentFrame());
  const [title, note] = copy[chapter];
  return (
    <StudyFrame title={title} note={note} label={chapter < 2 ? '01   /   ШАТУН' : '02   /   КУЛИСА'}>
      <g transform={`translate(${x} ${y}) scale(${scale}) translate(${-D.axisX} ${-focus})`}>
        <AnatomyCrank pose={pose} />
      </g>
    </StudyFrame>
  );
}
