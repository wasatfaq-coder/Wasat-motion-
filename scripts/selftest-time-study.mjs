import assert from 'node:assert/strict';
import {tsImport} from 'tsx/esm/api';
const {timeFrames,timeCuts,timePose}=await tsImport('../src/samples/craft/TimeScore.ts',import.meta.url);
assert.deepEqual(timeCuts,[1026,1380,1740,2220,2580,2940]);
assert.equal(timeFrames,2940);
for (const f of [-1,.5,2940,NaN]) assert.throws(()=>timePose(f),/Outside/);
for (const [i,end] of timeCuts.entries()) {
  const start=timeCuts[i-1]??0;
  assert.equal(timePose(start).local,0);
  for(let f=end-1;f>=start;f--){
    const p=timePose(f);
    assert.deepEqual(p,timePose(f));
    assert.equal(p.scene,i);
    if(i===1&&p.tray>0) assert.equal(p.hatch,1,'bread cannot pass through a closed shutter');
    if(i===1&&p.mark>0) assert.equal(p.tray,1,'show the tray before highlighting the memory');
    if(i===2&&p.compare[0]>0) assert.equal(p.turn,1,'age markers must wait for the page to turn');
    if(i===3) {
      assert.equal(p.years.length,10);
      assert.equal(p.surveyPeriod,f<1920?'year':'decade');
      if(p.surveyPeriod==='year') assert.ok(p.years.every(v=>v===0)&&p.span===0,'no decade graphic under the one-year answer');
      if(f>1920) assert.ok(p.years[0]>0);
      assert.ok(p.years.every((v,n)=>v>=0&&v<=1&&(!n||p.years[n-1]>=v)));
      if(p.span===1) assert.ok(p.years.every(v=>v===1));
    }
    if(i===4) {
      assert.ok(Math.abs(p.minuteAngle-12*p.hourAngle)<1e-8);
      assert.ok(p.jobs.every((v,j)=>!j||v===0||p.jobs[j-1]===1));
    }
    if(i===5&&p.ribbon>0) assert.equal(p.photo,1,'photo first, bookmark second');
    if(i===5&&p.underline>0) assert.equal(p.ribbon,1);
  }
}
assert.equal(timePose(1379).mark,1);
assert.deepEqual(timePose(1739).compare,[1,1]);
assert.equal(timePose(2219).span,1);
assert.deepEqual(timePose(2579).jobs,[1,1,1,1]);
assert.equal(timePose(2939).underline,1);
console.log('Time study: 2,940 deterministic frames, timed reveals and linked clock hands passed.');
