import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {anatomyAnimaticPlanFingerprint,checkAnatomyAnimatic,describeAnatomyAnimaticPlan} from './lib/anatomy-animatic.mjs';

const tl={fps:60,totalFrames:210,scenes:[{id:'one',from:0,durationInFrames:120},{id:'two',from:120,durationInFrames:90}]};
const make=(mode='voiced')=>{
  const clause=text=>mode==='voiced'?{clause:text}:{};
  return {eventDirection:{animatic:{required:true},referenceGate:{enabled:true,mode,maker:'Cut author'},storySeries:{opening:{cue:'trigger pin'}},scenes:{
    one:{events:[{id:'switches',kind:'change',frame:25,resultFrame:60,action:'press',result:'lit'}],referenceBeats:[
      {id:'turn-on',kind:'change',event:'switches',from:0,through:89,before:'dark lamp',after:'lit lamp',...clause('Индикатор загорелся.')},
      {id:'read',kind:'hold',from:90,through:119,refersTo:'turn-on',reason:'Успеваем прочитать знак.'},
    ]},
    two:{events:[{id:'fills',kind:'change',frame:25,resultFrame:50,action:'arrives',result:'fills'}],referenceBeats:[
      {id:'fills',kind:'change',event:'fills',from:0,through:89,before:'empty',after:'full',...clause('Резервуар наполнился.')},
    ]},
  }}};
};
const dummySha='d'.repeat(64),finalSha='f'.repeat(64),playback=[{from:0,through:209}];
const createTestReport=(reg,hasAudio=reg.eventDirection.referenceGate.mode==='voiced')=>{
  const voiced=reg.eventDirection.referenceGate.mode==='voiced';
  return {version:1,status:'pass',planSha256:anatomyAnimaticPlanFingerprint(reg,tl),
    draft:{sha256:dummySha,videoFrames:210,fps:60,hasAudio},
    reviewer:{name:'Separate test fixture',kind:'model',independent:true},
    cold:{mutedFirst:true,width:360,height:640,retelling:'A switch changed and then the tank filled.',playback},
    sound:{actualNarration:voiced,playback:hasAudio?playback:[],unmappedClauses:[]},
    scenes:[
      {id:'one',beats:[
        {id:'turn-on',visual:'state-change',observed:'A front lamp changed from dark to bright.',actionFrame:25,resultFrame:60,resultThrough:83,
          ...(voiced?{heardClause:'Индикатор загорелся',heardFrom:9,heardThrough:59,heardAnchorFrame:25,cuePhase:'action'}:{})},
        {id:'read',visual:'hold',observed:'The lit lamp remains visible for reading.',noNewClaim:true,evidenceFrame:100},
      ]},
      {id:'two',beats:[
        {id:'fills',visual:'state-change',observed:'Liquid occupied the initially empty tank.',actionFrame:145,resultFrame:170,resultThrough:193,
          ...(voiced?{heardClause:'Резервуар наполнился',heardFrom:136,heardThrough:175,heardAnchorFrame:145,cuePhase:'action'}:{})},
      ]},
    ]};
};
const review=(fixture=()=>{},mode='voiced',options=undefined)=>{
  const reg=make(mode),report=structuredClone(createTestReport(reg));
  fixture(report,reg);
  const errors=[];
  checkAnatomyAnimatic(reg,tl,report,(kind,msg)=>{assert.equal(kind,'error');errors.push(msg);},options);
  return errors.join('\n');
};
assert.equal(review(()=>{},'voiced',{draftSha256:dummySha,finalSha256:finalSha}),'');
assert.equal(review(()=>{},'silent'),'');
assert.equal(review((r,reg)=>{reg.eventDirection.animatic.required=false;r.status='pending';}),'');
assert.equal(review(r=>{r.draft.hasAudio=true;r.sound.playback=playback;},'silent'),'');
assert.match(review(r=>{r.draft.hasAudio=true;},'silent'),/real draft audio track/);
assert.match(review(r=>{r.draft.hasAudio=false;}),/actual audio track/);
assert.match(review(r=>{r.status='pending';}),/no passing review/);
assert.match(review(r=>{r.reviewer.name=' CUT AUTHOR ';}),/independent reviewer/);
assert.match(review(r=>{r.cold.mutedFirst=false;}),/entire draft muted/);
assert.match(review(r=>{r.cold.playback=[{from:0,through:40},{from:42,through:209}];}),/entire draft muted/);
assert.match(review(r=>{r.sound.unmappedClauses=['one unplanned clause'];}),/unplanned clause/);
assert.match(review(r=>{r.scenes[0].beats[0].visual='text-only';}),/caption tells the answer/);
assert.match(review(r=>{r.scenes[0].beats[0].visual='camera-only';}),/no subject changes/);
assert.match(review(r=>{r.scenes[0].beats=[];}),/one\/turn-on @ 0:00.000–0:01.483/);
assert.match(review(r=>{r.scenes[0].beats[0].resultThrough=70;}),/0.35 s/);
assert.match(review(r=>{const b=r.scenes[0].beats[0];b.heardAnchorFrame=35;b.cuePhase='result';}),/late by 0.417 s/);
assert.match(review(r=>{r.scenes[0].beats[0].heardAnchorFrame=50;}),/precedes the heard accent/);
assert.match(review(r=>{r.scenes[1].beats[0].heardFrom=16;}),/absolute frame window/);
assert.match(review(r=>{r.scenes[0].beats[0].heardClause='invented';}),/clause actually heard/);
assert.match(review(r=>{r.scenes[1].beats[0].heardFrom=145;},'silent'),/not planned for this beat/);
assert.match(review(()=>{},'voiced',{draftSha256:finalSha}),/independently inspected draft/);
assert.match(review(()=>{},'voiced',{finalSha256:dummySha}),/cannot double as/);
assert.match(review((r,reg)=>{reg.eventDirection.storySeries.opening.cue='reservoir edge';}),/stale draft-plan fingerprint/);
assert.match(review((r,reg)=>{reg.eventDirection.scenes.one.referenceBeats[0].clause='Новая реплика.';}),/stale draft-plan fingerprint/);
assert.match(review((r,reg)=>{reg.eventDirection.scenes.one.referenceBeats[1].from=91;}),/contiguous frame range/);
assert.match(review((r,reg)=>{reg.eventDirection.scenes.one.events[0].kind='camera';}),/linked action/);

