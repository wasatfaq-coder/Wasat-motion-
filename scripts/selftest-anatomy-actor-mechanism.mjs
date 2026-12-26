import assert from 'node:assert/strict';
import {require as tsRequire} from 'tsx/cjs/api';

const React = tsRequire('react', import.meta.url);
const {renderToStaticMarkup} = tsRequire('react-dom/server', import.meta.url);
const {
  actorMechanismConfig,
  actorMechanismState,
  buildActorMechanismAssembly,
  assertActorMechanismContract,
} = tsRequire('../src/lib/anatomy-actor-mechanism.ts', import.meta.url);
const {actorMechanismFrames, actorMechanismStudy, ActorMechanismFrame} = tsRequire(
  '../src/samples/craft/ActorMechanismStudy.tsx',
  import.meta.url,
);

assert.equal(actorMechanismFrames, actorMechanismConfig.frames, 'study frame count must match config');

// 1. Full 600-frame sweep + deterministic seek + causal contract.
const states = [];
for (let f = 0; f < actorMechanismFrames; f++) {
  const st = actorMechanismState(f);
  states.push(st);
  const view = actorMechanismStudy(f);
  assert.equal(view.frame, f);
  assert.equal(view.gateOpen, st.gateOpen, 'deterministic seek gateOpen');
  assert.equal(view.leverProgress, st.leverProgress, 'deterministic seek leverProgress');
}
assertActorMechanismContract(states);

// 2. Assembly geometry lint on key poses (approach, lever contact, signal transit, open gate crossing, end).
const lintFrames = [0, 115, 160, 210, 280, 380, actorMechanismFrames - 1];
for (const f of lintFrames) {
  const built = buildActorMechanismAssembly(states[f]);
  const issues = built.assembly.lint();
  assert.deepEqual(issues, [], `Assembly.lint() must be clean at frame ${f}, got: ${JSON.stringify(issues)}`);
  assert.ok(!built.svg.includes('NaN') && !built.svg.includes('Infinity'), `valid assembly SVG at frame ${f}`);
}

// 3. Negative tests: every physical & causal violation must throw.
assert.throws(
  () =>
    assertActorMechanismContract([
      {...states[40], leverProgress: 0.25},
      ...states.slice(41),
    ]),
  /Lever moved before hero reached console/,
  'must reject premature lever motion before hero arrives',
);

assert.throws(
  () =>
    assertActorMechanismContract(
      states.map((s) => (s.frame === 155 ? {...s, handContactDistance: 1.5} : s)),
    ),
  /Hand lost contact with lever knob/,
  'must reject detached hand during lever actuation',
);

const signalArrival = states[0].gateSignalArrival;
assert.throws(
  () =>
    assertActorMechanismContract(
      states.map((s) => (s.frame === signalArrival - 5 ? {...s, gateOpen: 0.3} : s)),
    ),
  /Gate opened before signal arrived/,
  'must reject gate opening before signal arrival',
);

assert.throws(
  () =>
    assertActorMechanismContract(
      states.map((s) =>
        s.frame === 120
          ? {
              ...s,
              peers: s.peers.map((p, i) => (i === 0 ? {...p, at: [p.at[0], 5.5, 0]} : p)),
            }
          : s,
      ),
    ),
  /Peer clipped toward closed barrier/,
  'must reject peer clipping through closed barrier',
);

assert.throws(
  () =>
    assertActorMechanismContract(
      states.map((s) => (s.frame === 50 ? {...s, hero: {...s.hero, at: [s.hero.at[0], s.hero.at[1], 1.2]}} : s)),
    ),
  /Figure left ground plane/,
  'must reject figure floating off ground plane',
);

assert.throws(() => actorMechanismState(-1), /Frame outside actor-mechanism study/);
assert.throws(() => actorMechanismState(actorMechanismFrames), /Frame outside actor-mechanism study/);

// 4. SSR verification of ActorMechanismFrame.
for (const f of [0, 160, 220, 360, actorMechanismFrames - 1]) {
  const html = renderToStaticMarkup(React.createElement(ActorMechanismFrame, {frame: f}));
  assert.ok(!html.includes('NaN') && !html.includes('Infinity'), `invalid rendered SVG at frame ${f}`);
  assert.ok(html.includes('Пульт'), `console callout present at frame ${f}`);
  const expectedGateText = states[f].peersAllowedToCross ? 'Открыто' : 'Закрыто';
  assert.ok(html.includes(expectedGateText), `gate status text "${expectedGateText}" present at frame ${f}`);
}

console.log(
  `anatomy actor-mechanism selftest ok: ${actorMechanismFrames} frames, signal@${signalArrival}, ${lintFrames.length} assembly lints, 5 negative tests`,
);
