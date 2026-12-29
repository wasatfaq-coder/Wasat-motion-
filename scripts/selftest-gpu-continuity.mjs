import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
const w=await tsImport('../src/samples/gpu-feature/FrameWorld.tsx',import.meta.url);
assert.equal(w.CELLS.length, w.COLS*w.ROWS);
assert.deepEqual(w.FOCUS.map(x=>x.id),['А','Б']);
const sets=w.FOCUS.map(f=>w.CELLS.filter(c=>w.patchCell(c.col,c.row,f)));
assert.ok(sets.every((s,i)=>s.length===w.FOCUS[i].n**2));
assert.ok(sets[0].every(c=>!sets[1].some(other=>other.i===c.i)));
for(const c of w.CELLS){
  assert.equal(c.color,w.sampleWorld(c.x+w.DX/2,c.y+w.DY/2));
  assert.equal(c.next,w.sampleWorld(c.x+w.DX/2,c.y+w.DY/2,1));
}
assert.ok(sets.every(s=>s.filter(c=>w.inside(c.x+w.DX/2,c.y+w.DY/2,w.MOUNTAIN[3].p)).length>=5), 'A and B trace two sides of the same mountain');
assert.notDeepEqual(sets[0].map(c=>c.color),sets[1].map(c=>c.color));
assert.ok(w.CELLS.filter(c=>c.color!==c.next).length>20);
// The shared GPU modules moved out of the samples. Keep their compatibility
// entry points usable through the same isolated loader as all production tests.
// A wildcard re-export regressed on Node 22/24 with tsx's namespaced imports.
const names = (module) => Object.keys(module).filter(key => key !== 'default' && key !== 'module.exports').sort();
for (const part of ['FrameWorld', 'FrameArt', 'ContinuityArt']) {
  const compatibility = await tsImport(`../src/samples/gpu-feature/${part}.tsx`, import.meta.url);
  const shared = await tsImport(`../src/lib/gpu-frame/${part}.tsx`, import.meta.url);
  assert.ok(names(shared).length > 0);
  assert.deepEqual(names(compatibility), names(shared), `${part} compatibility exports drifted`);
  for (const key of names(shared)) assert.equal(typeof compatibility[key], typeof shared[key], `${part}.${key}`);
}
console.log('continuity: same scene sampler, full buffer, next-frame delta and GPU compatibility imports');