function enableFirstLook(reg){
  reg.eventDirection.animatic.firstLookRequired=true;
  Object.assign(reg.eventDirection.scenes.one,{focalSubject:'front lamp',directorCard:{event:'switches'}});
  Object.assign(reg.eventDirection.scenes.two,{focalSubject:'glass reservoir',directorCard:{event:'fills'}});
}
function firstLookFixture(r,reg){
  enableFirstLook(reg);
  r.planSha256=anatomyAnimaticPlanFingerprint(reg,tl);
  r.scenes[0].firstLook={recordedBeforePlan:true,firstFrame:10,firstDetail:'The small lamp above the lever',
    subject:'front lamp',focusHeld:true,throughFrame:65,throughDetail:'The same lamp stayed brightly lit',distracted:false};
  r.scenes[1].firstLook={recordedBeforePlan:true,firstFrame:127,firstDetail:'A transparent empty tank at right',
    subject:'glass reservoir',focusHeld:true,throughFrame:182,throughDetail:'That same tank visibly held liquid',distracted:false};
}
const looks=(edit=()=>{},mode='voiced')=>review((r,reg)=>{firstLookFixture(r,reg);edit(r,reg);},mode);
assert.equal(looks(),'');
assert.equal(looks(()=>{},'silent'),'');
assert.match(looks(r=>{delete r.scenes[0].firstLook;}),/one first-look focus/);
assert.match(looks(r=>{r.scenes[0].firstLook.recordedBeforePlan=false;}),/blind muted pass/);
assert.match(looks(r=>{r.scenes[0].firstLook.subject='wandering arrow';}),/same planned focal subject/);
assert.match(looks(r=>{r.scenes[0].firstLook.distracted=true;}),/competing detail/);
assert.match(looks(r=>{r.scenes[0].firstLook.focusHeld=false;}),/through the visible result/);
assert.match(looks(r=>{r.scenes[0].firstLook.firstDetail='Looks good';}),/which detail/);
assert.match(looks(r=>{r.scenes[0].firstLook.firstFrame=25;}),/before the action/);
assert.match(looks(r=>{r.scenes[1].firstLook.firstFrame=119;}),/two first-look focus/);
assert.match(looks(r=>{r.scenes[0].firstLook.throughFrame=59;}),/through the visible result/);
assert.match(looks(r=>{r.scenes[0].firstLook.throughFrame=84;}),/through the visible result/);
assert.match(looks((r,reg)=>{reg.eventDirection.scenes.one.directorCard.event='not-the-change';}),/one directorCard event/);
assert.match(looks((r,reg)=>{reg.eventDirection.scenes.one.focalSubject='different lamp';}),/stale draft-plan fingerprint/);

const timedRegister=make();timedRegister.productionFlowVersion=1;
const timed={...tl,audioMode:'voiced',hasAudio:true,scenes:tl.scenes.map(s=>({...s,inputAudioSha256:dummySha,
  voiceStartFrame:6,audioSegments:[{from:0,to:10}],sfx:[]}))};
