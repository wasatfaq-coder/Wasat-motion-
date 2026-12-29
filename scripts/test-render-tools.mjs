#!/usr/bin/env node
// Render diagnostic candidates only; never grant a release approval from this test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {bundle} from '@remotion/bundler';
import {openBrowser, selectComposition, renderMedia, renderStill} from '@remotion/renderer';
import {findBrowser} from './lib/browser.mjs';
import {readPng} from './lib/png.mjs';
import {checkGridVideo,checkGridPixels} from '../experiments/render-tools/check-grid.mjs';

const rawExecutable = findBrowser() ?? (process.env.PATH ?? '').split(path.delimiter)
 .map(d=>path.join(d,'google-chrome')).find(file=>{
  try {fs.accessSync(file,fs.constants.X_OK);return true;} catch {return false;}
 });
assert.ok(rawExecutable,'Real Chromium required: run the existing render doctor first');
const executable=fs.realpathSync(rawExecutable);
const chromeMode=/headless[-_]shell/.test(path.basename(executable))?'headless-shell':'chrome-for-testing';
const work=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-render-tools-'));
// Chrome headless on GPU-less runners needs ANGLE's SwiftShader backend.
// The legacy --use-gl=swiftshader is not a supported implementation in Chrome 159.
const gl={gl:'swangle'};
let browser;
try {
 const empty=path.join(work,'public');fs.mkdirSync(empty);
 browser=await openBrowser('chrome',{browserExecutable:executable,chromeMode,chromiumOptions:gl,logLevel:'error'});
 const opts={puppeteerInstance:browser,chromiumOptions:gl,logLevel:'error',timeoutInMilliseconds:60_000};
 const renderSet=async(entry,ids,scale)=>{
  const start=Date.now();
  const url=await bundle({entryPoint:path.resolve(entry),outDir:path.join(work,ids[0]),publicDir:empty,onProgress:()=>{}});
  console.log(entry,'bundle ms',Date.now()-start);
  const results=[];
  for(const id of ids){
   const composition=await selectComposition({serveUrl:url,id,...opts});
   const outputLocation=path.join(work,id+'.mp4');
   const started=Date.now();
   await renderMedia({serveUrl:url,composition,outputLocation,...opts,scale,chromeMode,codec:'h264',crf:16,
    imageFormat:'png',pixelFormat:'yuv420p',muted:true,overwrite:false,concurrency:2});
   console.log(id,'render ms',Date.now()-started);
   results.push(outputLocation);
   if(id==='SignalGridCanvas'||id==='YokeDepth'){
    const hashes=new Map();
    // Repeat non-monotonic still requests in the same browser; pixel bytes, not filenames.
    for(const [i,frame] of [0,Math.floor(composition.durationInFrames/2),composition.durationInFrames-1,0,Math.floor(composition.durationInFrames/2)].entries()){
     const output=path.join(work,`${id}-${i}.png`);
     await renderStill({serveUrl:url,composition,output,frame,...opts,imageFormat:'png',scale:1/3,overwrite:false});
     const image=readPng(output);
     assert.equal(image.width,360);assert.equal(image.height,640);
     if(id==='SignalGridCanvas')checkGridPixels(image.rgb,frame);
     const hash=createHash('sha256').update(image.rgb).digest('hex');
     if(hashes.has(frame))assert.equal(hash,hashes.get(frame),`${id} frame ${frame} is not repeatable`);
     hashes.set(frame,hash);
    }
    assert.equal(new Set(hashes.values()).size,3,`${id} did not change across frames`);
   }
  }
  return results;
 };
 const depth=await renderSet('experiments/drive-depth/index.tsx',['YokeSvg','YokeFront','YokeDepth'],1);
 execFileSync(process.execPath,['experiments/drive-depth/check.mjs',...depth],{stdio:'inherit'});
 const grid=await renderSet('experiments/render-tools/index.tsx',['SignalGridSvg','SignalGridCanvas'],1/3);
 for(const file of grid)checkGridVideo(file);
 console.log('Experimental render checks: 540 mechanism and 240 grid pictures, repeated seek stills; no artistic or release approval.');
} finally {
 if(browser) await browser.close({silent:true});
 fs.rmSync(work,{recursive:true,force:true});
}
