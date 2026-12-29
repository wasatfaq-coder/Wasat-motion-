import assert from 'node:assert/strict';

/** The reveal is intentionally cyclic: the closed shell is restored in the
 * last frame. Require distinct visual states during four authored phases,
 * then independently repeat every checkpoint including the restored frame. */
export function seekProofSchedule(id, durationInFrames) {
  assert.ok(Number.isInteger(durationInFrames) && durationInFrames > 2);
  if (id === 'SpatialRevealMute' || id === 'SpatialRevealSvgMute') {
    assert.equal(durationInFrames, 840, 'Update authored reveal phase checkpoints when the timeline changes');
    const distinct = [0, 240, 420, 540];
    return {distinct, frames: [...distinct, 839, 420, 0, 839, 540, 240]};
  }
  const midpoint = Math.floor(durationInFrames / 2);
  const end = durationInFrames - 1;
  return {distinct: [0, midpoint, end], frames: [0, midpoint, end, 0, midpoint]};
}

export function assertDistinctSeekStates(id, hashes, distinct) {
  const values = distinct.map(frame => {
    const value = hashes.get(frame);
    assert.ok(value?.hash, id + ' is missing distinct state evidence for frame ' + frame);
    return value.hash;
  });
  assert.equal(new Set(values).size, distinct.length, id + ' did not change across required distinct phases');
}
