import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {actionEvidence} from '../../scripts/lib/action-evidence.mjs';

const file=process.argv[2];
if(!file)throw Error('pass the exact AnatomySignalStudy MP4');
const events=[['left',171,262],['right',276,706]].map(([id,f,x])=>({
 id,frame:60,resultFrame:f,evidenceBox:[x-120,1070,x+120,1270],
 change:{focus:{part:id},visibleThrough:f+18},
 resultWitness:{part:id,box:[x-72,1112,x-24,1160],direction:'lighter',notBefore:f}
}));
const scene={id:'signal',from:0,durationInFrames:480};
const review=actionEvidence(scene,{events,referenceBeats:events.map(e=>({kind:'change',event:e.id}))},true);
const child=spawn('ffmpeg',['-v','error','-i',file,'-vf','scale=90:160:flags=area,format=gray','-fps_mode','passthrough','-f','rawvideo','-'],{stdio:['ignore','pipe','inherit']});
const done=once(child,'close');let rest=Buffer.alloc(0),frame=0;
for await(const chunk of child.stdout){
 const buf=Buffer.concat([rest,chunk]);let i=0;
 for(;i+14400<=buf.length;i+=14400)review.add(frame++,buf.subarray(i,i+14400));
 rest=buf.subarray(i);
}
assert.equal((await done)[0],0);assert.equal(rest.length,0);assert.equal(frame,480);
console.log(JSON.stringify(review.results,null,2));
assert.equal(review.results.length,2);
assert.ok(review.results.every(r=>!r.problem));
