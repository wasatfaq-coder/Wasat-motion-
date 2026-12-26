#!/usr/bin/env node
/**
 * Renders Stage 4 production media for a topic using the local headless Chromium binary:
 * - out/<slug>/pilot.mp4 (exact 360x640, 60 fps, single hardest scene)
 * - out/<slug>/animatic.mp4 (exact 360x640, 60 fps, full episode)
 * - out/<slug>/preview-frames/<scene>.png (exact 360x640 result stills)
 *
 * Usage:
 *   node scripts/render-stage4-media.mjs --topic <slug> --pilot-scene <sceneId> [--only pilot|animatic|stills]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import {findBrowser} from './lib/browser.mjs';
import {argOf, pascalOf, requireTopic} from './lib/topic.mjs';

const topic = requireTopic('render-stage4-media');
const pilotScene = argOf(process.argv, 'pilot-scene', null);
const only = argOf(process.argv, 'only', 'all');
if ((only === 'all' || only === 'pilot') && !pilotScene) {
  throw new Error('Pass --pilot-scene <sceneId> when rendering pilot.mp4');
}

const executable = process.env.WASAT_CHROME ?? process.env.REMOTION_BROWSER_EXECUTABLE ?? findBrowser();
if (!executable) {
  throw new Error('No Chromium executable found; configure WASAT_CHROME or check scripts/lib/browser.mjs');
}
const resolvedBrowser = fs.realpathSync(executable);
const chromeMode = /headless[-_]shell/.test(path.basename(resolvedBrowser)) ? 'headless-shell' : 'chrome-for-testing';

const compId = `${pascalOf(topic.slug)}Main`;
const timeline = JSON.parse(fs.readFileSync(topic.timeline, 'utf8'));
const register = JSON.parse(fs.readFileSync(path.join(topic.content, 'visual-register.json'), 'utf8'));
const outDir = path.resolve('out', topic.slug);
const previewDir = path.join(outDir, 'preview-frames');
fs.mkdirSync(previewDir, {recursive: true});

const tmpBundle = fs.mkdtempSync(path.join(os.tmpdir(), `wasat-bundle-${topic.slug}-`));
let browser;
const report = {
  topic: topic.slug,
  composition: compId,
  browser: resolvedBrowser,
  chromeMode,
  outputs: {},
};

try {
  const serveUrl = await bundle({
    entryPoint: path.resolve('src/index.ts'),
    outDir: path.join(tmpBundle, 'bundle'),
    publicDir: path.resolve('public'),
    onProgress: () => {},
  });
  browser = await openBrowser('chrome', {
    browserExecutable: resolvedBrowser,
    chromeMode,
    logLevel: 'error',
  });

  if (only === 'all' || only === 'pilot') {
    const pilotProps = {muteVoice: true, hideCaptions: true, onlyScenes: [pilotScene]};
    const pilotComp = await selectComposition({
      serveUrl,
      id: compId,
      inputProps: pilotProps,
      puppeteerInstance: browser,
      timeoutInMilliseconds: 30_000,
      logLevel: 'error',
    });
    const pilotOut = path.join(outDir, 'pilot.mp4');
    const t0 = Date.now();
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
      concurrency: 2,
      timeoutInMilliseconds: 30_000,
      logLevel: 'error',
    });
    const elapsedSec = Number(((Date.now() - t0) / 1000).toFixed(2));
    report.outputs.pilot = {
      file: pilotOut,
      scene: pilotScene,
      frames: pilotComp.durationInFrames,
      fps: pilotComp.fps,
      actualRenderSeconds: elapsedSec,
    };
  }

  if (only === 'all' || only === 'animatic') {
    const fullProps = {muteVoice: true, hideCaptions: true, onlyScenes: []};
    const fullComp = await selectComposition({
      serveUrl,
      id: compId,
      inputProps: fullProps,
      puppeteerInstance: browser,
      timeoutInMilliseconds: 30_000,
      logLevel: 'error',
    });
    const animaticOut = path.join(outDir, 'animatic.mp4');
    const t0 = Date.now();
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
      concurrency: 2,
      timeoutInMilliseconds: 30_000,
      logLevel: 'error',
    });
    const elapsedSec = Number(((Date.now() - t0) / 1000).toFixed(2));
    report.outputs.animatic = {
      file: animaticOut,
      frames: fullComp.durationInFrames,
      fps: fullComp.fps,
      actualRenderSeconds: elapsedSec,
    };
  }

  if (only === 'all' || only === 'stills') {
    const fullProps = {muteVoice: true, hideCaptions: true, onlyScenes: []};
    const fullComp = await selectComposition({
      serveUrl,
      id: compId,
      inputProps: fullProps,
      puppeteerInstance: browser,
      timeoutInMilliseconds: 30_000,
      logLevel: 'error',
    });
    const stills = [];
    for (const scene of timeline.scenes) {
      const ev = register.eventDirection?.scenes?.[scene.id]?.events?.[0];
      const localResult = ev?.resultFrame ?? Math.floor(scene.durationInFrames * 0.72);
      const globalFrame = Math.min(fullComp.durationInFrames - 1, scene.from + localResult);
      const outPng = path.join(previewDir, `${scene.id}-result.png`);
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
      stills.push({scene: scene.id, frame: globalFrame, file: outPng});
    }
    report.outputs.stills = stills;
  }

  console.log(JSON.stringify(report, null, 2));
} finally {
  if (browser) await browser.close({silent: true}).catch(() => {});
  fs.rmSync(tmpBundle, {recursive: true, force: true});
}
