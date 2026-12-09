import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {compileExplanationScore} from '../src/lib/anatomy-explanation-score.ts';
import {inspectStaging} from './review-anatomy-staging.mjs';
import {exportStagingPlan,stagingFileSha,stagingObjectSha} from './lib/anatomy-staging-plan.mjs';

const tmp=mkdtempSync(join(tmpdir(),'wasat-staging-proof-'));
try{
 const fixture=(name,layers,background='white')=>{
  const file=join(tmp,name+'.mp4');
  execFileSync('ffmpeg',['-hide_banner','-v','error','-f','lavfi','-i','color=c='+background+':size=360x640:rate=60',
   '-vf',layers.join(','),'-c:v','libx264','-preset','ultrafast','-threads','1','-frames:v','36',file]);
  return file;
 };
 const box=(x,when,color='black')=>"drawbox=x="+x+":y=210:w=37:h=64:color="+color+":t=fill:enable='"+when+"'";
 const witness=[{part:'actor',box:[270,594,588,900]},{part:'lever',box:[600,594,882,900]}];
 const self=(part)=>({actionPart:part,resultPart:part});
 const pairs=witness.map(w=>self(w.part)), transfer=[{actionPart:'actor',resultPart:'lever'}];
 const beat=(evidenceLinks)=>({beat:'change',frames:[1,4,10],actionFrames:[4,5],holdFrame:20,witnesses:witness,evidenceLinks});
 const score=(links)=>({totalFrames:36,fps:60,reviewFrames:[beat(links)]});
 const source=join(tmp,'source.json'), art=join(tmp,'art.svg');
 writeFileSync(source,'{"authored":true}');
 writeFileSync(art,'<svg/>');
 const metadata={composition:'TestMechanism',sourceSha256:stagingFileSha(source),art:[{name:'art.svg',sha256:stagingFileSha(art)}]};
 const make=(file,links=pairs)=>exportStagingPlan({score:score(links),...metadata,videoSha256:stagingFileSha(file)});
 const checks=async(file,links=pairs)=>inspectStaging(file,make(file,links),{source,art:[art]});

 const visible=fixture('stable',[box(110,'gte(n,4)')]);
 const good=await checks(visible);
 assert.equal(good.status,'visible-change-detected');
 assert.equal(good.visualApproval,false);
 assert.equal(good.provenance.sourceVerified,true);
 assert.equal(good.provenance.artVerified,1);
 assert.deepEqual(good.beats[0].linked,[self('actor')]);
 assert.ok(good.beats[0].witnesses[0].result.persistentFraction>.02);

 const recurrence=fixture('unlinked',[box(110,'between(n,4,5)'),box(230,'gte(n,10)')]);
 assert.equal((await checks(recurrence)).status,'check-staging');
 assert.equal((await checks(recurrence,transfer)).status,'visible-change-detected');
 const falseTransfer=fixture('transient-action',[box(110,'eq(n,4)'),box(230,'gte(n,10)')]);
 assert.equal((await checks(falseTransfer,transfer)).status,'check-staging');
 const flashed=fixture('transient-result',[box(110,'between(n,4,10)')]);
 assert.equal((await checks(flashed)).status,'check-staging');

 // Equal BT.601 luma, abrupt red → green. Do not lose it by decoding gray.
 const chroma=fixture('equal-luma',[box(110,'gte(n,4)','0x008200')],'red');
 const colorProof=await checks(chroma);
 assert.equal(colorProof.status,'visible-change-detected');
 assert.ok(colorProof.beats[0].witnesses[0].result.meanColor>40);

 const unbound=exportStagingPlan({score:score(pairs),...metadata});
 assert.equal((await inspectStaging(visible,unbound)).status,'unbound-diagnostic-only');
 await assert.rejects(inspectStaging(chroma,make(visible)),/different video SHA-256/);
 const corrupted=make(visible);corrupted.beats[0].holdFrame++;
 await assert.rejects(inspectStaging(visible,corrupted),/fingerprint/);
 const stale=join(tmp,'stale.svg');writeFileSync(stale,'<svg><path/></svg>');
 await assert.rejects(inspectStaging(visible,make(visible),{source,art:[stale]}),/art input SHA-256/);
 await assert.rejects(inspectStaging(visible,make(visible),{source:stale}),/score source SHA-256/);

 const frameView={field:[0,0,350,410],visible:[{part:'shaft',box:[60,80,150,180]}]};
 const authored={
  fps:60,viewport:[64,439,924,1448],initial:{shaft:0},beats:[
   {id:'show',until:.6,caption:['Start'],view:frameView,visibleResult:['shaft'],
    changes:[{channel:'shaft',to:1,timing:{start:.02,end:.18}}]},
  ],
 };
 const next={...authored.beats[0],id:'continue',until:1.2,changes:[{channel:'shaft',to:2,timing:{start:.64,end:.80}}]};
 assert.throws(()=>compileExplanationScore({...authored,beats:[...authored.beats,{...next,handoff:{kind:'bogus'}}]}),/unsupported handoff kind/);
 assert.throws(()=>compileExplanationScore({...authored,beats:[{...authored.beats[0],evidenceLinks:transfer}]}),/registered witness parts/);
 const authorFile=join(tmp,'authored.json'), target=join(tmp,'export.json');
 writeFileSync(authorFile,JSON.stringify(authored));
 execFileSync(process.execPath,['--import','tsx','scripts/write-anatomy-staging-plan.mjs','--score',authorFile,
  '--composition','UnrelatedTopic','--video',visible,'--out',target,'--art',art]);
 const exported=JSON.parse(readFileSync(target,'utf8'));
 assert.equal(exported.composition,'UnrelatedTopic');
 assert.deepEqual(exported.beats,compileExplanationScore(authored).reviewFrames);
 assert.equal(exported.sourceSha256,stagingFileSha(authorFile));
 const {planSha256,...body}=exported;
 assert.equal(planSha256,stagingObjectSha(body));
 console.log('Staging v2: linked persistent RGB witnesses, false positives, exact digests and generic authored export checked.');
}finally{rmSync(tmp,{recursive:true,force:true});}
