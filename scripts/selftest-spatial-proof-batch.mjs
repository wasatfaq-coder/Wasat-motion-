import {seekProofSchedule,assertDistinctSeekStates} from './lib/spatial-seek-proof.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSpatialProofBatch} from './lib/spatial-proof-batch.mjs';
test('spatial proof collects independent failures and never grants incomplete evidence',async()=>{
  const seen=[];
  let phase='';
  const b=createSpatialProofBatch({getPhase:()=>phase,onFailure:f=>seen.push(f.phase)});
  phase='SVG exact seek 0';
  assert.equal(await b.attempt(phase,()=>{throw Error('RGB mismatch');}),undefined);
  phase='Three.js full-frame proof';
  assert.equal(await b.attempt(phase,async()=>840),840);
  phase='Canvas all-frame proof';
  assert.equal(await b.attempt(phase,async()=>{throw Error('missing frame');}),undefined);
  phase='Full HD diagnostic';
  assert.equal(await b.attempt(phase,()=>5),5);
  assert.deepEqual(seen,['SVG exact seek 0','Canvas all-frame proof']);
  assert.throws(()=>b.assertComplete(),/2 spatial proof failure/);
  const c=createSpatialProofBatch();
  assert.equal(await c.attempt('valid',()=>true),true);
  c.assertComplete();
});

test('cyclic spatial reveal repeats every phase and rejects a missing or frozen interior state',()=>{
  for (const id of ['SpatialRevealMute','SpatialRevealSvgMute']) {
    const {distinct,frames}=seekProofSchedule(id,840);
    assert.deepEqual(distinct,[0,240,420,540]);
    assert.deepEqual([...new Set(frames)],[0,240,420,540,839]);
    for (const frame of new Set(frames)) assert.equal(frames.filter(f=>f===frame).length,2);
    const hashes=new Map([[0,{hash:'closed'}],[240,{hash:'open'}],[420,{hash:'work'}],[540,{hash:'orbit'}],[839,{hash:'closed'}]]);
    assertDistinctSeekStates(id,hashes,distinct);
    hashes.set(540,{hash:'work'});
    assert.throws(()=>assertDistinctSeekStates(id,hashes,distinct),/did not change/);
    hashes.delete(240);
    assert.throws(()=>assertDistinctSeekStates(id,hashes,distinct),/missing distinct state evidence/);
    assert.throws(()=>seekProofSchedule(id,841),/Update authored reveal/);
  }
  const regular=seekProofSchedule('YokeDepth',180);
  assert.deepEqual(regular,{distinct:[0,90,179],frames:[0,90,179,0,90]});
});
