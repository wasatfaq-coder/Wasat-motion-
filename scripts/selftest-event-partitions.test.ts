import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createProbe} from './fixtures/kit-probe.mjs';
import {checkEventTargets,checkInventory,checkEventResultWitness} from './lib/event-board.mjs';
import {auditDirectingPlan} from './lib/anatomy-directing-audit.mjs';
import {auditWordActionSync,samplingPlan,EXTENDED_QA_SCHEMA} from './lib/anatomy-qa-extended.mjs';
import {verifyEventReceipt} from './lib/event-receipt.mjs';
import {retimeDirection,retentionFromEvents,anchorIndices,motionTrack} from './lib/event-timing.mjs';
import {speechWords} from './lib/speech-tokens.mjs';
import {proposeEventSfx} from './lib/event-sfx-proposals.mjs';

function partitionFixture(t:any){
  const {timeline,script,plan,register,cleanup}=createProbe();
  t.after(cleanup);
  // One render scene with two genuinely different fixture events, separate
  // caption pages, actors, cue IDs and result patches. No authored topic edits.
  const [a,z]=timeline.scenes,offset=a.durationInFrames;
  const [first,second]=script.scenes;
  const [p,q]=plan.beats;
  const [d,e]=[register.eventDirection.scenes[a.id],register.eventDirection.scenes[z.id]];
  const beats=(items:any[],prefix:string,shift:number)=>items.map(k=>({...k,id:prefix+'-'+k.id,frame:k.frame+shift}));
  a.beats=[...beats(a.beats,'grip',0),...beats(z.beats,'lever',offset)];
  a.pages.push(...z.pages.map((k:any)=>({...k,startFrame:k.startFrame+offset,endFrame:k.endFrame+offset,
    words:k.words.map((w:any)=>({...w,startFrame:w.startFrame+offset,endFrame:w.endFrame+offset}))})));
  a.durationInFrames+=z.durationInFrames;
  timeline.scenes.splice(1,1);
  first.beats=[...beats(first.beats,'grip',0),...beats(second.beats,'lever',offset)];
  first.fragments.push(...second.fragments.map((k:any)=>({...k,startFrame:k.startFrame+offset})));
  first.durationInFrames=a.durationInFrames;
  script.scenes.splice(1,1);
  const event=(entry:any,di:any,prefix:string)=>({...entry,id:di.events[0].id,actionCue:prefix+'-action',resultCue:prefix+'-result'});
  const [one,two]=[event(p,d,'grip'),event(q,e,'lever')];
  p.events=[one,two];p.endSeconds=q.endSeconds;
  plan.beats.splice(1,1);
  d.events.push({...e.events[0],frame:e.events[0].frame+offset,resultFrame:e.events[0].resultFrame+offset,
    change:{...e.events[0].change,visibleThrough:e.events[0].change.visibleThrough+offset},
    resultWitness:{...e.events[0].resultWitness,notBefore:e.events[0].resultWitness.notBefore+offset}});
  d.referenceBeats.push({...e.referenceBeats[0],from:offset,through:e.referenceBeats[0].through+offset});
  d.speechCues.push(...e.speechCues.map((k:any)=>({...k,frame:k.frame+offset,through:k.through+offset})));
  delete register.eventDirection.scenes[z.id];
  const refs=Object.fromEntries(timeline.scenes.map(s=>[s.id,{ref:'AnatomyUniversal-1.png',rationale:'Fixture-specific scene'}]));
  return {timeline,script,plan,register,refs};
}

