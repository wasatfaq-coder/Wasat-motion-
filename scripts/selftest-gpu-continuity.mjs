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
console.log('continuity: same scene sampler for both patches, full buffer and next-frame delta');
