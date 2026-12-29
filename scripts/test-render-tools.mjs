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
import {createSpatialProofBatch} from './lib/spatial-proof-batch.mjs';
import {seekProofSchedule,assertDistinctSeekStates} from './lib/spatial-seek-proof.mjs';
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
// Vector-only compositions use a separate CPU raster/compositing path for
// the actual movie and all stills. Do not mix this with the WebGL renderer.
const svgRaster={gl:'swangle',flags:{'disable-gpu-rasterization':true,'disable-gpu-compositing':true}};
const isSpatialSvg=id=>id==='SpatialRevealSvgMute'||id==='SpatialRevealSvg';
let browser,vectorBrowser;
let experimentalUrl;
let phase="browser setup";
const batch=createSpatialProofBatch({getPhase:()=>phase,onFailure:f=>console.error('Spatial proof failure:',f.phase,f.message)});
const attempt=(label,check)=>{phase=label;return batch.attempt(label,check);};
try {
 const empty=path.join(work,'public');fs.mkdirSync(empty);
 browser=await openBrowser('chrome',{browserExecutable:executable,chromeMode,chromiumOptions:gl,logLevel:'error'});
 const optsFor=async id=>{
   const vector=isSpatialSvg(id);
   if(vector&&!vectorBrowser)vectorBrowser=await openBrowser('chrome',{browserExecutable:executable,chromeMode,chromiumOptions:svgRaster,logLevel:'error'});
   return {puppeteerInstance:vector?vectorBrowser:browser,chromiumOptions:vector?svgRaster:gl,logLevel:'error',timeoutInMilliseconds:60_000};
 };
 const renderSet=async(entry,ids,scale)=>{
  phase=`${entry}: bundle`;
  const start=Date.now();
  const url=await attempt(phase,()=>bundle({entryPoint:path.resolve(entry),outDir:path.join(work,ids[0]),publicDir:empty,onProgress:()=>{}}));
  if(!url)return ids.map(()=>undefined);
  console.log(entry,'bundle ms',Date.now()-start);
  if(entry==='experiments/render-tools/index.tsx')experimentalUrl=url;
  const results=[];
  for(const id of ids){
   phase=`${id}: render clip`;
   const opts=await attempt(id+': browser profile',()=>optsFor(id));
   if(!opts){results.push(undefined);continue;}
   const composition=await attempt(phase,()=>selectComposition({serveUrl:url,id,...opts}));
   if(!composition){results.push(undefined);continue;}
   const outputLocation=path.join(work,id+'.mp4');
   const started=Date.now();
   const rendered=await attempt(phase,async()=>{
     await renderMedia({serveUrl:url,composition,outputLocation,...opts,scale,chromeMode,codec:'h264',crf:16,
      imageFormat:'png',pixelFormat:'yuv420p',muted:true,overwrite:false,concurrency:2});
     console.log(id,'render ms',Date.now()-started);
     // Keep the exact clip even when a separate seek or pixel check fails.
     if(evidence&&id.startsWith('SpatialReveal'))fs.copyFileSync(outputLocation,path.join(evidence,path.basename(outputLocation)));
     return outputLocation;
   });
   results.push(rendered);
   if(id==='SignalGridCanvas'||id==='YokeDepth'||id==='SpatialRevealMute'||id==='SpatialRevealSvgMute'){
    await attempt(`${id}: repeat seeks`,async()=>{
    const hashes=new Map();
     const {distinct,frames}=seekProofSchedule(id,composition.durationInFrames);
    // Repeat non-monotonic still requests in the same browser; pixel bytes, not filenames.
    for(const [i,frame] of frames.entries()){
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
         fs.writeFileSync(path.join(diagnostic,`${id}-${frame}-seek-difference.json`),JSON.stringify({id,frame,first:previous.hash,repeat:hash,changedPixels:pixels,maxDelta,bounds:[minX,minY,maxX,maxY]},null,2));
       }
       assert.equal(hash,previous.hash,`${id} frame ${frame} is not repeatable`);
     }
     hashes.set(frame,{hash,output});
    }
    phase=`${id}: distinct authored phases`;
     assertDistinctSeekStates(id,hashes,distinct);
    });
   }
  }
  return results;
 };
 const depth=await renderSet('experiments/drive-depth/index.tsx',['YokeSvg','YokeFront','YokeDepth'],1);
 phase='mechanism all-frame checks';
 await attempt(phase,()=>{assert.ok(depth.every(Boolean),'All three mechanism clips required');execFileSync(process.execPath,['experiments/drive-depth/check.mjs',...depth],{stdio:'inherit'});});
 const [gridSvg,gridCanvas,spatialSvg,spatial3D]=await renderSet('experiments/render-tools/index.tsx',['SignalGridSvg','SignalGridCanvas','SpatialRevealSvgMute','SpatialRevealMute'],1/3);
 phase="grid all-frame checks";
 for(const [id,file] of [['SignalGridSvg',gridSvg],['SignalGridCanvas',gridCanvas]])await attempt(id+': all-frame grid proof',()=>{assert.ok(file,'Clip unavailable');return checkGridVideo(file);});
 phase="spatial all-frame checks";
 const spatialReports=[];
 const {spatialWitnesses}=await tsImport('../experiments/render-tools/spatial-witness.ts',import.meta.url);
 const svgWitnesses=new Map(),threeWitnesses=new Map();
 for(let frame=375;frame<=490;frame++){
   const w=spatialWitnesses(frame);svgWitnesses.set(frame,w.svg);threeWitnesses.set(frame,w.three);
 }
 for(const [id,file,witnesses] of [['SpatialRevealSvgMute',spatialSvg,svgWitnesses],['SpatialRevealMute',spatial3D,threeWitnesses]]){
   const report=await attempt(id+': all-frame spatial proof',async()=>{
     assert.ok(file,'Clip unavailable');
     return {file:path.basename(file),sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex'),...await checkSpatialVideo(file,witnesses)};
   });
   if(report)spatialReports.push(report);
 }
 console.log('Spatial all-frame proof:',JSON.stringify(spatialReports));
 // Compare labeled and mute stills at the same authored keyframes; retain Full HD
 // evidence and exact fingerprints for the independent director review.
 const spatialUrl=experimentalUrl;
 for(const id of ['SpatialRevealSvg','SpatialReveal3D']){
   const opts=await attempt(id+': browser profile',()=>optsFor(id));
   if(!opts)continue;
   const composition=await attempt(id+': select Full HD composition',()=>selectComposition({serveUrl:spatialUrl,id,...opts}));
   if(!composition)continue;
   for(const frame of [0,240,420,540,839])await attempt(`${id}: Full HD still ${frame}`,async()=>{
     const output=path.join(evidence??work,`${id}-${frame}.png`);
     await renderStill({serveUrl:spatialUrl,composition,output,frame,...opts,imageFormat:'png',scale:1,overwrite:false});
     const image=readPng(output);assert.deepEqual([image.width,image.height],[1080,1920]);
   });
 }
 phase='aggregate independent spatial checks';batch.assertComplete();
 if(evidence)fs.writeFileSync(path.join(evidence,'proof.json'),JSON.stringify({spatialReports,rasterProfiles:{svg:svgRaster,webgl:gl},source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),artisticApproval:false},null,2));
 console.log('Experimental render checks: 540 mechanism, 240 grid and 1680 spatial pictures, repeated seek stills; no artistic or release approval.');
} catch(error){
 if(evidence){
   const diagnostic=path.join(evidence,'diagnostics');fs.mkdirSync(diagnostic,{recursive:true});
   fs.writeFileSync(path.join(diagnostic,'failure.json'),JSON.stringify({phase,message:String(error),stack:error?.stack,failures:batch.failures,artisticApproval:false},null,2));
 }
 throw error;
} finally {
 if(vectorBrowser) await vectorBrowser.close({silent:true});
 if(browser) await browser.close({silent:true});
 fs.rmSync(work,{recursive:true,force:true});
}
