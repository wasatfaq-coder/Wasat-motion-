import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {inspectProductionPilot} from './check-production-pilot.mjs';
import {pilotScene,pilotSourceFingerprint,productionPilotProblems} from './lib/production-pilot.mjs';

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-pilot-'));
const write=(name,data)=>fs.writeFileSync(path.join(tmp,name),JSON.stringify(data));
const working={version:2,scenes:[{id:'press',action:{what:'The lever moves the guide'},result:'The sheet comes out past the guide'}]};
const script={audioMode:'voiced',scenes:[{id:'press',fragments:[{tts:'Сложное слово совпадает с движением бумаги.'}]}]};
const register={scenes:{press:{mode:'mechanism',mechanism:'press'}}};
const slug='test-pilot',scene='press';
const file=path.join(tmp,'pilot.mp4'), frozen=path.join(tmp,'frozen.mp4'), silentAudio=path.join(tmp,'silence.mp4');
const receipt=path.join(tmp,'observations.json');
const run=(bin,args)=>execFileSync(bin,args,{stdio:'pipe',timeout:120_000});
function clip(target,video,audio) {
  run('ffmpeg',['-hide_banner','-v','error','-y','-threads','2','-f','lavfi','-i',video,
    ...(audio?['-f','lavfi','-i',audio]:[]),'-t','4','-c:v','libx264','-threads','1','-pix_fmt','yuv420p',
    ...(audio?['-c:a','aac']:[]),target]);
}
try {
  for(const [name,data] of Object.entries({'production-scenes.json':working,'script.json':script,'visual-register.json':register})) write(name,data);
  const moving='testsrc2=s=360x640:r=30:d=4';
  // Test tone deliberately fixtures decoder/windows only; never treated as proof of speech.
  clip(file,moving,'sine=f=430:r=48000:d=4');
  const args={slug,content:tmp,file,receipt};
  const {identity,errors}=inspectProductionPilot({...args,scene,identityOnly:true});
  assert.deepEqual(errors,[]);
  assert.equal(identity.frames,120);
  const report={version:1,scene,...identity,hardestBecause:'The single contact drives the whole argument',
    witness:{before:{frame:5,observed:'The strip is still behind the guide'},
      action:{frame:38,observed:'The guide touches the leading edge'},
      result:{frame:80,observed:'The strip becomes visible past the guide'}},
    muteResult:'The sheet then advances out of the guide',mobileReadability:'Heading and red tip both distinguishable at 360',
    seamCheck:'No alpha flashes when the support goes behind the plate',
    annotationCheck:'The line points to the still connected guide and leaves with it',
    geometry:{kind:'assembly',parts:[{id:'shaft',size:3.2,unit:'cm',mount:'Fits into the same guide bearing'},{id:'guide',size:61,unit:'cm',mount:'Fastened to the lower support'}],
      sweep:{method:'Native swept model, measured on the actual projection',movingAgainst:'Lever against right support',from:5,through:80,checkedFrames:76,intersections:0,minimumClearance:0.14,unit:'cm'}},
    voice:{hardPhrase:'Сложное слово',from:20,through:50,visibleFrame:38,observed:'The guide contacts the sheet as the phrase is heard'},
    timing:{actualRenderSeconds:11,environment:'Local software render on an 8-core CPU',measuredCommand:'Recorded node pilot renderer invocation',estimateMinutes:{render:[10,30],revisions:[0,20],review:[6,10]}},findings:[],
  };
  write('observations.json',report);
  const cli=spawnSync(process.execPath,['scripts/check-production-pilot.mjs','--topic',slug,'--content',tmp,'--file',file,'--observations',receipt],{encoding:'utf8'});
  assert.equal(cli.status,0,cli.stderr);
  assert.match(cli.stdout,/full animatic and release checks still apply/);
  const p=pilotScene({slug,working,script,register,id:scene});
  const evidence={width:360,height:640,frames:120,fps:30,audioStreams:1,sha256:identity.sha256};
  const reject = (change,pattern) => {
    const next=structuredClone(report); change(next);
    assert.match(productionPilotProblems(p,next,evidence).join('\n'),pattern);
  };
  reject(x=>x.geometry.sweep.intersections=1,/zero unintended/);
  reject(x=>{x.geometry.sweep.from=9;x.geometry.sweep.checkedFrames=72;},/each frame/);
  reject(x=>x.geometry={kind:'graphic',noMechanismReason:'Pretend that a moving mechanism is just an image'},/need measured assembly/);
  reject(x=>x.voice.hardPhrase='Случайная чужая реплика',/verbatim/);
  reject(x=>x.voice.visibleFrame=100,/verbatim/);
  reject(x=>delete x.timing.estimateMinutes.review,/separate plausible/);
  reject(x=>x.timing.actualRenderSeconds=0,/measured render/);
  reject(x=>x.findings=[{finding:'Arrow floats in air',resolution:'Plan to fix later',status:'open'}],/consolidate/);
  reject(x=>x.sha256='b'.repeat(64),/exact decoded/);
  reject(x=>x.witness.action.frame=x.witness.result.frame,/ordered pilot/);
  const changed=structuredClone(p); changed.scene.result='A different visible ending';
  assert.notEqual(pilotSourceFingerprint(changed),identity.sourceSha256);
  const plan=pilotScene({slug,working,script,register,id:scene});
  for (const edit of [{mechanism:'other'},{geometryVersion:2},{model:'new.parts.ts'}]) {
    assert.notEqual(pilotSourceFingerprint({...plan,...edit}),identity.sourceSha256);
  }
  assert.match(productionPilotProblems(changed,report,evidence).join(),/changed since/);
  assert.match(productionPilotProblems(p,report,{...evidence,width:640}).join(),/360×640/);
  clip(frozen,'color=c=gray:s=360x640:r=30:d=4','sine=f=430:r=48000:d=4');
  write('observations.json',{...report,sha256:inspectProductionPilot({...args,file:frozen,scene,identityOnly:true}).identity.sha256});
  assert.match(inspectProductionPilot({...args,file:frozen}).errors.join(),/same picture/);
  clip(silentAudio,moving,'anullsrc=r=48000:cl=mono');
  write('observations.json',{...report,sha256:inspectProductionPilot({...args,file:silentAudio,scene,identityOnly:true}).identity.sha256});
  assert.match(inspectProductionPilot({...args,file:silentAudio}).errors.join(),/decodes as silence/);
  const silent=pilotScene({slug,working,script:{audioMode:'silent'},register,id:scene});
  assert.deepEqual(productionPilotProblems(silent,{...report,sourceSha256:pilotSourceFingerprint(silent),voice:null},{...evidence,audioStreams:0}),[]);
  assert.match(productionPilotProblems(silent,report,evidence).join(),/must not.*audio track/);
  const master=fs.readFileSync('scripts/master.mjs','utf8');
  assert.match(master,/if\(referenceRegister\.productionPilot\?\.required===true\)[\s\S]*runGate\('hardest scene pilot'/);
  assert.ok(master.indexOf("runGate('hardest scene pilot'") < master.indexOf('render video (${COMP}'));
  assert.match(fs.readFileSync('scripts/new-topic.mjs','utf8'),/productionPilot: \{required: true, version: 1\}/);
  console.log('Production pilot: pass via real CLI; catches stale receipts, missing speech, frozen images, skipped motion, collisions, and unmeasured time.');
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
