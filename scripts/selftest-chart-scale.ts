import assert from 'node:assert/strict';
import {chartScale} from '../src/lib/chart-scale';

const mixed = chartScale([-4, 0, 4], 0, 200, 0);
assert.deepEqual([-4, 0, 4].map(mixed), [200, 100, 0]);
assert.deepEqual([-2, 0].map(chartScale([-2], 0, 200, 0)), [200, 0]);
assert.equal(chartScale([0, 0], 0, 200, 0)(0), 200);
assert.equal(chartScale([5], 10, 200, 0)(5), 100);
assert.throws(() => chartScale([NaN], 0, 200, 0), /finite/);
