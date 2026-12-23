// Regression for an opaque camera background hiding both routes.
// Inspect the actual phone-size image, independently of the camera helper.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const file=process.argv[2];
if(!file) throw Error('Pass the AnatomyMajorityStudy MP4');
const moments=[20,534,620,930,980,1290];
const chosen=[-1,0,-1,0,-1,1];
const select=moments.map(f=>'eq(n,'+f+')').join('+');
const pixels=execFileSync('ffmpeg',['-v','error','-i',file,'-vf',
 "select='"+select+"',scale=360:640:flags=area,format=gray",'-fps_mode','passthrough',
 '-f','rawvideo','-'],{maxBuffer:2e6});
assert.equal(pixels.length,moments.length*360*640);
for(const [i,f] of moments.entries()){
 const counts=[[70,370],[148,416]].map(([x,y])=>{
  let ink=0;
  for(let dy=-9;dy<10;dy++)for(let dx=-23;dx<23;dx++)
   if(pixels[(640*i+y+dy)*360+x+dx]<125)ink++;
  return ink;
 });
 console.log(f,counts);
 for(const [path,n] of counts.entries()){
  assert.ok(n>45,'Missing route label at frame '+f);
  assert.equal(n>450,chosen[i]===path,'Unexpected route selection at frame '+f);
 }
}
