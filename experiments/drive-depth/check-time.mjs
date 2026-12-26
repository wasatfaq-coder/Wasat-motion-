import {execFileSync,spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {once} from 'node:events';

const file=process.argv[2];
if(!file)throw Error('Pass the exact AnatomyTimeStudy MP4');
const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0',
  '-show_entries','stream=width,height,r_frame_rate,avg_frame_rate,duration','-of','json',file], {encoding:'utf8'})).streams[0];
assert.ok(meta.width*16===meta.height*9 && meta.width>=360);
for(const ratio of [meta.r_frame_rate,meta.avg_frame_rate]){
  const [a,b]=ratio.split('/').map(Number);
  assert.equal(a/b,60);
}
assert.ok(Math.abs(+meta.duration-49)<1/60);
const ff=spawn('ffmpeg',['-v','error','-xerror','-i',file,'-vf','scale=360:640:flags=area,format=rgb24',
  '-fps_mode','passthrough','-f','rawvideo','-'],{stdio:['ignore','pipe','inherit']});
const done=once(ff,'close'), stride=360*640*3;
let tail=Buffer.alloc(0),frame=0,leastInk=Infinity,maxDrift=0,clocks=0;
const blank=[],drift=[];
// Exclude the title, chapter marker, captions and timers. A caption cannot
// hide an empty drawing at a cut. This threshold is specific to the study.
function inspect(buf,f){
  let ink=0;
  for(let y=176;y<474;y++)for(let x=22;x<302;x++){
    const i=3*(360*y+x);
    if(buf[i]+2*buf[i+1]+buf[i+2]<580)ink++;
  }
  leastInk=Math.min(leastInk,ink);
  if(ink<400)blank.push(f);
  if(f<2220 || f>=2580)return;
  // Check both actual coral minute hands relative to their physical pivots,
  // not just equality of two inputs to the component.
  clocks++;
  const angle=(f-2220)*48/60*Math.PI/180;
  for(const cx of [90,231]){
    let count=0,xsum=0,ysum=0;
    for(let y=219;y<305;y++)for(let x=cx-43;x<cx+43;x++){
      const i=3*(360*y+x);
      const dx=x+.5-cx,dy=y+.5-785/3;
      if(dx*dx+dy*dy<100||buf[i]-buf[i+1]<65||buf[i]-buf[i+2]<60)continue;
      count++; xsum+=dx; ysum+=dy;
    }
    // Chroma subsampling changes the number of red pixels near the tip.
    // Test angular alignment separately from the arm's radial extent.
    const along=(xsum*Math.sin(angle)-ysum*Math.cos(angle))/count;
    const error=Math.abs((xsum*Math.cos(angle)+ysum*Math.sin(angle))/count);
    if(count<30 || along<18 || along>30 || error>1.5)drift.push(f);
    maxDrift=Math.max(maxDrift,error);
  }
}
for await(const data of ff.stdout){
  const buf=Buffer.concat([tail,data]);let i=0;
  for(;i+stride<=buf.length;i+=stride)inspect(buf.subarray(i,i+stride),frame++);
  tail=buf.subarray(i);
}
assert.equal((await done)[0],0);
assert.equal(tail.length,0);
assert.equal(frame,2940);
assert.equal(clocks,360);
console.log({frame,leastInk,clocks,maxDrift,blank:blank.length,drift:drift.length});
assert.equal(blank.length,0,'Missing drawing, first failing frame '+blank[0]);
assert.equal(drift.length,0,'Clock hand error, first failing frame '+drift[0]);
