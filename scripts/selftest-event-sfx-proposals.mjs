import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {proposeEventSfx} from './lib/event-sfx-proposals.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(root, 'public/audio/sfx/licenses.json'), 'utf8'));
const plan = {beats: Array.from({length: 6}, (_, i) => ({id: `beat-${i}`, startSeconds: i * 2,
  endSeconds: i * 2 + 2, actionSeconds: i * 2 + 0.25, resultSeconds: i * 2 + 1.5}))};
const req = (i, effect, extra = {}) => ({id: `cue-${i}`, beatId: `beat-${i}`, effect, phase: 'action', reason: 'Author-specified cue', ...extra});
const run = (requests, catalog = manifest) => proposeEventSfx({root, plan, requests, manifest: catalog});

test('all supported intents refer to actual licensed bytes and authored beat phase, deterministically', () => {
  const effects = ['page-turn', 'click', 'switch', 'shutter', 'fast-motion'];
  const requests = effects.map((effect, i) => req(i, effect, {phase: i === 3 ? 'result' : 'action'}));
  const report = run(requests);
  assert.deepEqual(run([...requests].reverse()), report);
  assert.equal(report.status, 'proposals-only');
  assert.equal(report.proposals[3].targetSeconds, 7.5);
  assert.deepEqual(report.proposals.map(p => p.candidates.map(c => c.id)), [
    ['page-turn'], ['mouse-click'], ['switch'], ['shutter-modern'], ['whoosh', 'whip']]);
  for (const p of report.proposals) {
    assert.equal(p.status, 'proposal'); assert.equal(p.requiresListening, true);
    for (const c of p.candidates) {assert.equal(c.license, 'CC0'); assert.equal(c.sha256, manifest.sfx[c.id].sha256); assert.equal(c.materialVerified, false);}
  }
});

test('unsupported materials, effects, corrupt bytes and unlicensed records fail closed with explicit gaps', () => {
  const changed = structuredClone(manifest);
  changed.sfx['mouse-click'].sha256 = '0'.repeat(64);
  changed.sfx.switch.license = 'unknown';
  delete changed.sfx['shutter-modern'];
  const report = run([req(0, 'page-turn', {material: 'paper'}), req(1, 'click'), req(2, 'switch'),
    req(3, 'shutter'), req(4, 'glass-break'), req(5, 'material-impact', {material: 'metal'})], changed);
  assert.equal(report.status, 'gaps');
  assert.deepEqual(report.proposals.map(p => p.gap), ['no-verified-material-effect', 'no-eligible-local-candidate',
    'no-eligible-local-candidate', 'no-eligible-local-candidate', 'unsupported-effect', 'no-verified-material-effect']);
  assert.ok(report.proposals.every(p => p.candidates.length === 0));
  assert.equal(report.proposals[1].unavailable[0].reason, 'bytes-hash-mismatch');
  assert.equal(report.proposals[2].unavailable[0].reason, 'unverified-local-license-record');
  assert.equal(report.proposals[3].unavailable[0].reason, 'missing-or-excluded-catalog-entry');
});

test('repetitions are warnings, not substitution; no requests never passes; malformed beat references are rejected', () => {
  const report = run([req(0, 'click'), req(1, 'click'), req(2, 'click')]);
  assert.deepEqual(report.proposals.map(p => p.candidates[0].id), ['mouse-click', 'mouse-click', 'mouse-click']);
  assert.deepEqual(report.warnings.map(w => w.requestId), ['cue-1', 'cue-2']);
  assert.equal(run([]).status, 'no-requests');
  assert.throws(() => run([req(0,'click',{beatId:'unknown'})]), /unknown beat/);
  assert.throws(() => run([req(0,'click'),req(0,'click')]), /duplicate/);
  assert.throws(() => run([req(0,'click',{phase:'mystery'})]), /Invalid explicit/);
  assert.throws(() => proposeEventSfx({root, plan: {beats: [{...plan.beats[0], actionSeconds: 100}]}, requests:[req(0,'click')]}), /invalid authored event time/);
});