test('two cause/action/result events in one scene cover distinct cues, regions and all intervals', t=>{
  const {timeline,script,plan,register,refs}=partitionFixture(t);
  checkInventory(timeline,script);
  const board=checkEventTargets(timeline,plan,register,refs);
  assert.equal(timeline.scenes.length,4);
  assert.equal(board.cards.length,5);
  const [a,b]=board.cards;
  assert.equal(a.scene,b.scene);
  assert.notEqual(a.id,b.id);assert.notEqual(a.part,b.part);
  assert.deepEqual(board.actions.slice(0,4).map(w=>w.region),[a.box,a.box,b.box,b.box]);
  assert.ok(board.windows.slice(0,3).every(w=>w.region===a.box));
  assert.ok(board.windows.slice(3,6).every(w=>w.region===b.box));
  assert.equal(a.end,b.from);
  assert.deepEqual(auditDirectingPlan(board.reviewPlan).defects,[]);
  assert.equal(auditDirectingPlan(plan).metrics.totalBeats,5);
  const proposals=proposeEventSfx({root:process.cwd(),plan,requests:[
    {id:'one',beatId:a.id,phase:'action',effect:'click',reason:'Fixture event one'},
    {id:'two',beatId:b.id,phase:'result',effect:'click',reason:'Fixture event two'},
  ]});
  assert.deepEqual(proposals.proposals.map(p=>p.targetSeconds),[a.cues[0].frame/60,b.cues[1].frame/60]);
  for(const damage of [
    (x:any)=>x.plan.beats[0].events.pop(),
    (x:any)=>x.register.eventDirection.scenes['scene-01'].events.pop(),
    (x:any)=>x.register.eventDirection.scenes['scene-01'].referenceBeats.pop(),
    (x:any)=>x.register.eventDirection.scenes['scene-01'].speechCues.pop(),
    (x:any)=>x.plan.beats[0].events[1].actionCue='grip-action',
    (x:any)=>x.plan.beats[0].events[1].startSeconds-=.25,
    (x:any)=>x.plan.beats[0].events[1].actionPart='grip',
    (x:any)=>x.timeline.scenes[0].pages[2].endFrame++,
    (x:any)=>x.register.eventDirection.scenes['scene-01'].events[1].resultWitness.box=[1,1,80,80]
  ]){
    const fixture=structuredClone({timeline,script,plan,register,refs});damage(fixture);
    assert.throws(()=>checkEventTargets(fixture.timeline,fixture.plan,fixture.register,fixture.refs));
  }
});

const fill=(rgb:Buffer,box:number[],n:number)=>{
  for(let y=box[1];y<box[3];y++)rgb.fill(n,3*(y*360+box[0]),3*(y*360+box[2]));
};
test('nearby motion in second event does not substitute for its held result; early or flashing result fails',t=>{
  const {timeline,plan,register,refs}=partitionFixture(t);
  const board=checkEventTargets(timeline,plan,register,refs);
  const card=board.cards[1],w=card.resultWitness!;
  const samplesFor=(mode:string)=>{
    const frames=[...new Set([...card.frames,w.notBefore-1,w.notBefore])].sort((a,b)=>a-b);
    return frames.map(frame=>{
      const rgb=Buffer.alloc(360*640*3,220);
      // Large unrelated movement within the action area but away from tight result patch.
      if(frame>=card.frames[1])fill(rgb,[card.box[0],card.box[1],card.box[0]+10,card.box[3]],60);
      if(mode==='valid'&&frame>=w.notBefore||mode==='early'&&frame>=card.frames[1]||
         mode==='flash'&&frame===card.frames[2])fill(rgb,w.box,60);
      return {frame,rgb,timeSeconds:frame/60};
    });
  };
  const good=checkEventResultWitness(card,samplesFor('valid'));
  assert.equal(good.defects.length,0);assert.ok(good.evidence);
  for(const mode of ['unrelated','early','flash'])assert.equal(checkEventResultWitness(card,samplesFor(mode)).defects.length,1);
  const absent=samplesFor('valid').filter(s=>s.frame!==w.notBefore-1);
  assert.ok(checkEventResultWitness(card,absent).defects.length);
  const a=Buffer.alloc(360*640*3,220),unrelated=Buffer.from(a);
  const win=board.actions[2];
  fill(unrelated,[300,300,330,330],40);
  const t0=win.startSeconds;
  assert.equal(auditWordActionSync([win],[{timeSeconds:t0-.1,rgb:a},{timeSeconds:t0,rgb:unrelated},{timeSeconds:t0+.1,rgb:unrelated}]).syncedRatio,0);
});

