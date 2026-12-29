import assert from 'node:assert/strict';
import {require as tsRequire} from 'tsx/cjs/api';

const React = tsRequire('react', import.meta.url);
const {renderToStaticMarkup} = tsRequire('react-dom/server', import.meta.url);
const {
  cutawayConfig,
  cutawayState,
  buildCutawayAssembly,
  cutawayFrameLayout,
  assertViewCutContinuity,
  assertReassemblyMatch,
} = tsRequire('../src/lib/anatomy-cutaway.ts', import.meta.url);
const {assertSpurEngagement} = tsRequire('../src/lib/anatomy-spur-gear.ts', import.meta.url);
const {lerpCam} = tsRequire('../src/lib/camera.tsx', import.meta.url);
const {blendCam} = tsRequire('../src/lib/motion.ts', import.meta.url);
const {detailView} = tsRequire('../src/lib/anatomy-art.ts', import.meta.url);
const {cutawayFrames, cutawayStudy, CutawayFrame} = tsRequire('../src/samples/craft/CutawayStudy.tsx', import.meta.url);

assert.equal(cutawayFrames, cutawayConfig.frames, 'study frame count must match config');

// 1. Full timeline sweep + deterministic seek + spur gear engagement across full rotation.
const states = [];
const gearPoses = [];
for (let f = 0; f < cutawayFrames; f++) {
  const st = cutawayState(f);
  states.push(st);
  if (f % 3 === 0) gearPoses.push(st.angles);
  const view = cutawayStudy(f);
  assert.equal(view.state.frame, f);
  assert.equal(view.state.azimuth, st.azimuth, 'deterministic seek azimuth');
  assert.equal(view.state.angles.output, st.angles.output, 'deterministic seek gear output angle');
}

const meshReport = assertSpurEngagement(
  cutawayConfig.driveGear,
  cutawayConfig.drivenGear,
  gearPoses,
  cutawayConfig.centerDistance,
);
assert.ok(meshReport.samples >= 200, 'verified engagement over full rotation');

// 2. View-cut continuity at 45° -> 60° and 60° -> 45°, plus prohibition of camera azimuth interpolation.
const beforeIn = cutawayFrameLayout(cutawayConfig.viewCutIn - 1);
const afterIn = cutawayFrameLayout(cutawayConfig.viewCutIn);
assertViewCutContinuity(beforeIn, afterIn);
assert.equal(beforeIn.state.azimuth, 45);
assert.equal(afterIn.state.azimuth, 60);

const beforeOut = cutawayFrameLayout(cutawayConfig.viewCutOut - 1);
const afterOut = cutawayFrameLayout(cutawayConfig.viewCutOut);
assertViewCutContinuity(beforeOut, afterOut);
assert.equal(beforeOut.state.azimuth, 60);
assert.equal(afterOut.state.azimuth, 45);

assert.throws(() => lerpCam(beforeIn.cam, afterIn.cam, 0.5), /projection/i, 'lerpCam must refuse cross-azimuth interpolation');
assert.throws(() => blendCam(beforeIn.cam, afterIn.cam, 0.5), /projection/i, 'blendCam must refuse cross-azimuth interpolation');

// 3. Exact reassembly check (start home seats == end home seats).
assertReassemblyMatch(states[0], states[cutawayFrames - 1]);