test('material-aware and spatial proposals use explicit source evidence, with real decoded local originals and derivatives', async () => {
  const {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {deriveSpatialWav,installSfx,localSfxCandidate,panForScreen,panPcm16,authoredSfxProof,hashBytes:hashBytesForTest}=await import('./lib/local-sfx-assets.mjs');
  const tmp=mkdtempSync(path.join(tmpdir(),'wasat-local-sfx-'));
  try{
    const dir=path.join(tmp,'public/audio/sfx');mkdirSync(dir,{recursive:true});
    const catalog=path.join(dir,'licenses.json');
    writeFileSync(catalog,JSON.stringify(manifest));
    copyFileSync(path.join(root,'public/audio/sfx/mouse-click.wav'),path.join(dir,'mouse-click.wav'));
    // Use real licensed source bytes as a test-only stylization. No material recording is fabricated.
    const bytes=readFileSync(path.join(dir,'mouse-click.wav')), original=manifest.sfx['mouse-click'];
    const material={material:'metal',effects:['material-impact'],kind:'stylized',evidence:'Fixture only: declared stylized UI cue, not a recording of metal',reviewer:'test-only',sourceSha256:original.sha256};
    installSfx(tmp,catalog,'fixture-metal',bytes,{...original,materialRecord:material});
    const upgraded=JSON.parse(readFileSync(catalog,'utf8'));
    const report=proposeEventSfx({root:tmp,plan,requests:[req(0,'material-impact',{material:'metal',position:{x:1,reason:'Object at right edge'}})],manifest:upgraded});
    assert.equal(report.status,'proposals-only');
    assert.equal(report.proposals[0].panProposal,.35);
    assert.equal(report.proposals[0].candidates[0].materialEvidence.kind,'stylized');
    assert.equal(report.proposals[0].candidates[0].materialVerified,false);
    assert.equal(run([req(0,'constructor')]).proposals[0].gap,'unsupported-effect');
    assert.throws(()=>panForScreen({x:1.01,reason:'outside'}),/normalized/);
    const mono=Buffer.alloc(2);mono.writeInt16LE(16000);
    const right=panPcm16(mono,.35),left=panPcm16(mono,-.35);
    assert.ok(right.readInt16LE(2)>right.readInt16LE(0));assert.equal(right.readInt16LE(0),left.readInt16LE(2));
    const derived=deriveSpatialWav(tmp,upgraded,'fixture-metal',.35);
    assert.deepEqual(deriveSpatialWav(tmp,upgraded,'fixture-metal',.35).bytes,derived.bytes);
    installSfx(tmp,catalog,'fixture-metal-right',derived.bytes,{...upgraded.sfx['fixture-metal'],derived:{sourceId:'fixture-metal',sourceSha256:derived.source.sha256,pan:.35}});
    const more=JSON.parse(readFileSync(catalog,'utf8'));
    assert.equal(localSfxCandidate(tmp,more,'fixture-metal-right').spatial.pan,.35);
    const cue={file:'audio/sfx/fixture-metal-right.wav',assetSha256:more.sfx['fixture-metal-right'].sha256,
      material:'metal',materialEffect:'material-impact',position:{x:1,reason:'Object to the right'},align:'peak',beat:'change',offset:0,volume:.4,reason:'test cue'};
    assert.equal(authoredSfxProof(tmp,cue).pan,.35);
    for(const bad of [{...cue,assetSha256:undefined},{...cue,position:{x:0,reason:'Wrong side'}},{...cue,material:'glass'},{...cue,align:undefined}])
      assert.throws(()=>authoredSfxProof(tmp,bad),/exact verified asset|spatial pan|material\/action|peak alignment/);
    // Real timeline entrypoint uses the same validated proof and peak placement.
    const {spawnSync}=await import('node:child_process');
    const content=path.join(tmp,'projects','fixture','content');mkdirSync(content,{recursive:true});
    const set=(file,value)=>writeFileSync(path.join(content,file),JSON.stringify(value));
    set('script.json',{audioMode:'silent',scenes:[{id:'scene-01',durationInFrames:180,beats:[{id:'change',frame:90}],fragments:[{display:'Тест.',startFrame:0}]}]});
    mkdirSync(path.join(tmp,'scripts'));writeFileSync(path.join(tmp,'scripts','sfx-lead.json'),'{}');
    // Exercise the real import CLI inside an isolated copy, never the active source catalog.
    mkdirSync(path.join(tmp,'scripts','lib'));
    for(const f of ['prepare-local-sfx.mjs','lib/local-sfx-assets.mjs'])copyFileSync(path.join(root,'scripts',f),path.join(tmp,'scripts',f));
    const hostReceipt=path.join(tmp,'effect-receipt.json'), raw=path.join(dir,'mouse-click.wav');
    const receipt={version:1,kind:'effect',notMusic:true,mediaSha256:original.sha256,author:'fixture',source:'fixture copy of verified UI effect',
      rights:{scope:'wasat-sfx-render',permission:'explicit',approvedBy:'fixture-only',approvalId:'fixture-only',sourceSha256:original.sha256}};
    const invoke=()=>spawnSync(process.execPath,[path.join(tmp,'scripts','prepare-local-sfx.mjs'),'import','fixture-host',raw,hostReceipt],{encoding:'utf8'});
    writeFileSync(hostReceipt,JSON.stringify({...receipt,notMusic:false}));assert.notEqual(invoke().status,0);
    assert.throws(()=>readFileSync(path.join(dir,'fixture-host.wav')));
    writeFileSync(hostReceipt,JSON.stringify(receipt));const imported=invoke();assert.equal(imported.status,0,imported.stderr);
    assert.equal(JSON.parse(imported.stdout).status,'installed-unreviewed');
    assert.equal(hashBytesForTest(readFileSync(path.join(dir,'fixture-host.wav'))),original.sha256);

    set('sound-map.json',{'scene-01':[cue]});
    const timelineFile=path.join(tmp,'timeline.json');
    const build=()=>spawnSync(process.execPath,[path.join(root,'scripts/build-timeline.mjs'),'--topic','fixture','--out',timelineFile],{cwd:tmp,encoding:'utf8'});
    const success=build();assert.equal(success.status,0,success.stderr);
    const timeline=JSON.parse(readFileSync(timelineFile,'utf8'));
    assert.deepEqual(timeline.scenes[0].sfx[0].provenance,authoredSfxProof(tmp,cue));
    assert.equal(timeline.scenes[0].sfx[0].peakFrame,90);
    const {phoneAudioPlan}=await import('./lib/phone-audio-review.mjs');
    const register={phoneAudioReview:{required:true,version:1}};
    assert.deepEqual(phoneAudioPlan(register,timeline,{'scene-01':[cue]}).problems,[]);
    assert.match(phoneAudioPlan(register,timeline,{'scene-01':[{...cue,assetSha256:'0'.repeat(64)}]}).problems.join(' '),/provenance changed/);
    set('sound-map.json',{'scene-01':[{...cue,position:{x:0,reason:'wrong side'}}]});
    const rejected=build();assert.notEqual(rejected.status,0);assert.match(rejected.stderr,/exact derived spatial pan/);

    assert.equal(proposeEventSfx({root:tmp,plan,requests:[req(0,'material-impact',{material:'wood'})],manifest:more}).status,'gaps');
    more.sfx['fixture-metal'].sha256='0'.repeat(64);
    assert.equal(localSfxCandidate(tmp,more,'fixture-metal-right').reason,'stale-or-invalid-spatial-source');
    assert.throws(()=>installSfx(tmp,catalog,'fixture-metal',bytes,{...original}),/Existing SFX ID/);
    assert.throws(()=>installSfx(tmp,catalog,'fake-host-effect',bytes,{license:'host-authorized',author:'test',source:'fixture'}),/rejected/);
  }finally{rmSync(tmp,{recursive:true,force:true});}
});