test('motion and receipt cover every event in the same scene; second proof cannot disappear',t=>{
  const {timeline,script,plan,register,refs}=partitionFixture(t);
  const {cards,probes,windows,actions}=checkEventTargets(timeline,plan,register,refs);
  const {frames}=samplingPlan({...timeline,probes});
  const scenes=cards.filter(c=>!c.scene||c.final);
  const n=scenes.length,pairs=scenes.flatMap((a,i)=>scenes.slice(i+1).map(b=>({fromBeat:a.id,toBeat:b.id,repeated:false})));
  const sync=(items:any[])=>items.map(w=>({...w,synced:true,startSeconds:+w.startSeconds.toFixed(3),endSeconds:+w.endSeconds.toFixed(3)}));
  const report={schema:EXTENDED_QA_SCHEMA,status:'pass',defects:[],cards:JSON.parse(JSON.stringify(cards)),fps:60,audioMode:'silent',
    editorialApproval:false,independentReviewRequired:true,stepSeconds:.25,sampleCoverageComplete:true,samplesCount:frames.length,
    coverage:{totalFrames:timeline.totalFrames,packets:timeline.totalFrames,lastSampleFrame:frames.at(-1),probes:probes.length},
    checks:{anatomyRefs:{refs,scenesMapped:n,missingCount:0},viewCuts:{checkedCount:0,checked:[]},
      staticRuns:{runsOverLimit:0},globalRepeats:{pairs,pairsChecked:pairs.length,defectsCount:0},
      anchors:{windows:sync(actions),syncedRatio:1,defects:[]},
      wordActionSync:{windowsChecked:windows.length,windows:sync(windows),syncedRatio:1,defectsCount:0},
      eventRegions:cards.map(c=>{
        const w=c.resultWitness;
        if(!w)return {beat:c.id,defects:[]};
        const [x,y,r,b]=w.box,minimum=Math.max(3,Math.ceil((r-x)*(b-y)*.2));
        return {beat:c.id,defects:[],nodeActed:true,nodeResulted:true,nodeHeld:true,resultWitness:{...w,minimum,
          stablePixels:minimum,checkedFrames:frames.filter(f=>f>=c.frames[0]&&f<=c.frames[3])}};
      }),
      heroOccupancy:{beatsChecked:cards.length,beats:cards.map(c=>({beat:c.id,ok:true}))}}};
  const check=(r:any)=>verifyEventReceipt(r,timeline,script,plan,register);
  check(report);
  assert.throws(()=>verifyEventReceipt(report,timeline,script,plan),/registered event/);
  for(const damage of [
    (r:any)=>r.cards.splice(1,1),
    (r:any)=>r.checks.eventRegions.splice(1,1),
    (r:any)=>r.checks.eventRegions[1].resultWitness.checkedFrames.pop(),
    (r:any)=>delete r.checks.eventRegions[1].resultWitness,
    (r:any)=>r.checks.anchors.windows.splice(2,2),
    (r:any)=>r.checks.anchors.windows[2].region=r.checks.anchors.windows[0].region,
    (r:any)=>r.checks.heroOccupancy.beats.splice(1,1)
  ]){
    const copy=structuredClone(report);damage(copy);assert.throws(()=>check(copy),/Incomplete event coverage/);
  }
  register.eventDirection.presentation={mainQuestion:'How does it open?',visualAnswer:'Gate opened'};
  const retention=retentionFromEvents(timeline,register);
  assert.equal(retention.events.length,10);
  assert.notEqual(retention.events[0].event,retention.events[2].event);
});