// 4. Assembly lint and section-hatch presence across assembled, cutaway, DetailLens, 60° cut, and reassembled frames.
const auditFrames = [0, 220, 340, cutawayConfig.viewCutIn - 1, cutawayConfig.viewCutIn, 540, cutawayConfig.viewCutOut, cutawayFrames - 1];
for (const f of auditFrames) {
  const st = states[f];
  const built = buildCutawayAssembly(st);
  const issues = built.assembly.lint();
  assert.deepEqual(issues, [], `Assembly.lint() must be clean at frame ${f}, got: ${JSON.stringify(issues)}`);
  assert.ok(!built.svg.includes('NaN') && !built.svg.includes('Infinity'), `valid assembly SVG at frame ${f}`);
  // The actual working member, not the tiny pin, owns the sole coral solid.
  // The full style-check additionally tests its decoded H.264 pixels at 360×640.
  const highlighted = built.assembly.R.items.filter(item => /\bdata-lit(?:=|\s|>)/.test(item.svg));
  assert.deepEqual(highlighted.map(item => item.name), ['cutaway.gear.out'], `driven gear is sole lit solid at frame ${f}`);
  if (st.seated) {
    assert.equal(built.extras.length, 0, `no section hatching when fully assembled at frame ${f}`);
  } else if (st.cutOpen > 0.05) {
    assert.ok(built.extras.some((e) => e.name === 'section.wall.left'), `left cutaway section hatch present at frame ${f}`);
    assert.ok(built.extras.some((e) => e.name === 'section.wall.right'), `right cutaway section hatch present at frame ${f}`);
  }
}

// 5. Negative tests: broken engagement, phase jump, unchanged azimuth, broken reassembly, out-of-bounds lens.
assert.throws(
  () =>
    assertSpurEngagement(
      cutawayConfig.driveGear,
      cutawayConfig.drivenGear,
      [{input: 0, output: 0}],
      cutawayConfig.centerDistance - 0.8,
    ),
  /unmeshed teeth/i,
  'must catch shifted gear center distance',
);

assert.throws(
  () =>
    assertViewCutContinuity(beforeIn, {
      ...afterIn,
      state: {...afterIn.state, turns: afterIn.state.turns + 0.08},
    }),
  /Mechanical phase jumped/,
  'must catch mechanical phase discontinuity across view cut',
);

assert.throws(
  () =>
    assertViewCutContinuity(beforeIn, {
      ...afterIn,
      state: {...afterIn.state, azimuth: beforeIn.state.azimuth},
    }),
  /did not change azimuth/,
  'must catch fake view cut with identical azimuth',
);

assert.throws(
  () =>
    assertReassemblyMatch(states[0], {
      ...states[cutawayFrames - 1],
      lidOffset: [0, 0, 1.5],
    }),
  /Lid did not return to home seat/,
  'must catch unseated lid after reassembly',
);

assert.throws(
  () => detailView(beforeIn.bounds, [9999, 9999], [0, 0], 52, 1),
  /outside/i,
  'detailView must reject anchor outside bounds',
);

assert.throws(() => cutawayState(-1), /Frame outside cutaway study/);
assert.throws(() => cutawayState(cutawayFrames), /Frame outside cutaway study/);

// 6. SSR verification of CutawayFrame across chapters and view angles.
for (const f of auditFrames) {
  const html = renderToStaticMarkup(React.createElement(CutawayFrame, {frame: f}));
  assert.ok(!html.includes('NaN') && !html.includes('Infinity'), `invalid rendered SVG at frame ${f}`);
  const st = states[f];
  const hasLensUse = html.includes('href="#cutaway-unit"');
  if (st.lensOpen > 0.02) {
    assert.ok(hasLensUse, `DetailLens must reference #cutaway-unit when open at frame ${f}`);
  } else {
    assert.ok(!hasLensUse, `DetailLens must be absent when closed at frame ${f}`);
  }
  const showCallout = st.cutOpen > 0.7 && st.lensOpen < 0.15;
  if (showCallout) {
    assert.ok(html.includes('data-cutaway-callout='), `callout anchor present at frame ${f}`);
  } else {
    assert.ok(!html.includes('data-cutaway-callout='), `callout anchor hidden at frame ${f}`);
  }
}

console.log(
  `anatomy cutaway selftest ok: ${cutawayFrames} frames, ${meshReport.samples} gear mesh poses (gap ${meshReport.closest.toFixed(4)}..${meshReport.widest.toFixed(4)}), 45<->60 view cuts, 5 negative tests`,
);