const readiness=anatomyAnimaticPlanFingerprint(timedRegister,timed);
for(const retime of [x=>{x.scenes[0].voiceStartFrame+=5;},x=>{x.scenes[0].audioSegments[0].to+=2;},
  x=>{x.scenes[0].sfx.push({frame:21,file:'click.wav'});},x=>{x.hasAudio=false;}]){
  const changed=structuredClone(timed);retime(changed);
  assert.notEqual(anatomyAnimaticPlanFingerprint(timedRegister,changed),readiness,'retiming the same voice source or its mix must revoke the earlier review');
}
const base=make(),a=anatomyAnimaticPlanFingerprint(base,tl),modified=structuredClone(base);
modified.visualSurface={roughness:.7,noise:'paper'};
assert.equal(anatomyAnimaticPlanFingerprint(modified,tl),a);
const reordered=JSON.parse(JSON.stringify(base,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.entries(v).reverse()):v));
assert.equal(anatomyAnimaticPlanFingerprint(reordered,tl),a);
assert.equal(describeAnatomyAnimaticPlan(base,tl).scenes[1].beats[0].from,120);
// New ordered workflows bind the independent playback to the actual voice bytes,
// not just the script and frame windows. Existing topics retain their hashes.
const oldVoice=structuredClone(tl),newVoice=structuredClone(tl);
oldVoice.scenes[0].audio=newVoice.scenes[0].audio='light-test/audio/vo/one.mp3';
oldVoice.scenes[0].inputAudioSha256='a'.repeat(64);
newVoice.scenes[0].inputAudioSha256='b'.repeat(64);
assert.equal(anatomyAnimaticPlanFingerprint(base,oldVoice),anatomyAnimaticPlanFingerprint(base,newVoice));
const ordered={...base,productionFlowVersion:1},voicedReview=createTestReport(ordered),voiceErrors=[];
voicedReview.planSha256=anatomyAnimaticPlanFingerprint(ordered,oldVoice);
checkAnatomyAnimatic(ordered,oldVoice,voicedReview,(_,msg)=>voiceErrors.push(msg));
assert.deepEqual(voiceErrors,[]);
checkAnatomyAnimatic(ordered,newVoice,voicedReview,(_,msg)=>voiceErrors.push(msg));
assert.match(voiceErrors.join(' '),/stale draft-plan fingerprint/);


const available=bin=>spawnSync(bin,['-version'],{stdio:'ignore'}).status===0;
if(available('ffmpeg')&&available('ffprobe')){
  const dir=mkdtempSync(join(tmpdir(),'wasat-animatic-selftest-'));
  const cli=fileURLToPath(new URL('./review-anatomy-animatic.mjs',import.meta.url));
  try{
    const draft=join(dir,'fixture.mp4'),rp=join(dir,'register.json'),tp=join(dir,'timeline.json'),np=join(dir,'notes.json');
    const render=spawnSync('ffmpeg',['-hide_banner','-v','error','-f','lavfi','-i','color=c=gray:s=64x64:r=60:d=3.5','-c:v','libx264','-pix_fmt','yuv420p',draft],{encoding:'utf8'});
    assert.equal(render.status,0,render.stderr);
    writeFileSync(rp,JSON.stringify(base));
    writeFileSync(tp,JSON.stringify(tl));
    const cliArgs=[cli,'--draft',draft,'--register',rp,'--timeline',tp];
    const voiced=spawnSync(process.execPath,[...cliArgs,'--template',np],{encoding:'utf8'});
    assert.notEqual(voiced.status,0);
    assert.match(voiced.stderr,/voiced audio presence/);
    writeFileSync(rp,JSON.stringify(make('silent')));
    const pending=spawnSync(process.execPath,[...cliArgs,'--template',np],{encoding:'utf8'});
    assert.equal(pending.status,0,pending.stderr);
    const notes=JSON.parse(readFileSync(np,'utf8'));
    assert.equal(notes.status,'pending');
    assert.equal(notes.draft.videoFrames,210);
    assert.equal(notes.draft.fps,60);
    assert.equal(notes.draft.hasAudio,false);
    assert.match(notes.draft.sha256,/^[a-f0-9]{64}$/);
    const blocked=spawnSync(process.execPath,[...cliArgs,'--observations',np,'--out',join(dir,'blocked.json')],{encoding:'utf8'});
    assert.notEqual(blocked.status,0);
    assert.match(blocked.stdout,/no passing review/);
    const stale=spawnSync(process.execPath,[...cliArgs,'--observations',np,'--out',join(dir,'stale.json'),'--final',draft],{encoding:'utf8'});
    assert.notEqual(stale.status,0);
    assert.match(stale.stdout,/cannot double as the early animatic/);
    const newReg=make('silent'),focusNotes=join(dir,'focus-notes.json');
    enableFirstLook(newReg);
    writeFileSync(rp,JSON.stringify(newReg));
    const newPending=spawnSync(process.execPath,[...cliArgs,'--template',focusNotes],{encoding:'utf8'});
    assert.equal(newPending.status,0,newPending.stderr);
    const newNotes=JSON.parse(readFileSync(focusNotes,'utf8'));
    assert.equal(newNotes.scenes[0].firstLook.firstDetail,null);
    assert.equal(newNotes.scenes[0].firstLook.subject,null);
    assert.equal(newNotes.guide.scenes[0].firstLook.plannedActionFrame,25);
    const newBlocked=spawnSync(process.execPath,[...cliArgs,'--observations',focusNotes,'--out',join(dir,'blocked-focus.json')],{encoding:'utf8'});
    assert.notEqual(newBlocked.status,0);
    assert.match(newBlocked.stdout,/one first-look focus/);
  }finally{rmSync(dir,{recursive:true,force:true});}
}else console.log('ffmpeg or ffprobe missing: skipped CLI media fixture, validators still tested');
console.log('Anatomy animatic: exact draft SHA, stable plan, full voice/mute review, actionable beat findings and CLI fixture');
