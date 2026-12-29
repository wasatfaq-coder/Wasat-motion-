#!/usr/bin/env node
/**
 * Wave 1 / Stage 4 Extended QA Runner.
 * Runs all 6 extended checks on a real rendered 360x640 MP4 + timeline + directing plan + per-scene Anatomy refs:
 *   1) Sliding-window static-segment detection across the full video (excluding captions/footer)
 *   2) Global all-pairs repeated-composition check across all scenes
 *   3) Unified word/fragment ↔ visual-action synchronization check (silent fragments now; ASR words when MP3 arrives)
 *   4) Declared camera-angle cut checks (azimuth delta, anchor error, phase continuity)
 *   5) Per-scene Anatomy reference plate validation (styles/anatomy/refs/AnatomyUniversal-*.png)
 *   6) Beat-level hero occupancy / collapsed-scale detection inside GRAPHICS_BAND_360
 *
 * Usage:
 *   node scripts/review-qa-extended.mjs --topic SLUG [--video out/SLUG/animatic.mp4] [--out out/SLUG/qa-extended.json]
 */
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {hashFileSha256} from './lib/audio-provenance.mjs';
import {checkInventory, checkEventTargets, checkEventResultWitness, storyboardHtml} from './lib/event-board.mjs';
import {analyzeBeatRegions, auditDirectingPlan} from './lib/anatomy-directing-audit.mjs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {readSceneReferences} from './lib/review-pack.mjs';
import {
  EXTENDED_QA_SCHEMA,
  auditBeatsHeroOccupancy,
  auditSceneAnatomyRefs,
  auditWordActionSync,
  detectGlobalRepeatedCompositions,
  detectStaticRuns,
  sampleFrames360Step,
  verifyPlanViewCuts,
  probeTimeline,
} from './lib/anatomy-qa-extended.mjs';

const {values} = parseArgs({
  options: {
    topic: {type: 'string'},
    board: {type: 'string'},
    content: {type: 'string'},
    timeline: {type: 'string'},
    video: {type: 'string'},
    out: {type: 'string'},
    step: {type: 'string', default: '0.25'},
    maxStatic: {type: 'string', default: '3.6'},
  },
});

if (!values.topic) {
  console.error('Usage: node scripts/review-qa-extended.mjs --topic <slug> [--video <mp4>] [--out <json>]');
  process.exit(2);
}

const root = process.cwd();
const slug = values.topic;
const videoPath = path.resolve(root, values.video ?? `out/${slug}/animatic.mp4`);
const timelinePath = path.resolve(root, values.timeline ?? `src/projects/${slug}/data/timeline.json`);
const planPath = path.resolve(root, values.content ?? `projects/${slug}/content`, 'directing-plan.json');
const refsDir = path.resolve(root, 'styles/anatomy/refs');

const scriptPath = path.join(path.dirname(planPath), 'script.json');
const registerPath=path.join(path.dirname(planPath),'visual-register.json');
const reviewPath = path.join(path.dirname(planPath),'review-pack.json');
const outputs = [values.out, values.board].filter(Boolean).map((f) => path.resolve(f));
if (new Set([videoPath, timelinePath, planPath, scriptPath, reviewPath, registerPath, ...outputs]).size !== 6 + outputs.length)
  throw Error('Use separate paths for review outputs and inputs');
const inputs = [videoPath, timelinePath, planPath, scriptPath, reviewPath, registerPath];
const hashes = inputs.map(hashFileSha256);
const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8'));
checkInventory(timeline, JSON.parse(fs.readFileSync(scriptPath, 'utf8')));
if (timeline.audioMode === 'voiced') {
  execFileSync(
    process.execPath,
    ['scripts/vo-check.mjs', '--topic', slug, '--timeline', timelinePath, '--content', path.dirname(planPath)],
    {stdio: 'inherit'},
  );
}
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const stepSeconds = Number(values.step);
const maxStaticSeconds = Number(values.maxStatic);

const sceneRefs = readSceneReferences(path.dirname(planPath),timeline,refsDir);
const refsReport = auditSceneAnatomyRefs(sceneRefs, refsDir);


if (!Number.isFinite(maxStaticSeconds) || maxStaticSeconds <= 0) throw Error('Invalid static threshold');
const register=JSON.parse(fs.readFileSync(registerPath,'utf8'));
const {cards, probes, windows, actions, reviewPlan} = checkEventTargets(timeline, plan, register, sceneRefs);
const planReport = auditDirectingPlan(reviewPlan);
const viewCutsReport = verifyPlanViewCuts(reviewPlan);
const video = probeTimeline(videoPath, timeline);
const samples = await sampleFrames360Step(videoPath, {
  stepSeconds,
  fps: timeline.fps,
  totalFrames: timeline.totalFrames,
  probes,
});
const byFrame = new Map(samples.map((s) => [s.frame, s]));
const regions = cards.map((c) => {
  const frames = c.frames.map((f) => byFrame.get(f).rgb);
  const region=analyzeBeatRegions(...frames, [c.box], {
      sourceWidth: 360,
      sourceHeight: 640,
      graphicsBand: [16, 170, 344, 482],
    });
  if(c.resultWitness){
    const {evidence,defects}=checkEventResultWitness(c,samples);
    region.resultWitness=evidence;
    region.defects.push(...defects);
    if(!region.nodeActed||!region.nodeResulted||!region.nodeHeld)
      region.defects.push({code:'missing-event-state',message:'Missing setup/action/result/hold change on '+c.id});
  }
  return {beat:c.id,...region};
});
const staticReport = detectStaticRuns(samples, {maxStaticSeconds});

