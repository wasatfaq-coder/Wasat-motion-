import {useCurrentFrame} from 'remotion';
import {AnatomyExplanation, EXPLANATION_FIELD} from '../../components/AnatomyExplanation';
import {AnatomyPress} from '../../components/AnatomyPress';
import {compileExplanationScore} from '../../lib/anatomy-explanation-score';
import {FORMAT} from '../../theme/format';

// Studio study only. Replace the mechanism and question with the topic's own claim.
// A fixed contact area survives every camera change.
const bed = {part: 'bed', box: [313, 457, 487, 538] as const};
export const score = compileExplanationScore({
  fps: FORMAT.fps,
  viewport: EXPLANATION_FIELD,
  initial: {feed: 0, down: 0, lift: 0, exit: 0},
  beats: [
    {
      id: 'feed',
      until: 2,
      caption: ['Куда идёт лист?'],
      view: {field: [-60, -80, 952, 712], visible: [bed, {part: 'paper', box: [-12, 468, 535, 535]}]},
      visibleResult: ['paper'],
      changes: [{channel: 'feed', to: 1, timing: {start: 0.08, end: 1.55}}],
    },
    {
      id: 'stamp',
      until: 4,
      caption: ['Штамп опускается'],
      handoff: {kind: 'follow', part: 'bed', seconds: 0.55},
      view: {field: [168, -52, 672, 590], visible: [bed, {part: 'die', box: [310, 26, 490, 516]}]},
      visibleResult: ['die', 'bed'],
      evidenceLinks: [{actionPart: 'die', resultPart: 'bed'}],
      changes: [{channel: 'down', to: 1, timing: {start: 2.56, end: 3.58}}],
    },
    {
      id: 'uncover',
      until: 5.5,
      caption: ['Остаётся оттиск'],
      handoff: {kind: 'follow', part: 'bed', seconds: 0.15},
      view: {field: [168, -52, 672, 590], visible: [bed]},
      visibleResult: ['bed'],
      changes: [{channel: 'lift', to: 1, timing: {start: 4.15, end: 5.05}}],
    },
    {
      id: 'exit',
      until: 8,
      caption: ['Лист несёт оттиск'],
      handoff: {kind: 'follow', part: 'bed', seconds: 0.52},
      view: {field: [-60, -80, 952, 712], visible: [bed, {part: 'print', box: [351, 476, 723, 525]}]},
      visibleResult: ['print'],
      changes: [{channel: 'exit', to: 1, timing: {start: 6.03, end: 7.46}}],
    },
  ],
});
export const studyFrames = score.totalFrames;
export function ActionStudy() {
  const sample = score.sample(useCurrentFrame());
  const {feed, down, lift, exit} = sample.state;
  return (
    <AnatomyExplanation sample={sample} kicker="ПРОБА ДВИЖЕНИЯ">
      <AnatomyPress state={{feed, down, lift, exit}} />
    </AnatomyExplanation>
  );
}
