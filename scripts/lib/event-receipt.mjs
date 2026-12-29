import {isDeepStrictEqual} from 'node:util';
import {compileEventBoard,checkInventory} from './event-board.mjs';
import {samplingPlan,EXTENDED_QA_SCHEMA,verifyPlanViewCuts} from './anatomy-qa-extended.mjs';

// A pass flag and the right video hash alone say nothing about what ran.
// Rebuild the expected scene, sample, cue and caption inventories on handoff.
export function verifyEventReceipt(qa,timeline,script,plan) {
  const expect=(ok,what)=>{ if(!ok) throw Error('Incomplete event coverage: '+what); };
  checkInventory(timeline,script);
  const c=qa?.checks, n=timeline.scenes.length;
  expect(qa?.schema===EXTENDED_QA_SCHEMA && qa.status==='pass' && qa.sampleCoverageComplete===true &&
    qa.fps===timeline.fps && qa.audioMode===timeline.audioMode && Array.isArray(qa.defects) && !qa.defects.length &&
    qa.editorialApproval===false && qa.independentReviewRequired===true && c, 'report');
  const refs=c.anatomyRefs;
  expect(refs?.scenesMapped===n && refs.missingCount===0 && Object.keys(refs.refs??{}).length===n,'references');
  const {cards,probes,actions,windows}=compileEventBoard(timeline,plan,refs.refs);
  expect(isDeepStrictEqual(qa.cards,JSON.parse(JSON.stringify(cards))),'scene cards');
  const {frames}=samplingPlan({...timeline,probes,stepSeconds:qa.stepSeconds});
  const coverage=qa.coverage;
  expect(Number.isFinite(qa.stepSeconds) && coverage?.packets===timeline.totalFrames &&
    coverage.totalFrames===timeline.totalFrames && coverage.lastSampleFrame===timeline.totalFrames-1 &&
    coverage.probes===probes.length && qa.samplesCount===frames.length,'time range');
  for(const [name,expected,check] of [['actions',actions,c.anchors],['captions',windows,c.wordActionSync]]) {
    expect(expected.length>0 && check?.syncedRatio===1 && Array.isArray(check.windows) &&
      check.windows.length===expected.length && expected.every((w,i)=>{
        const r=check.windows[i];
        return r?.synced===true && r.id===w.id && r.mode===w.mode &&
          r.startSeconds===Number(w.startSeconds.toFixed(3)) && r.endSeconds===Number(w.endSeconds.toFixed(3));
      }),name);
  }
  expect(c.wordActionSync.windowsChecked===windows.length && c.wordActionSync.defectsCount===0 &&
    Array.isArray(c.anchors.defects) && !c.anchors.defects.length,'timing');
  expect(c.eventRegions?.length===n && c.heroOccupancy?.beatsChecked===n && c.heroOccupancy.beats?.length===n &&
    cards.every(({id},i)=>c.eventRegions[i]?.beat===id && c.eventRegions[i].defects?.length===0 &&
      c.heroOccupancy.beats[i]?.beat===id && c.heroOccupancy.beats[i].ok===true),'visual regions');
  const cuts=verifyPlanViewCuts(plan);
  expect(!cuts.defects.length && c.viewCuts?.checkedCount===cuts.checked.length &&
    isDeepStrictEqual(c.viewCuts.checked,cuts.checked),'view cuts');
  const pairs=c.globalRepeats;
  expect(c.staticRuns?.runsOverLimit===0 && pairs?.pairsChecked===n*(n-1)/2 && pairs.pairs?.length===pairs.pairsChecked &&
    pairs.defectsCount===0,'composition');
  let index=0;
  for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){
    const pair=pairs.pairs[index++];
    expect(pair?.fromBeat===cards[i].id && pair.toBeat===cards[j].id && pair.repeated===false,'scene pair');
  }
}