// Pick each beat's result sample for global all-pairs composition comparison
const beatFrames = reviewPlan.beats.map((b) => {
  const best = byFrame.get(b.frames[2]);
  return {
    beat: b.id,
    reprise: Boolean(b.reprise),
    allowSharedComposition: Boolean(b.allowSharedComposition),
    timeSeconds: best?.timeSeconds ?? 0,
    rgb: best?.rgb,
  };
});
// A fixed camera can legitimately remain through multiple causal events in one
// scene. Compare scene results globally, but inspect occupancy for every event.
const repeatReport = detectGlobalRepeatedCompositions(
  beatFrames.filter((_,i)=>!cards[i].scene||cards[i].final));
const occupancyReport = auditBeatsHeroOccupancy(beatFrames);

const syncReport = auditWordActionSync(windows, samples, {maxLagSeconds: 0.25});
const anchorReport = auditWordActionSync(actions, samples, {maxLagSeconds: 0.25});
if (inputs.some((file, i) => hashFileSha256(file) !== hashes[i]))
  throw Error('Inputs changed during verification');

const defects = [
  ...planReport.defects,
  ...regions.flatMap((r) => r.defects.map((d) => ({...d, beat: r.beat}))),
  ...anchorReport.defects,
  ...refsReport.defects,
  ...viewCutsReport.defects,
  ...staticReport.defects,
  ...repeatReport.defects,
  ...occupancyReport.defects,
  ...syncReport.defects,
];

const report = {
  schema: EXTENDED_QA_SCHEMA,
  topic: slug,
  editorialApproval: false,
  independentReviewRequired: true,
  sha256: hashes[0],
  timelineSha256: hashes[1],
  planSha256: hashes[2],
  scriptSha256: hashes[3],
  reviewPackSha256: hashes[4],
  registerSha256: hashes[5],
  fps: timeline.fps,
  cards,
  coverage: {
    totalFrames: timeline.totalFrames,
    packets: Number(video.nb_read_packets),
    lastSampleFrame: samples.at(-1).frame,
    probes: probes.length,
  },
  warnings: [...planReport.warnings, ...regions.flatMap((r) => r.warnings.map((w) => ({...w, beat: r.beat})))],
  video: videoPath,
  audioMode: timeline.audioMode ?? 'silent',
  status: defects.length === 0 ? 'pass' : 'needs-fixes',
  sampleCoverageComplete: true,
  samplesCount: samples.length,
  stepSeconds,
  checks: {
    staticRuns: {
      maxStaticSecondsAllowed: maxStaticSeconds,
      maxStaticSecondsObserved: staticReport.maxStaticSecondsObserved,
      runsOverLimit: staticReport.defects.length,
      runs: staticReport.runs.filter((r) => r.durationSeconds >= 1.0),
    },
    globalRepeats: {
      pairsChecked: repeatReport.pairs.length,
      defectsCount: repeatReport.defects.length,
      pairs: repeatReport.pairs,
    },
    eventRegions: regions,
    anchors: anchorReport,
    wordActionSync: {
      mode: timeline.audioMode === 'voiced' ? 'word-motion' : 'caption-motion',
      windowsChecked: syncReport.windows.length,
      syncedRatio: syncReport.syncedRatio,
      defectsCount: syncReport.defects.length,
      windows: syncReport.windows,
    },
    viewCuts: {
      checkedCount: viewCutsReport.checked.length,
      defectsCount: viewCutsReport.defects.length,
      checked: viewCutsReport.checked,
    },
    anatomyRefs: {
      scenesMapped: refsReport.count,
      missingCount: refsReport.missing.length,
      refs: sceneRefs,
    },
    heroOccupancy: {
      beatsChecked: occupancyReport.checked.length,
      defectsCount: occupancyReport.defects.length,
      minAreaFraction: occupancyReport.minAreaFraction,
      maxAreaFraction: occupancyReport.maxAreaFraction,
      beats: occupancyReport.checked,
    },
  },
  defects,
};

if (report.status==='pass') {
  const {verifyEventReceipt}=await import('./lib/event-receipt.mjs');
  verifyEventReceipt(report,timeline,JSON.parse(fs.readFileSync(scriptPath,'utf8')),plan,register);
}
if (values.board) {
  fs.mkdirSync(path.dirname(path.resolve(values.board)), {recursive: true});
  fs.writeFileSync(values.board, storyboardHtml(report, byFrame));
}
if (values.out) {
  fs.mkdirSync(path.dirname(path.resolve(values.out)), {recursive: true});
  fs.writeFileSync(path.resolve(values.out), JSON.stringify(report, null, 2) + '\n');
}

console.log(
  `Extended QA (${slug}): ${report.status.toUpperCase()} | maxStatic=${staticReport.maxStaticSecondsObserved.toFixed(2)}s | globalRepeats=${repeatReport.defects.length}/${repeatReport.pairs.length} | heroMinArea=${(occupancyReport.minAreaFraction * 100).toFixed(1)}% (${occupancyReport.defects.length} bad) | ${report.checks.wordActionSync.mode}=${syncReport.windows.filter((w) => w.synced).length}/${windows.length} | anchors=${actions.length - anchorReport.defects.length}/${actions.length} | viewCuts=${viewCutsReport.checked.length} | anatomyRefs=${refsReport.count} | defects=${defects.length} warnings=${report.warnings.length}`,
);
for (const w of report.warnings) console.log(`  [WARN:${w.code}] ${w.message}`);
for (const d of defects) {
  console.log(`  [DEFECT:${d.code}] ${d.message}`);
}
if (defects.length > 0) process.exitCode = 1;
