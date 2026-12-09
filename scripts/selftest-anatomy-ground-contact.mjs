import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
const {prepareGroundContact, sampleGroundContact} = await tsImport('../src/lib/anatomy-ground-contact.ts', import.meta.url);
const {stand, solve, solePoints} = await tsImport('../src/lib/rig.ts', import.meta.url);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const st = (x, y, a, b, yaw = 0) => ({xy: [x, y], t: [a, b], yaw});
const flat = {floorZ: 0, stances: {L: [st(0, 5, 0, 3)], R: [st(0, -5, 0, 1), st(7, -5, 2, 3)]}};
const stair = {...flat, swingPitch: -0.26, treads: [{min: [11, -18], max: [37, 0], z: 5}],
  stances: {...flat.stances, R: [st(0, -5, 0, 1), st(17, -5, 2, 3)]}};
const base = (t) => stand([0.6 + 4 * (t / 3), 0, -3]);
const ok = (result) => {assert.equal(result.ok, true, result.reason); return result;};
const floor = (plan, x, y) => Math.max(plan.floorZ, ...(plan.treads ?? []).filter(({min, max}) =>
  x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1]).map((r) => r.z));
for (const input of [flat, stair]) {
  const {plan} = ok(prepareGroundContact(input));
  const get = (t) => ok(sampleGroundContact(plan, base(t), t));
  let prev;
  for (let frame = 0; frame <= 180; frame++) {
    const t = frame / 60;
    const s = get(t);
    const rig = solve(s.pose);
    for (const side of ['L', 'R']) {
      const foot = s.feet[side];
      const {heel, ball, tip} = solePoints(rig.ankle[side], foot.yaw, foot.pitch);
      const points = [heel, ball, tip];
      for (let segment = 0; segment < 2; segment++) {
        for (let k = 0; k <= 32; k++) {
          const a = points[segment], b = points[segment + 1];
          const [x, y, z] = a.map((n, i) => n + (b[i] - n) * k / 32);
          assert(z + 1e-4 >= floor(input, x, y), `sole clipped at ${t}`);
          if (foot.locked) assert(near(z, floor(input, x, y), 1e-4), 'locked sole must touch');
          if (side === 'R' && t >= 1.25 && t <= 1.75)
            assert(z - floor(input, x, y) >= (input.swingClearance ?? 1.5) - 1e-4, 'swing clearance');
        }
      }
      if (foot.locked && prev?.feet[side].locked) assert.deepEqual(foot.ankle, prev.feet[side].ankle, 'no stance slide');
    }
    assert(Math.hypot(...s.rootOffset.slice(0, 2)) <= 5 + 1e-6);
    assert(Math.abs(s.pose.lean - base(t).lean) <= 0.16 + 1e-6);
    assert(near(s.supportWeights.L + s.supportWeights.R, 1));
    if (t > 1 && t < 2) assert.deepEqual(s.supportWeights, {L: 1, R: 0});
    prev = s;
  }
  assert.equal(get(1).feet.R.locked, true);
  assert.equal(get(1.001).feet.R.locked, false);
  assert.equal(get(2).feet.R.locked, true);
  for (const boundary of [1, 2]) {
    const s = get(boundary);
    for (const t of [boundary - 1e-6, boundary + 1e-6]) {
      const d = get(t);
      assert(Math.hypot(...s.feet.R.ankle.map((x, i) => x - d.feet.R.ankle[i])) < 1e-4);
      assert(Math.hypot(...s.pose.root.map((x, i) => x - d.pose.root[i])) < 1e-4);
    }
  }
  const repeated = get(1.54);
  get(2.999); get(0.001); get(2.5);
  assert.deepEqual(get(1.54), repeated, 'out-of-order sample determinism');
  assert.match(sampleGroundContact(plan, base(0), -0.01).reason, /range/);
  assert.match(sampleGroundContact(plan, stand([120, 0, 0]), 0.2).reason, /reach/);
}
const {plan: steps} = ok(prepareGroundContact(stair));
const pitched = ok(sampleGroundContact(steps, base(1.5), 1.5));
assert(near(pitched.feet.R.pitch, -0.26), 'peak pitch preserved');
assert(near(ok(sampleGroundContact(steps, base(2.5), 2.5)).feet.R.ankle[2], 9));
assert.match(prepareGroundContact({...flat, treads: [{min: [2, -15], max: [8, 15], z: 4}]}).reason, /edge/);
assert.match(prepareGroundContact({...flat, stances: {...flat.stances, L: [st(0, 5, 0, 1.2), st(1, 5, 2.1, 3)]}}).reason, /overlapping/);
assert.match(prepareGroundContact({...flat, stances: {...flat.stances, L: [st(0, 5, 0, 2), st(1, 5, 2.5, 3)]}}).reason, /touching/);
assert.match(prepareGroundContact({...flat, swingPitch: 0.8}).reason, /settings/);
const high = ok(prepareGroundContact({...stair, treads: [{min: [11, -18], max: [37, 0], z: 75}]}));
assert.match(sampleGroundContact(high.plan, base(1.5), 1.5).reason, /swing outside rig reach/);
console.log('Anatomy ground contact OK: flat, pitched stair swing, landing, support transfer, deterministic seek, invalid contacts and reach');
