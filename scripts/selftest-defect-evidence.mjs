import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {captureDefectEvidence,defectLedgerProblems,verifyDefectLedger} from './lib/defect-evidence.mjs';

const tmp=await fs.mkdtemp(path.join(tmpdir(),'wasat-defect-evidence-'));
const cli=path.resolve('scripts/check-defect-evidence.mjs');
const notes=[{id:'Legacy-label-1',priority:'ignored',severity:'MAJOR',status:'fixed'}];
const make=(name,color)=>execFileSync('ffmpeg',['-hide_banner','-v','error','-f','lavfi','-i',
  'color=c='+color+':s=160x96:r=30:d=1','-c:v','libx264','-threads:v','1','-pix_fmt','yuv420p',path.join(tmp,name)],{stdio:'pipe'});
try {
  make('old.mp4','red');make('preview.mp4','blue');make('final.mp4','green');
  const capture=(file,nums=[8,9,10])=>captureDefectEvidence(path.join(tmp,file),nums);
  const a=await capture('old.mp4'),b=await capture('preview.mp4'),f=await capture('final.mp4');
  assert.equal(f.frames,30);
  assert.notEqual(f.witnesses[1].sha256,a.witnesses[1].sha256);
  const item=(capture,observed)=>({sha256:capture.sha256,witnesses:capture.witnesses,observed});
  const one={id:'label-detached',noteId:notes[0].id,priority:'P1',category:'annotation',status:'resolved',
    observation:'The label points into empty space at the cut.',fix:'Anchor label to the static mounting or hide it before the cut.',
    evidence:{
      original:{...item(a,'At the cut the label hangs without a mount.'),file:'old.mp4'},
      preview:{...item(b,'The label remains attached before and after the edit.'),file:'preview.mp4'},
      final:item(f,'The actual proposed export retains the same anchored relation.'),
    }};
  const ledger={version:1,finalSha256:f.sha256,maker:'Shot Producer',
    reviewer:{name:'Outside Reviewer',kind:'human',independent:true,watchedFullVideo:true},
    outcome:'findings',reviewNotes:'Observed the final cut from beginning to end.',findings:[one]};
  const test=(record=ledger,dev=notes)=>verifyDefectLedger({ledger:record,notes:dev,file:path.join(tmp,'final.mp4'),assetRoot:tmp});
  const changed=fn=>{const x=structuredClone(ledger);fn(x,x.findings[0]);return x;};
  const rejects=async (fn,regex,dev=notes)=>assert.match((await test(changed(fn),dev)).join('\n'),regex);
  assert.deepEqual(await test(),[]);
  await rejects((_,i)=>{i.status='open';},/unresolved.*blocks/);
  await rejects((_,i)=>{i.priority='P2';},/cannot lower the priority/);
  await rejects(x=>{x.reviewer.name=' shot  producer ';},/independent.*reviewer/);
  await rejects(x=>{x.reviewer.kind='automated';},/human or model reviewer/);
  assert.deepEqual(await test(changed(x=>{x.reviewer.kind='model';})),[]);
  await rejects(x=>{x.reviewer.watchedFullVideo=false;},/full-watch/);
  await rejects(x=>{x.finalSha256='f'.repeat(64); x.findings[0].evidence.final.sha256=x.finalSha256;},/exact final candidate/);
  await rejects((_,i)=>{i.evidence.preview.witnesses[1].sha256='f'.repeat(64);},/stale decoded frame 9/);
  await rejects((_,i)=>{i.evidence.preview.witnesses[1].frame=40;i.evidence.preview.witnesses[2].frame=41;},/out of bounds/);
  await rejects((_,i)=>{i.evidence.preview.witnesses[1].frame=8;},/three ordered/);
  await rejects((_,i)=>{i.evidence.preview.file='missing.mp4';},/ENOENT/);
  await rejects((_,i)=>{i.evidence.preview.file='../preview.mp4';},/relative .mp4 path/);
  await rejects((_,i)=>{i.evidence.preview.sha256=a.sha256;},/faulty evidence cannot/);
  await rejects((_,i)=>{i.evidence.preview={...i.evidence.final,file:'final.mp4'};},/unchanged-promotion/);
  const promoted=changed((_,i)=>{
    i.evidence.preview={...i.evidence.final,file:'final.mp4'};
    i.evidence.final.witnesses=i.evidence.final.witnesses.map(w=>({sha256:w.sha256,frame:w.frame}));
    i.evidence.final.sameAsPreviewReason='The separately reviewed visual proof was promoted byte-for-byte.';
  });
  assert.deepEqual(await test(promoted),[]);
  const move=await capture('preview.mp4',[12,13,14]);
  const retimed=changed((_,i)=>{i.evidence.preview={...item(move,'A later time after a longer introduction.'),file:'preview.mp4'};});
  assert.match((await test(retimed)).join(),/retime reason/);
  retimed.findings[0].evidence.preview.retimeReason='Four frames were inserted into the introduction.';
  assert.deepEqual(await test(retimed),[]);
  assert.match((await test(ledger,[{...notes[0],status:'open'}])).join(),/development note still blocks/);
  const none={...ledger,outcome:'no-findings',findings:[]};
  assert.deepEqual(await test(none,[]),[]);
  assert.match((await test(none)).join(),/must be included/);
  assert.match(defectLedgerProblems({...none,outcome:'findings'}).join(),/independent no-findings/);
  const defer={...ledger,findings:[{id:'polish',category:'geometry',priority:'P2',status:'deferred',
    observation:'This decorative bracket could be polished.',deferReason:'No impact on operation or understanding.'}]};
  assert.deepEqual(await test(defer,[]),[]);
  const project=path.join(tmp,'projects','fixture','content','reviews');
  await fs.mkdir(project,{recursive:true});
  await fs.writeFile(path.join(project,'notes.json'),JSON.stringify({notes}));
  await fs.writeFile(path.join(project,'defect-evidence.json'),JSON.stringify(ledger));
  const result=spawnSync(process.execPath,[cli,'--topic','fixture','--file','final.mp4'],{cwd:tmp,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  await fs.copyFile(path.join(tmp,'final.mp4'),path.join(tmp,'preview.mp4'));
  assert.match((await test()).join(),/exact MP4 hash changed/);
  console.log('Defect evidence: real MP4/decoded witnesses, prior note binding, no-findings, retimes, stale evidence and CLI tested.');
} finally {await fs.rm(tmp,{recursive:true,force:true});}
