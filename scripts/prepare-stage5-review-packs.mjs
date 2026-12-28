#!/usr/bin/env node
/**
 * Stage 5 Independent Review Pack Builder (Silent Mode with Timed Visual Captions; NO Master Render / NO Handoff).
 *
 * For each requested topic (gpu-how, majority-why, time-why), in ONE bundled Chromium session:
 *   1) Renders out/<slug>/pilot.mp4 (360x640, 60 fps, captions ON) and refreshes production-preflight.json hashes.
 *   2) Renders out/<slug>/animatic.mp4 (360x640, 60 fps, captions ON).
 *   3) Renders exact 360x640 PNG appearance witness stills (2 distinct frames per scene: action + result) into
 *      projects/<slug>/content/reviews/appearance-frames/ AND refreshes out/<slug>/preview-frames/<scene>-result.png.
 *   4) Writes projects/<slug>/content/reviews/appearance-frames/frames.json (version 1, AnatomyUniversal-2.png)
 *      and verifies every PNG decodes to 360x640 rgb24 with unique pixel hashes.
 *   5) Writes PENDING template projects/<slug>/content/reviews/appearance.template.json with exact sourceSha256
 *      and evidenceSha256 (NEVER writes or signs appearance.json!).
 *   6) Generates reviewer contact sheet out/<slug>/appearance-contact-sheet.png (result stills + AnatomyUniversal-2.png).
 *   7) Regenerates PENDING projects/<slug>/content/reviews/anatomy-animatic.template.json bound to the new animatic.mp4.
 *   8) Runs directing and localized event QA on the same MP4, including a visual storyboard.
 *
 * Usage:
 *   node scripts/prepare-stage5-review-packs.mjs --topic gpu-how
 *   node scripts/prepare-stage5-review-packs.mjs --topic gpu-how --sheets-only
 *   node scripts/prepare-stage5-review-packs.mjs --all
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync, spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {tsImport} from 'tsx/esm/api';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import {findBrowser} from './lib/browser.mjs';
import {argOf, pascalOf} from './lib/topic.mjs';
import {digestFile, fingerprintFrameSource} from './lib/frame-determinism.mjs';
import {inspectProductionPilot} from './lib/production-pilot-media.mjs';

const TOPIC_CONFIGS = {
  'gpu-how': {pilotScene: 'scene-05', styleReference: 'AnatomyUniversal-2.png', profile: 'technical'},
  'majority-why': {pilotScene: 'scene-03', styleReference: 'AnatomyUniversal-2.png', profile: 'social'},
  'time-why': {pilotScene: 'scene-02', styleReference: 'AnatomyUniversal-2.png', profile: 'abstract'},
};

const shaJson = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function decodePngDigest(file) {
  const pixels = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-xerror', '-nostdin', '-threads', '1', '-i', file, '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
    {maxBuffer: 1048576, timeout: 15000}
  );
  if (pixels.length !== 360 * 640 * 3) {
    throw new Error(`Witness still ${file} did not decode to 360x640 rgb24`);
  }
  return {
    sha256: digestFile(file),
    pixelSha256: createHash('sha256').update(pixels).digest('hex'),
  };
}

function buildPairedContactSheet(pairs, outFile) {
  const inputs = [];
  for (const p of pairs) {
    inputs.push(p.sceneFile, p.refFile);
  }
  const cols = 4;
  const rows = Math.ceil(inputs.length / cols);
  const args = ['-v', 'error', '-y'];
  for (const f of inputs) args.push('-i', f);
  const streams = inputs
    .map(
      (_, i) =>
        `[${i}:v]scale=360:640:force_original_aspect_ratio=decrease:flags=lanczos,pad=360:640:(ow-iw)/2:(oh-ih)/2:color=#F4EFE6[v${i}]`
    )
    .join(';');
  const stackInputs = inputs.map((_, i) => `[v${i}]`).join('');
  const filter = `${streams};${stackInputs}concat=n=${inputs.length}:v=1:a=0,tile=${cols}x${rows}:padding=12:margin=12:color=#E3DACD`;
  args.push('-filter_complex', filter, '-frames:v', '1', outFile);
  execFileSync('ffmpeg', args, {stdio: 'pipe', timeout: 30000});
}

async function processTopic(root, slug, serveUrl, browser, chromeMode) {
  const cfg = TOPIC_CONFIGS[slug];
  if (!cfg) throw new Error(`Unknown Stage 5 topic: ${slug}`);

  const contentDir = path.resolve(root, 'projects', slug, 'content');
  const timelinePath = path.resolve(root, 'src', 'projects', slug, 'data', 'timeline.json');
  const registerPath = path.join(contentDir, 'visual-register.json');
  const planPath = path.join(contentDir, 'production-scenes.json');
  const preflightPath = path.join(contentDir, 'reviews', 'production-preflight.json');
  const appearanceDir = path.join(contentDir, 'reviews', 'appearance-frames');
  const outDir = path.resolve(root, 'out', slug);
  const previewDir = path.join(outDir, 'preview-frames');
  const compId = `${pascalOf(slug)}Main`;

  fs.mkdirSync(appearanceDir, {recursive: true});
  fs.mkdirSync(previewDir, {recursive: true});

  const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8'));
  const register = JSON.parse(fs.readFileSync(registerPath, 'utf8'));
  const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));

  // 1. Render pilot.mp4 (captions VISIBLE in silent mode!)
  const pilotProps = {muteVoice: true, hideCaptions: false, onlyScenes: [cfg.pilotScene]};
  const pilotComp = await selectComposition({
    serveUrl,
    id: compId,
    inputProps: pilotProps,
    puppeteerInstance: browser,
    timeoutInMilliseconds: 30_000,
    logLevel: 'error',
  });
  const pilotOut = path.join(outDir, 'pilot.mp4');
  const tPilot = Date.now();
  await renderMedia({
    serveUrl,
    composition: pilotComp,
    puppeteerInstance: browser,
    chromeMode,
    inputProps: pilotProps,
    outputLocation: pilotOut,
    scale: 1 / 3,
    codec: 'h264',
    imageFormat: 'png',
    pixelFormat: 'yuv420p',
    muted: true,
    overwrite: true,
    concurrency: 3,
    timeoutInMilliseconds: 30_000,
    logLevel: 'error',
  });
  const pilotSec = Number(((Date.now() - tPilot) / 1000).toFixed(2));
  console.error(`[${slug}] pilot rendered in ${pilotSec}s`);

  // Refresh production-preflight.json with exact new hashes and render time
  const pilotId = inspectProductionPilot({
    slug,
    content: contentDir,
    file: pilotOut,
    scene: cfg.pilotScene,
    timeline: timelinePath,
    identityOnly: true,
  });
  if (pilotId.errors.length) {
    throw new Error(`${slug} pilot identity failed: ${pilotId.errors.join('; ')}`);
  }
  const preflight = JSON.parse(fs.readFileSync(preflightPath, 'utf8'));
  preflight.sha256 = pilotId.identity.sha256;
  preflight.sourceSha256 = pilotId.identity.sourceSha256;
  preflight.frames = pilotId.identity.frames;
  preflight.fps = pilotId.identity.fps;
  preflight.timing.actualRenderSeconds = pilotSec;
  preflight.timing.measuredCommand = `node scripts/prepare-stage5-review-packs.mjs --topic ${slug}`;
  fs.writeFileSync(preflightPath, JSON.stringify(preflight, null, 2) + '\n');

  // 2. Render animatic.mp4 (captions VISIBLE in silent mode!)
  const fullProps = {muteVoice: true, hideCaptions: false, onlyScenes: []};
  const fullComp = await selectComposition({
    serveUrl,
    id: compId,
    inputProps: fullProps,
    puppeteerInstance: browser,
    timeoutInMilliseconds: 30_000,
    logLevel: 'error',
  });
  const animaticOut = path.join(outDir, 'animatic.mp4');
  const tAnim = Date.now();
  await renderMedia({
    serveUrl,
    composition: fullComp,
    puppeteerInstance: browser,
    chromeMode,
    inputProps: fullProps,
    outputLocation: animaticOut,
    scale: 1 / 3,
    codec: 'h264',
    imageFormat: 'png',
    pixelFormat: 'yuv420p',
    muted: true,
    overwrite: true,
    concurrency: 3,
    timeoutInMilliseconds: 30_000,
    logLevel: 'error',
  });
  const animaticSec = Number(((Date.now() - tAnim) / 1000).toFixed(2));
  console.error(`[${slug}] animatic rendered in ${animaticSec}s (${fullComp.durationInFrames} frames)`);

  // 3. Render 2 distinct 360x640 appearance witness stills per scene (action + result)
  // Clear previous PNGs in appearance-frames to prevent stale leftovers
  for (const name of fs.readdirSync(appearanceDir)) {
    if (name.endsWith('.png')) fs.unlinkSync(path.join(appearanceDir, name));
  }

  const rawFrames = [];
  const resultFiles = [];
  for (const scene of timeline.scenes) {
    const ev = register.eventDirection?.scenes?.[scene.id]?.events?.[0];
    const localResult = ev?.resultFrame ?? Math.floor(scene.durationInFrames * 0.72);
    const localAction = Math.max(
      18,
      Math.min(localResult - 60, Math.round(((ev?.frame ?? 24) + localResult) / 2))
    );
    const pair = [
      {kind: 'action', local: localAction, file: `${scene.id}-action.png`},
      {kind: 'result', local: localResult, file: `${scene.id}-result.png`},
    ];
    for (const item of pair) {
      const globalFrame = Math.min(fullComp.durationInFrames - 1, scene.from + item.local);
      const outPng = path.join(appearanceDir, item.file);
      await renderStill({
        serveUrl,
        composition: fullComp,
        puppeteerInstance: browser,
        chromeMode,
        inputProps: fullProps,
        frame: globalFrame,
        scale: 1 / 3,
        imageFormat: 'png',
        output: outPng,
        overwrite: true,
        timeoutInMilliseconds: 30_000,
        logLevel: 'error',
      });
      if (item.kind === 'result') {
        fs.copyFileSync(outPng, path.join(previewDir, `${scene.id}-result.png`));
        resultFiles.push(outPng);
      }
      rawFrames.push({scene: scene.id, frame: globalFrame, file: item.file});
    }
  }

  const author = register.eventDirection?.referenceGate?.maker ?? 'Wasat Motion';
  const selection = {
    version: 1,
    author,
    styleReference: cfg.styleReference,
    frames: rawFrames,
  };
  fs.writeFileSync(path.join(appearanceDir, 'frames.json'), JSON.stringify(selection, null, 2) + '\n');

  // 4. Verify PNG decodes + uniqueness and compute exact appearance-preflight hashes
  const seenPixels = new Set();
  const hashedFrames = rawFrames
    .map((w) => {
      const actual = decodePngDigest(path.join(appearanceDir, w.file));
      if (seenPixels.has(actual.pixelSha256)) {
        throw new Error(`${slug}: duplicate appearance witness pixels on ${w.file}`);
      }
      seenPixels.add(actual.pixelSha256);
      return {...w, ...actual};
    })
    .sort((a, b) => a.frame - b.frame);

  const stylePath = path.resolve(root, 'styles', 'anatomy', 'refs', cfg.styleReference);
  const sourceSha256 = shaJson([
    fingerprintFrameSource({root, composition: compId, timeline, witnesses: []}),
    register,
    plan,
  ]);
  const evidenceSha256 = shaJson([slug, author, cfg.styleReference, digestFile(stylePath), hashedFrames]);

  const choreoMod = await tsImport(pathToFileURL(path.resolve(root, 'src/lib/anatomy-choreography.ts')).href, import.meta.url);
  const sceneRefPairs = timeline.scenes.map((s, idx) => {
    const info = choreoMod.sceneAnatomyRefFor(slug, s.id);
    if (!info?.ref) {
      throw new Error(`${slug}/${s.id}: missing per-scene Anatomy reference`);
    }
    const refFile = path.resolve(root, 'styles', 'anatomy', 'refs', info.ref);
    if (!fs.existsSync(refFile)) {
      throw new Error(`${slug}/${s.id}: Anatomy reference not found: ${refFile}`);
    }
    return {scene: s.id, ref: info.ref, category: info.category, rationale: info.rationale, sceneFile: resultFiles[idx], refFile};
  });

  // 5. Write PENDING appearance.template.json (NEVER sign appearance.json as author!)
  const appearanceTemplate = {
    version: 1,
    topic: slug,
    status: 'pending',
    sourceSha256,
    evidenceSha256,
    predecessorsSha256: null,
    reviewer: {
      name: null,
      kind: null,
      independent: false,
    },
    openFindings: [],
    scenes: timeline.scenes.map((s) => ({
      id: s.id,
      matchesStyle: null,
      detailsReadable: null,
      supportsVisible: null,
      noStandIns: null,
      diagramHonest: null,
      observation: null,
      parts: [],
    })),
    checks: [],
    guide: {
      note: 'Independent reviewer only. Author model must NOT set independent=true or write appearance.json.',
      styleReference: `styles/anatomy/refs/${cfg.styleReference}`,
      sceneReferences: Object.fromEntries(
        sceneRefPairs.map((p) => [p.scene, {ref: `styles/anatomy/refs/${p.ref}`, category: p.category, rationale: p.rationale}])
      ),
      witnessDirectory: `projects/${slug}/content/reviews/appearance-frames`,
      contactSheet: `out/${slug}/appearance-contact-sheet.png`,
      stepsAfterAnimaticApproval: [
        `1) Complete independent animatic review and save projects/${slug}/content/reviews/anatomy-animatic.json`,
        `2) Run: npm run stage:appearance -- --topic ${slug} --identity`,
        `3) Copy predecessorsSha256 (and verify sourceSha256/evidenceSha256) into projects/${slug}/content/reviews/appearance.json`,
        `4) Fill reviewer (independent: true), concrete observations, and boolean flags per scene`,
        `5) Verify with: npm run stage:appearance -- --topic ${slug}`,
      ],
      frames: rawFrames,
    },
  };
  fs.writeFileSync(
    path.join(contentDir, 'reviews', 'appearance.template.json'),
    JSON.stringify(appearanceTemplate, null, 2) + '\n'
  );

  // 6. Build paired reviewer contact sheet (each scene result beside its exact Anatomy reference plate)
  const sheetPath = path.join(outDir, 'appearance-contact-sheet.png');
  buildPairedContactSheet(sceneRefPairs, sheetPath);

  // 7. Regenerate anatomy-animatic.template.json from fresh animatic.mp4
  const animTemplatePath = path.join(contentDir, 'reviews', 'anatomy-animatic.template.json');
  if (fs.existsSync(animTemplatePath)) fs.unlinkSync(animTemplatePath);
  const animRes = spawnSync(
    process.execPath,
    ['scripts/review-anatomy-animatic.mjs', '--topic', slug, '--draft', animaticOut, '--template', animTemplatePath],
    {cwd: root, encoding: 'utf8'}
  );
  if (animRes.status !== 0) {
    throw new Error(`${slug} review-anatomy-animatic template failed: ${animRes.stderr || animRes.stdout}`);
  }

  // 8. Refresh directing-audit.json on the new animatic.mp4
  const auditOut = path.join(outDir, 'directing-audit.json');
  if (fs.existsSync(auditOut)) fs.unlinkSync(auditOut);
  const directingPlanPath = path.join(contentDir, 'directing-plan.json');
  const auditRes = spawnSync(
    process.execPath,
    [
      'scripts/review-directing.mjs',
      '--plan',
      directingPlanPath,
      '--video',
      animaticOut,
      '--profile',
      cfg.profile,
      '--out',
      auditOut,
    ],
    {cwd: root, encoding: 'utf8'}
  );
  if (auditRes.status !== 0) {
    throw new Error(`${slug} review:directing failed: ${auditRes.stderr || auditRes.stdout}`);
  }
  const audit = JSON.parse(fs.readFileSync(auditOut, 'utf8'));
  const board = path.join(outDir,'storyboard.html');
  const eventReport = path.join(outDir,'animatic-qa.json');
  execFileSync(process.execPath,['scripts/review-qa-extended.mjs','--topic',slug,'--video',animaticOut,
    '--out',eventReport,'--board',board],{cwd:root,stdio:['ignore','inherit','inherit']});
  const qa = JSON.parse(fs.readFileSync(eventReport,'utf8'));
  if(qa.sha256!==audit.video.sha256)throw Error('Different animatic files in directing and event reviews');

  return {
    topic: slug,
    pilot: {file: pilotOut, scene: cfg.pilotScene, seconds: pilotSec, sha256: pilotId.identity.sha256},
    animatic: {file: animaticOut, seconds: animaticSec, frames: fullComp.durationInFrames},
    appearance: {
      witnessCount: hashedFrames.length,
      styleReference: cfg.styleReference,
      sourceSha256,
      evidenceSha256,
      contactSheet: sheetPath,
    },
    directingAudit: {status:audit.status,defects:audit.defects.length},
    eventCoverage:{board,eventReport,status:qa.status,scenes:qa.cards.length,warnings:qa.warnings.length},
  };
}

async function refreshSheetsOnly(root, slug) {
  const cfg = TOPIC_CONFIGS[slug];
  if (!cfg) throw new Error(`Unknown Stage 5 topic: ${slug}`);
  const contentDir = path.resolve(root, 'projects', slug, 'content');
  const timelinePath = path.resolve(root, 'src', 'projects', slug, 'data', 'timeline.json');
  const appearanceDir = path.join(contentDir, 'reviews', 'appearance-frames');
  const tplPath = path.join(contentDir, 'reviews', 'appearance.template.json');
  const outDir = path.resolve(root, 'out', slug);
  const sheetPath = path.join(outDir, 'appearance-contact-sheet.png');

  const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8'));
  const choreoMod = await tsImport(pathToFileURL(path.resolve(root, 'src/lib/anatomy-choreography.ts')).href, import.meta.url);
  const sceneRefPairs = timeline.scenes.map((s) => {
    const info = choreoMod.sceneAnatomyRefFor(slug, s.id);
    if (!info?.ref) throw new Error(`${slug}/${s.id}: missing per-scene Anatomy reference`);
    const refFile = path.resolve(root, 'styles', 'anatomy', 'refs', info.ref);
    if (!fs.existsSync(refFile)) throw new Error(`${slug}/${s.id}: Anatomy reference not found: ${refFile}`);
    const sceneFile = path.join(appearanceDir, `${s.id}-result.png`);
    if (!fs.existsSync(sceneFile)) throw new Error(`${slug}/${s.id}: result still not found: ${sceneFile}`);
    return {scene: s.id, ref: info.ref, category: info.category, rationale: info.rationale, sceneFile, refFile};
  });

  buildPairedContactSheet(sceneRefPairs, sheetPath);

  const tpl = JSON.parse(fs.readFileSync(tplPath, 'utf8'));
  tpl.guide.sceneReferences = Object.fromEntries(
    sceneRefPairs.map((p) => [p.scene, {ref: `styles/anatomy/refs/${p.ref}`, category: p.category, rationale: p.rationale}])
  );
  fs.writeFileSync(tplPath, JSON.stringify(tpl, null, 2) + '\n');

  return {topic: slug, contactSheet: sheetPath, pairs: sceneRefPairs.map((p) => `${p.scene}:${p.ref}`)};
}

async function main() {
  const root = process.cwd();
  const single = argOf(process.argv, 'topic', null);
  const all = process.argv.includes('--all');
  const sheetsOnly = process.argv.includes('--sheets-only');
  const topics = all ? Object.keys(TOPIC_CONFIGS) : single ? [single] : [];
  if (!topics.length) {
    throw new Error('Usage: node scripts/prepare-stage5-review-packs.mjs --topic <slug> | --all [--sheets-only]');
  }

  if (sheetsOnly) {
    const summary = [];
    for (const slug of topics) {
      summary.push(await refreshSheetsOnly(root, slug));
    }
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  const executable = process.env.WASAT_CHROME ?? process.env.REMOTION_BROWSER_EXECUTABLE ?? findBrowser();
  if (!executable) throw new Error('No Chromium executable found');
  const resolvedBrowser = fs.realpathSync(executable);
  const chromeMode = /headless[-_]shell/.test(path.basename(resolvedBrowser)) ? 'headless-shell' : 'chrome-for-testing';
  const tmpBundle = fs.mkdtempSync(path.join(os.tmpdir(), 'wasat-stage5-bundle-'));
  let browser;

  try {
    const serveUrl = await bundle({
      entryPoint: path.resolve(root, 'src/index.ts'),
      outDir: path.join(tmpBundle, 'bundle'),
      publicDir: path.resolve(root, 'public'),
      onProgress: () => {},
    });
    browser = await openBrowser('chrome', {
      browserExecutable: resolvedBrowser,
      chromeMode,
      logLevel: 'error',
    });

    const summary = [];
    for (const slug of topics) {
      summary.push(await processTopic(root, slug, serveUrl, browser, chromeMode));
    }
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    if (browser) await browser.close({silent: true}).catch(() => {});
    fs.rmSync(tmpBundle, {recursive: true, force: true});
  }
}

main().catch((e) => {
  console.error('prepare-stage5-review-packs:', e.message);
  process.exitCode = 1;
});
