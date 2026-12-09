import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
const R=await tsImport('../src/lib/rig.ts',import.meta.url);
const {palmSurface,shoeSurface}=await tsImport('../src/lib/anatomy-hand-foot-shapes.ts',import.meta.url);
const {drawCharacter}=await tsImport('../src/lib/character.ts',import.meta.url);
const eps=1e-8;
const foot=shoeSurface(), f=R.FOOT;
assert.equal(foot.ball,f.heel+f.ball);
assert(Math.abs(foot.toe-(f.tip-f.ball))<eps);
assert.equal(Math.max(...foot.foreSole.map(([x])=>x)),foot.toe);
assert(Math.max(...foot.toeCap.map(([x])=>x))<foot.toe);
assert.equal(Math.min(...foot.sole.map(([x])=>x)),0);
assert.equal(Math.max(...foot.sole.map(([x])=>x)),foot.ball);
for (const pitch of [-.65,-.3,0,.2,.48]){
  // Heel contact for a toe-up pitch. Toe-down pitch rotates on the ball and rolls the toe flat.
  const yaw=.74, toe=Math.max(0,-pitch);
  const pts=R.solePoints(R.ankleFor([2,-6,5],yaw,pitch),yaw,pitch,toe);
  assert(Math.abs(Math.min(pts.heel[2],pts.ball[2],pts.tip[2])-5)<eps);
  assert(pts.heel[2]>=5-eps && pts.ball[2]>=5-eps && pts.tip[2]>=5-eps);
}
const base=R.stand([0,0,0]);
const open=R.solve({...base,fingersL:R.HAND_POSES.open,fingersR:R.HAND_POSES.open});
const hold=R.solve({...base,fingersL:R.HAND_POSES.hold,fingersR:R.HAND_POSES.hold});
for(const side of ['L','R']){
  const a=palmSurface(open.hand[side]), b=palmSurface(hold.hand[side]);
  assert(b.flex>a.flex,'thumb base must bend with solved thumb');
  assert.notDeepEqual(a.contour,b.contour);
  assert.notDeepEqual(a.padEnd,b.padEnd);
  for(const [surface,h] of [[a,open.hand[side]],[b,hold.hand[side]]]){
    const delta=R.sub(surface.padStart,h.wrist);
    assert(Math.abs(R.dot(delta,h.fwd)-.38)<eps,'pad start fixed in wrist-space');
    assert(Math.abs(Math.abs(R.dot(delta,h.side))-1.16)<eps);
  }
  assert(Math.min(...a.contour.map(([x])=>x))<0,'shell extends under wrist connection');
  assert(Math.max(...a.contour.map(([x])=>x))<7,'palm stops at knuckle row');
}
assert.equal(palmSurface(open.hand.L).thumbSign,-palmSurface(open.hand.R).thumbSign);
for(const azimuth of [24,55,126]){
  const drawn=drawCharacter(hold,{origin:[180,530],scale:5.2,azimuth,elevation:25});
  assert(!/NaN|Infinity/.test(drawn.svg));
  for (const name of ['shoeL','shoeR','handL','handR']){
    const item=drawn.items.find(i=>i.name===name);
    assert(item && item.shapes.length>=6,`Need actual audited volume in ${name}`);
  }
}
console.log('Anatomy hands/feet: mirrored flex contours, attached wrist, sole endpoints, projected audited volumes');
