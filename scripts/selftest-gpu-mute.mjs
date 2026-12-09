import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';

const world=await tsImport('../src/samples/gpu-feature/FrameWorld.tsx', import.meta.url);
const {COLORS}=await tsImport('../src/theme/tokens.ts',import.meta.url);
const {quietTransferOpacity}=await tsImport('../src/samples/gpu-feature/HardwareArt.tsx',import.meta.url);
assert.equal(world.sampleWorld(739,111,0),COLORS.accent);
assert.equal(world.sampleWorld(739,111,0,true),COLORS.fillDark,'decorative sun loses the active colour');
assert.ok(world.QUIET_CELLS.every(c=>c.color!==COLORS.accent&&c.next!==COLORS.accent),'no decorative accent in the flat rendered landscape or buffer');
assert.ok(world.QUIET_CELLS.every(c=>c.color===world.sampleWorld(c.x+world.DX/2,c.y+world.DY/2,0,true)&&
  c.next===world.sampleWorld(c.x+world.DX/2,c.y+world.DY/2,1,true)),'both samples match the neutral scene');
for(let i=0;i<324;i++){
  const {geometry,texture}=quietTransferOpacity(i/324);
  assert.ok(!(geometry>0&&texture>0),'data accents cannot compete in the same frame');
}
const w=await tsImport('../src/samples/gpu-feature/MuteStory.ts', import.meta.url);
assert.equal(w.MUTE_SECONDS,49);
assert.equal(w.MUTE_BEATS[0].at,0);
assert.ok(w.MUTE_BEATS.every((beat,i)=>!i||beat.at>w.MUTE_BEATS[i-1].at));
assert.deepEqual(w.MUTE_BEATS.map(s=>s.id),['hook','command','memory','select','shade','parallel','buffer','output','next']);
assert.equal(w.PIXELS.length,9,'the one patch is a true nine-cell patch, not an arbitrary reticle');
assert.ok(w.PIXELS.every(c=>w.isOurCell(c.col,c.row)&&w.rasterCell(c.col,c.row)),'the selected pixels must be covered by the depicted triangle');
for(let i=0;i<w.MUTE_SECONDS*60;i++){
  const t=i/60;
  if(t>=4&&t<14.5) continue; // the physical card views carry the matching swatch, not the landscape.
  const r=w.patchProjection(t);
  assert.ok(r.x>=74&&r.y>=570&&r.x+r.w<=1006&&r.y+r.h<=1330,
    'tracked patch must remain visible after zoom and camera shift at frame '+i);
}
const before=w.patchProjection(21.3), after=w.patchProjection(25);
assert.deepEqual(before,after,'lighting must change the same unmoved pixels');
console.log('mute cut: actor identity, in-triangle samples, phone-safe continuous zoom and lighting locked to the same pixels');