test('four measured spoken anchors retime two events without dropping the second or borrowing a word', t=>{
  const {timeline,plan,register,refs}=partitionFixture(t);
  let cursor=0;
  for(const scene of timeline.scenes){
    const source=structuredClone(scene);
    let time=6;
    const pages=scene.pages.map(p=>({text:p.text,words:speechWords(p.text).map(text=>{
      const startFrame=time;time+=20;return {text,startFrame,endFrame:time,status:'verified'};
    })}));
    const words=pages.flatMap(p=>p.words),cueWords=scene.beats.map((b:any)=>{
      const page=scene.pages.find(p=>p.startFrame===b.frame)!;
      return {...b,word:speechWords(page.text)[1]};
    });
    const indexes=anchorIndices(cueWords,words.map(w=>w.text));
    const beats=cueWords.map((b:any,j:number)=>({...b,status:'verified',wordIndex:indexes[j],frame:words[indexes[j]].startFrame}));
    const duration=time+32;
    const mapping=motionTrack(source,beats,duration);
    Object.assign(scene,{from:cursor,durationInFrames:duration,beats,pages,motion:mapping,audio:'fixture',sfx:[]});
    cursor+=duration;
  }
  timeline.totalFrames=cursor;timeline.audioMode='voiced';
  register.eventDirection.trackSync.mode='voiced';
  retimeDirection(timeline,plan,register);
  const board=checkEventTargets(timeline,plan,register,refs);
  assert.equal(board.actions.length,10);
  assert.ok(board.actions.every(a=>a.mode==='spoken-anchor'));
  assert.equal(board.cards[0].end,board.cards[1].from);
  assert.ok(board.windows.every(w=>w.mode==='voiced-words'));
  assert.ok(board.windows.slice(0,2).every(w=>w.region===board.cards[0].box));
  const wrong=structuredClone(timeline);wrong.scenes[0].beats[2].wordIndex=wrong.scenes[0].beats[0].wordIndex;
  assert.throws(()=>checkEventTargets(wrong,plan,register,refs));
});

test('extended QA entrypoint rejects a real decoded diagnostic with a wrong second result',t=>{
  const {timeline,script,plan,register,refs}=partitionFixture(t);
  timeline.scenes.splice(1);timeline.totalFrames=timeline.scenes[0].durationInFrames;timeline.hasAudio=false;
  script.scenes.splice(1);plan.beats.splice(1);
  plan.payoff={closesQuestion:true,beat:timeline.scenes[0].id,answer:'Рычаг доходит до упора'};
  const ref=refs[timeline.scenes[0].id];Object.assign(ref,{isFallback:false,category:'test',rationale:'Диагностический эталон, не художественная приёмка'});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-multibeat-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const write=(name:string,data:any)=>fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(data));
  write('timeline',timeline);write('script',script);write('directing-plan',plan);write('visual-register',register);
  write('review-pack',{sceneReferences:{[timeline.scenes[0].id]:ref}});
  const board=checkEventTargets(timeline,plan,register,{[timeline.scenes[0].id]:ref});
  for(const good of [true,false]){
    const video=path.join(dir,good?'good.mp4':'bad.mp4');
    const filters=['drawbox=x=34:y=205:w=180:h=180:color=0x9f9f9f:t=fill'];
    for(const [i,c] of board.cards.entries()){
      // Distinct action away from the result patch, followed by a visible result.
      const [x,y,r,b]=c.box;
      const [wx,wy,wr,wb]=c.resultWitness!.box;
      const start=c.cues[0].frame,end=c.cues[1].frame;
      filters.push('drawbox=x='+x+':y='+y+':w='+(r-x)+':h=15:color=0x333333:t=fill:enable=gte(n\\,'+start+')');
      if(good||i===0)filters.push('drawbox=x='+wx+':y='+wy+':w='+(wr-wx)+':h='+(wb-wy)+':color=0x222222:t=fill:enable=gte(n\\,'+end+')');
      else filters.push('drawbox=x='+x+':y='+(y+20)+':w='+(r-x)+':h=15:color=0x222222:t=fill:enable=gte(n\\,'+end+')');
    }
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=0xf0f0f0:s=360x640:r=60:d=9',
      '-vf',filters.join(','),'-frames:v',String(timeline.totalFrames),'-c:v','libx264','-preset','ultrafast','-crf','20','-threads','2',video]);
    const out=path.join(dir,good?'good.json':'bad.json');
    const run=spawnSync(process.execPath,['scripts/review-qa-extended.mjs','--topic','kit-probe','--content',dir,
      '--timeline',path.join(dir,'timeline.json'),'--video',video,'--out',out],{encoding:'utf8'});
    assert.equal(run.status,good?0:1,run.stdout+'\n'+run.stderr);
    const report=JSON.parse(fs.readFileSync(out,'utf8'));
    if(good){
      assert.equal(report.status,'pass');assert.equal(report.checks.eventRegions.length,2);
      assert.equal(report.editorialApproval,false);
    }else{
      assert.equal(report.status,'needs-fixes');
      assert.ok(report.defects.some((d:any)=>d.code==='event-result-witness'&&d.beat===board.cards[1].id));
    }
  }
});
