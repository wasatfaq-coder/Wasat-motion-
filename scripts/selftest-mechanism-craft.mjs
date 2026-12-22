import './selftest-catalog-art.mjs';
import './selftest-anatomy-art.mjs';
import './selftest-switch.mjs';
import './selftest-drive-library.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';
import {craftGeometryProblems, craftProblems} from './lib/mechanism-craft.mjs';

const plan = JSON.parse(readFileSync(new URL('../src/samples/craft/dispatch.craft.json',import.meta.url), 'utf8'));
assert.deepEqual(craftProblems(plan, plan.claims), []);
const {DISPATCH, dispatchState, dispatchPoint, stateSweep} = await tsImport('../src/samples/craft/Dispatch.parts.ts', import.meta.url);
assert.ok(DISPATCH.parts >= 30);
assert.deepEqual(craftGeometryProblems(plan, DISPATCH, stateSweep), []);
assert.match(craftGeometryProblems(plan, DISPATCH, {}).join('; '), /export stateSweep/);
const missingSolid = structuredClone(plan);
missingSolid.parts[0].ids = ['other-base'];
assert.match(craftGeometryProblems(missingSolid, DISPATCH, stateSweep).join('; '), /no 3D geometry/);
assert.deepEqual(DISPATCH.unsettled, []);
assert.deepEqual(dispatchPoint('tile-a', [0,0,0], dispatchState(1)), [75,0,0]);
assert.deepEqual(dispatchPoint('dock-a', [0,0,0],dispatchState(1)), [0,0,0]);
assert.ok(Object.values(dispatchState(.5)).every((x) => x > 0 && x < 1));
for (const [change, expects] of [
  [(p) => p.parts[1].mount = 'missing', /unknown mount/],
  [(p) => p.parts[1].ids.push('base'), /duplicate part/],
  [(p) => p.parts[0].mount = 'bed-a', /cyclic mounts/],
  [(p) => p.motion[0].vector = [0,0,0], /nonzero/],
  [(p) => p.motion[0].members.pop(), /does not follow/],
  [(p) => p.motion[0].guide = 'tile-a', /guide cannot move/],
  [(p) => p.motion[0].result = '', /visible action and result/],
  [(p) => p.claims = [], /no sourced card claim/],
]) {
  const broken = structuredClone(plan);
  change(broken);
  assert.match(craftProblems(broken, broken.claims).join('; '), expects);
}
console.log('mechanism craft: dispatch model, two parallel groups and 8 negative cases pass');

const {linearMechanism} = await tsImport('../src/lib/mechanism-craft.ts', import.meta.url);
for (const [edit, reason] of [
  [p => p.motion[0].members.pop(), /detached/],
  [p => p.motion[0].members.push('base'), /grounded/],
  [p => p.motion[1].members.push('tile-a'), /duplicated/],
  [p => p.motion[0].vector.fill(0), /vector/],
  [p => p.motion[1].id = p.motion[0].id, /group/],
  [p => p.parts[0].ids.push('bed-a'), /Duplicate part/],
]) {
  const broken = structuredClone(plan);
  edit(broken);
  assert.throws(() => linearMechanism(broken), reason);
}
assert.throws(() => dispatchPoint('tile-a', [0,0,0], {'lane-a': NaN}), /Invalid travel share/);
