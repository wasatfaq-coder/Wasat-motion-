#!/usr/bin/env node
/**
 * Wave 1 / Stage 4 Extended QA Runner.
 * Runs all 6 extended checks on a real rendered 360x640 MP4 + timeline + directing plan + per-scene Anatomy refs:
 *   1) Sliding-window static-segment detection across the full video (excluding captions/footer)
 *   2) Global all-pairs repeated-composition check across all scenes
 *   3) Unified word/fragment ↔ visual-action synchronization check (silent fragments now; ASR words when MP3 arrives)
 *   4) Real camera-angle cut verification (azimuth delta, anchor error, phase continuity)
 *   5) Per-scene Anatomy reference plate validation (styles/anatomy/refs/AnatomyUniversal-*.png)
 *   6) Beat-level hero occupancy / collapsed-scale detection inside GRAPHICS_BAND_360
 *
 * Usage:
 *   node scripts/review-qa-extended.mjs --topic gpu-how [--video out/gpu-how/animatic.mp4] [--out out/gpu-how/qa-extended.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {tsImport} from 'tsx/esm/api';
import {pathToFileURL} from 'node:url';
import {
  EXTENDED_QA_SCHEMA,
  auditBeatsHeroOccupancy,
  auditSceneAnatomyRefs,
  auditWordActionSync,
  detectGlobalRepeatedCompositions,
  detectStaticRuns,
  sampleFrames360Step,
  verifyPlanViewCuts,
  windowsFromTimeline,
} from './lib/anatomy-qa-extended.mjs';

const {values} = parseArgs({
  options: {
    topic: {type: 'string'},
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
const timelinePath = path.resolve(root, `src/projects/${slug}/data/timeline.json`);
const planPath = path.resolve(root, `projects/${slug}/content/directing-plan.json`);
const refsDir = path.resolve(root, 'styles/anatomy/refs');

const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8'));
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const choreoMod = await tsImport(pathToFileURL(path.resolve(root, 'src/lib/anatomy-choreography.ts')).href, import.meta.url);

const stepSeconds = Number(values.step);
const maxStaticSeconds = Number(values.maxStatic);

const sceneRefs = Object.fromEntries(
  (timeline.scenes ?? []).map((s) => [s.id, choreoMod.sceneAnatomyRefFor(slug, s.id)]),
);
const refsReport = auditSceneAnatomyRefs(sceneRefs, refsDir);
const viewCutsReport = verifyPlanViewCuts(plan);

const samples = await sampleFrames360Step(videoPath, {stepSeconds, maxSamples: 400});
const staticReport = detectStaticRuns(samples, {maxStaticSeconds});

// Pick each beat's result sample for global all-pairs composition comparison
const beatFrames = (plan.beats ?? []).map((b) => {
  const targetSec = typeof b.resultSeconds === 'number' ? b.resultSeconds : (b.endSeconds ?? 1) - 0.5;
  let best = samples[0];
  let bestDist = Infinity;
  for (const s of samples) {
    const d = Math.abs(s.timeSeconds - targetSec);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return {
    beat: b.id,
    reprise: Boolean(b.reprise),
    allowSharedComposition: Boolean(b.allowSharedComposition),
    timeSeconds: best?.timeSeconds ?? 0,
    rgb: best?.rgb,
  };
});
const repeatReport = detectGlobalRepeatedCompositions(beatFrames);
const occupancyReport = auditBeatsHeroOccupancy(beatFrames);

const windows = windowsFromTimeline(timeline);
const syncReport = auditWordActionSync(windows, samples, {maxLagSeconds: 0.75});

const defects = [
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
  video: videoPath,
  audioMode: timeline.audioMode ?? 'silent',
  status: defects.length === 0 ? 'pass' : 'needs-fixes',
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
    wordActionSync: {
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

if (values.out) {
  fs.mkdirSync(path.dirname(path.resolve(values.out)), {recursive: true});
  fs.writeFileSync(path.resolve(values.out), JSON.stringify(report, null, 2) + '\n');
}

console.log(
  `Extended QA (${slug}): ${report.status.toUpperCase()} | maxStatic=${staticReport.maxStaticSecondsObserved.toFixed(2)}s | globalRepeats=${repeatReport.defects.length}/${repeatReport.pairs.length} | heroMinArea=${(occupancyReport.minAreaFraction * 100).toFixed(1)}% (${occupancyReport.defects.length} bad) | wordSync=${Math.round(syncReport.syncedRatio * 100)}% | viewCuts=${viewCutsReport.checked.length} | anatomyRefs=${refsReport.count} | defects=${defects.length}`,
);
for (const d of defects) {
  console.log(`  [DEFECT:${d.code}] ${d.message}`);
}
if (defects.length > 0) process.exitCode = 1;
