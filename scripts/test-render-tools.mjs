#!/usr/bin/env node
// Render diagnostic candidates only; never grant a release approval from this test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {tsImport} from 'tsx/esm/api';
import {execFileSync} from 'node:child_process';
import {bundle} from '@remotion/bundler';
import {openBrowser, selectComposition, renderMedia, renderStill} from '@remotion/renderer';
import {findBrowser} from './lib/browser.mjs';
import {readPng} from './lib/png.mjs';
import {checkSpatialVideo} from '../experiments/render-tools/check-spatial-video.mjs';
import {checkGridVideo,checkGridPixels} from '../experiments/render-tools/check-grid.mjs';

const rawExecutable = findBrowser() ?? (process.env.PATH ?? '').split(path.delimiter)
 .map(d=>path.join(d,'google-chrome')).find(file=>{
  try {fs.accessSync(file,fs.constants.X_OK);return true;} catch {return false;}
 });
assert.ok(rawExecutable,'Real Chromium required: run the existing render doctor first');
const executable=fs.realpathSync(rawExecutable);
const chromeMode=/headless[-_]shell/.test(path.basename(executable))?'headless-shell':'chrome-for-testing';
const work=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-render-tools-'));
const evidence=process.env.WASAT_SPATIAL_EVIDENCE ? path.resolve(process.env.WASAT_SPATIAL_EVIDENCE) : null;
if(evidence){fs.mkdirSync(evidence,{recursive:true});assert.equal(fs.readdirSync(evidence).length,0,'Evidence directory must be empty');}
// Chrome headless on GPU-less runners needs ANGLE's SwiftShader backend.
// The legacy --use-gl=swiftshader is not a supported implementation in Chrome 159.
const gl={gl:'swangle'};
let browser;
let experimentalUrl;
let phase="browser setup";
try {
 const empty=path.join(work,'public');fs.mkdirSync(empty);
 browser=await openBrowser('chrome',{browserExecutable:executable,chromeMode,chromiumOptions:gl,logLevel:'error'});
 const opts={puppeteerInstance:browser,chromiumOptions:gl,logLevel:'error',timeoutInMilliseconds:60_000};
 const renderSet=async(entry,ids,scale)=>{
  phase=`${entry}: bundle`;
  const start=Date.now();
  const url=await bundle({entryPoint:path.resolve(entry),outDir:path.join(work,ids[0]),publicDir:empty,onProgress:()=>{}});
  console.log(entry,'bundle ms',Date.now()-start);
  if(entry==='experiments/render-tools/index.tsx')experimentalUrl=url;
  const results=[];
  for(const id of ids){
   phase=`${id}: render clip`;
   const composition=await selectComposition({serveUrl:url,id,...opts});
   const outputLocation=path.join(work,id+'.mp4');
   const started=Date.now();
   await renderMedia({serveUrl:url,composition,outputLocation,...opts,scale,chromeMode,codec:'h264',crf:16,
    imageFormat:'png',pixelFormat:'yuv420p',muted:true,overwrite:false,concurrency:2});
   console.log(id,'render ms',Date.now()-started);
   results.push(outputLocation);
   // Retain the completed exact spatial clips even when a later gate fails.
   if(evidence&&id.startsWith('SpatialReveal'))fs.copyFileSync(outputLocation,path.join(evidence,path.basename(outputLocation)));
   if(id==='SignalGridCanvas'||id==='YokeDepth'||id==='SpatialRevealMute'||id==='SpatialRevealSvgMute'){
    const hashes=new Map();
    // Repeat non-monotonic still requests in the same browser; pixel bytes, not filenames.
    for(const [i,frame] of [0,Math.floor(composition.durationInFrames/2),composition.durationInFrames-1,0,Math.floor(composition.durationInFrames/2)].entries()){
     phase=`${id}: repeated seek, frame ${frame}, attempt ${i}`;
     const output=path.join(work,`${id}-${i}.png`);
     await renderStill({serveUrl:url,composition,output,frame,...opts,imageFormat:'png',scale:1/3,overwrite:false});
     const image=readPng(output);
     assert.equal(image.width,360);assert.equal(image.height,640);
     if(id==='SignalGridCanvas')checkGridPixels(image.rgb,frame);
     const hash=createHash('sha256').update(image.rgb).digest('hex');
     const previous=hashes.get(frame);
     if(previous&&hash!==previous.hash){
       if(evidence){
         const diagnostic=path.join(evidence,'diagnostics');fs.mkdirSync(diagnostic,{recursive:true});
         fs.copyFileSync(previous.output,path.join(diagnostic,`${id}-${frame}-first.png`));
         fs.copyFileSync(output,path.join(diagnostic,`${id}-${frame}-repeat.png`));
         const a=readPng(previous.output).rgb,b=image.rgb;
         let pixels=0,maxDelta=0,minX=360,minY=640,maxX=-1,maxY=-1;
         for(let j=0;j<a.length;j+=3){
           const delta=Math.max(...[0,1,2].map(c=>Math.abs(a[j+c]-b[j+c])));
           if(delta){pixels++;maxDelta=Math.max(maxDelta,delta);const x=j/3%360,y=Math.floor(j/3/360);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
         }
         fs.writeFileSync(path.join(diagnostic,'seek-difference.json'),JSON.stringify({id,frame,first:previous.hash,repeat:hash,changedPixels:pixels,maxDelta,bounds:[minX,minY,maxX,maxY]},null,2));
       }
       assert.equal(hash,previous.hash,`${id} frame ${frame} is not repeatable`);
     }
     hashes.set(frame,{hash,output});
    }
    assert.equal(new Set([...hashes.values()].map(v=>v.hash)).size,3,`${id} did not change across frames`);
   }
  }
  return results;
 };
 const depth=await renderSet('experiments/drive-depth/index.tsx',['YokeSvg','YokeFront','YokeDepth'],1);
 phase='mechanism all-frame checks';
 execFileSync(process.execPath,['experiments/drive-depth/check.mjs',...depth],{stdio:'inherit'});
 const [gridSvg,gridCanvas,spatialSvg,spatial3D]=await renderSet('experiments/render-tools/index.tsx',['SignalGridSvg','SignalGridCanvas','SpatialRevealSvgMute','SpatialRevealMute'],1/3);
 phase="grid all-frame checks";
 for(const file of [gridSvg,gridCanvas])checkGridVideo(file);
 phase="spatial all-frame checks";
 const spatialReports=[];
 const {spatialWitnesses}=await tsImport('../experiments/render-tools/spatial-witness.ts',import.meta.url);
 const svgWitnesses=new Map(),threeWitnesses=new Map();
 for(let frame=375;frame<=490;frame++){
   const w=spatialWitnesses(frame);svgWitnesses.set(frame,w.svg);threeWitnesses.set(frame,w.three);
 }
 for(const [file,witnesses] of [[spatialSvg,svgWitnesses],[spatial3D,threeWitnesses]])spatialReports.push({file:path.basename(file),sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex'),...await checkSpatialVideo(file,witnesses)});
 console.log('Spatial all-frame proof:',JSON.stringify(spatialReports));
 // Compare labeled and mute stills at the same authored keyframes; retain Full HD
 // evidence and exact fingerprints for the independent director review.
 const spatialUrl=experimentalUrl;
 for(const id of ['SpatialRevealSvg','SpatialReveal3D']){
   const composition=await selectComposition({serveUrl:spatialUrl,id,...opts});
   for(const frame of [0,240,420,540,839]){
     phase=`${id}: Full HD still ${frame}`;
     const output=path.join(evidence??work,`${id}-${frame}.png`);
     await renderStill({serveUrl:spatialUrl,composition,output,frame,...opts,imageFormat:'png',scale:1,overwrite:false});
     const image=readPng(output);assert.deepEqual([image.width,image.height],[1080,1920]);
   }
 }
 if(evidence)fs.writeFileSync(path.join(evidence,'proof.json'),JSON.stringify({spatialReports,source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),artisticApproval:false},null,2));
 console.log('Experimental render checks: 540 mechanism, 240 grid and 1680 spatial pictures, repeated seek stills; no artistic or release approval.');
} catch(error){
 if(evidence){
   const diagnostic=path.join(evidence,'diagnostics');fs.mkdirSync(diagnostic,{recursive:true});
   fs.writeFileSync(path.join(diagnostic,'failure.json'),JSON.stringify({phase,message:String(error),stack:error?.stack,artisticApproval:false},null,2));
 }
 throw error;
} finally {
 if(browser) await browser.close({silent:true});
 fs.rmSync(work,{recursive:true,force:true});
}
