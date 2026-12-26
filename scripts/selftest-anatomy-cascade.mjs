import assert from 'node:assert/strict';
import {require as tsRequire} from 'tsx/cjs/api';

const React = tsRequire('react', import.meta.url);
const {renderToStaticMarkup} = tsRequire('react-dom/server', import.meta.url);
const {cascadeConfig, cascadePose, assertCascadeCausality} = tsRequire('../src/lib/anatomy-cascade.ts', import.meta.url);
const {checkLinearDrive, linearDrive} = tsRequire('../src/lib/anatomy-linear-drive.ts', import.meta.url);
const {cascadeFrames, cascadeStudy, CascadeFrame} = tsRequire('../src/samples/craft/CascadeStudy.tsx', import.meta.url);

assert.equal(cascadeFrames, cascadeConfig.frames, 'study frame count must match config');

// 1. Full timeline sweep + deterministic seek + strict causality.
const poses = [];
for (let f = 0; f < cascadeFrames; f++) {
  const pose = cascadePose(f);
  poses.push(pose);
  const frameView = cascadeStudy(f);
  assert.equal(frameView.frame, f);
  assert.equal(frameView.fraction, pose.fraction, 'deterministic seek fraction');
  assert.equal(frameView.clampBottom, pose.clampBottom, 'deterministic seek clampBottom');
}
assertCascadeCausality(poses);

// Verify signal arrival precedes drive and drive precedes delayed interlock.
const firstPose = poses[0];
assert.ok(firstPose.driveArrival > 30, 'drive signal must travel before arrival');
assert.ok(firstPose.interlockArrival > firstPose.driveArrival + 90, 'interlock must arrive after configured delay');
assert.equal(poses[firstPose.driveArrival - 1].fraction, 0, 'drive stationary before signal arrival');
assert.ok(poses[firstPose.driveArrival + 12].fraction > 0, 'drive advances after signal arrival');
assert.equal(poses[firstPose.interlockArrival - 1].interlockEngaged, false, 'interlock idle before branch arrival');
assert.equal(poses[firstPose.interlockArrival].interlockEngaged, true, 'interlock engages upon branch arrival');

// 2. Negative tests: causality violations and shifted link geometry must be rejected.
assert.throws(
  () =>
    assertCascadeCausality([
      {...poses[firstPose.driveArrival - 5], fraction: 0.2, seats: linearDrive(cascadeConfig.rig, 0.2)},
      ...poses.slice(firstPose.driveArrival),
    ]),
  /Premature actuator stroke/,
  'must reject premature actuator stroke before signal arrival',
);

assert.throws(
  () =>
    assertCascadeCausality([
      ...poses.slice(0, firstPose.interlockArrival - 2),
      {...poses[firstPose.interlockArrival - 2], interlockEngaged: true},
      ...poses.slice(firstPose.interlockArrival - 1),
    ]),
  /Premature interlock/,
  'must reject premature interlock before delayed branch arrival',
);

assert.throws(
  () =>
    assertCascadeCausality([
      {...poses[0], clamped: true},
      ...poses.slice(1),
    ]),
  /Claimed clamp contact/,
  'must reject claimed clamp contact when clamp is not seated on stop',
);

const midPose = poses[250];
const brokenSeats = midPose.seats.map((s, idx) => (idx === 2 ? {...s, top: s.top + 3.5} : s));
assert.throws(
  () => checkLinearDrive(cascadeConfig.rig, brokenSeats, midPose.fraction),
  /Detached or deformed link/i,
  'must reject broken linear-drive link seating',
);

assert.throws(() => cascadePose(-1), /Frame outside cascade study/);
assert.throws(() => cascadePose(cascadeFrames), /Frame outside cascade study/);

// 3. SSR verification of CascadeFrame across all chapters.
const probeFrames = [0, 50, firstPose.driveArrival + 10, 250, 350, cascadeFrames - 1];
for (const f of probeFrames) {
  const html = renderToStaticMarkup(React.createElement(CascadeFrame, {frame: f}));
  assert.ok(!html.includes('NaN') && !html.includes('Infinity'), `invalid SVG numbers at frame ${f}`);
  const pose = poses[f];
  const hasLensUse = html.includes('href="#cascade-unit"');
  if (pose.lensProgress > 0.02) {
    assert.ok(hasLensUse, `DetailLens must reference #cascade-unit when open at frame ${f}`);
  } else {
    assert.ok(!hasLensUse, `DetailLens must be absent when closed at frame ${f}`);
  }
  const hasStamp = html.includes('data-cascade="stamp"');
  if (pose.stampDepth > 0) {
    assert.ok(hasStamp, `coral stamp mark must appear after clamp contact at frame ${f}`);
  } else {
    assert.ok(!hasStamp, `coral stamp mark must not appear before contact at frame ${f}`);
  }
}

console.log(
  `anatomy cascade selftest ok: ${cascadeFrames} frames, drive@${firstPose.driveArrival}, interlock@${firstPose.interlockArrival}, 4 negative tests`,
);
