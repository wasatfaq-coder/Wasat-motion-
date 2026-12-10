import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';

export const SCHEMA='wasat.frame-determinism.v1';
export const TOLERANCE=Object.freeze({width:180,height:320,mean:3,outlierDelta:18,outlierFraction:.025,tileMean:12,tileSide:12});
const sha=value=>createHash('sha256').update(value).digest('hex');
const isSha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const frame=n=>Number.isSafeInteger(n)&&n>=0;
const require=createRequire(import.meta.url);
const exec=(bin,args)=>execFileSync(bin,args,{maxBuffer:24*1024*1024,timeout:240_000});

export function digestFile(file) {
 const hash=createHash('sha256'),fd=fs.openSync(file,'r'),buf=Buffer.allocUnsafe(256*1024);
 try { for(let n;(n=fs.readSync(fd,buf,0,buf.length,null))>0;)hash.update(buf.subarray(0,n)); }
 finally { fs.closeSync(fd); }
 return hash.digest('hex');
}

function contiguous(timeline){
 const scenes=timeline?.scenes;
 if(timeline?.fps!==60||!frame(timeline.totalFrames)||timeline.totalFrames<3||!Array.isArray(scenes)||!scenes.length)
  throw new Error('frame check needs a completed contiguous 60 fps timeline');
 const ids=new Set();
 let next=0;
 for(const s of scenes){
  if(typeof s?.id!=='string'||!s.id||ids.has(s.id)||s.from!==next||!frame(s.durationInFrames)||s.durationInFrames<1)
   throw new Error('frame check needs unique scenes with contiguous bounds');
  ids.add(s.id); next+=s.durationInFrames;
 }
 if(next!==timeline.totalFrames)throw new Error('scene ranges do not fill the authored timeline');
 return scenes;
}

export function selectWitnesses(timeline,config={},cache=null){
 const scenes=contiguous(timeline), N=timeline.totalFrames,last=N-1;
 if(config?.version!==1||config?.required!==true)throw new Error('frame check requires a version 1 marker');
 const marked=new Map([[0,'first'],[last,'last']]);
 const cuts=scenes.slice(1).map(s=>s.from);
 // Spread tests across distant transitions; retain neighbours at both sides.
 const selected=cuts.length<=3?cuts:[cuts[0],cuts[Math.floor(cuts.length/2)],cuts.at(-1)];
 if(!selected.length)marked.set(Math.floor(last/2),'middle');
 for(const cut of selected)
  for(const [at,note] of [[cut-1,'before cut '+cut],[cut,'cut '+cut],[cut+1,'after cut '+cut]])
   if(at<N&&!marked.has(at))marked.set(at,note);
 const extras=config.witnesses??[];
 if(!Array.isArray(extras)||extras.some(x=>!frame(x?.frame)||x.frame>=N||typeof x.label!=='string'||!x.label.trim()))
  throw new Error('optional frame witnesses need a zero-based frame inside the timeline and a label');
 if(new Set(extras.map(x=>x.frame)).size!==extras.length)throw new Error('duplicate optional frame witness');
 for(const x of extras)marked.set(x.frame,x.label.trim());
 if(marked.size<3&&N>=3)marked.set(Math.floor(last/2),'middle');
 cacheLabel(cache,scenes.map(s=>s.id));
 if(cache?.reused>0){
  const reuse=new Set(cache.sceneIds);
  const hits=scenes.filter(s=>reuse.has(s.id));
  const inside=(f,s)=>f>=s.from&&f<s.from+s.durationInFrames;
  if(![...marked.keys()].some(f=>hits.some(s=>inside(f,s)))){
   if(marked.size>=12){
    const replace=[...marked.keys()].filter(f=>f!==0&&f!==last&&!extras.some(x=>x.frame===f)).at(-1);
    if(replace==null)throw new Error('reserve one witness slot for the actual reused scene');
    marked.delete(replace);
   }
   const s=hits[0];
   marked.set(s.from+Math.floor((s.durationInFrames-1)/2),'cached scene '+s.id);
  }
 }
 if(marked.size>12)throw new Error('frame check is bounded to 12 witness frames including automatic cut samples');
 return [...marked].sort(([a],[b])=>a-b).map(([frame,label])=>({frame,label}));
}

export function witnessWindows(witnesses) {
 const windows=[];
 for(const {frame:f} of witnesses){
  const from=Math.max(0,f-3),prev=windows.at(-1);
  if(prev&&from<=prev.through+1)prev.through=f;
  else windows.push({from,through:f});
 }
 return windows;
}

function sourceFiles(root,rel) {
 const file=path.join(root,rel),stat=fs.lstatSync(file);
 if(stat.isSymbolicLink())throw new Error('untracked symbolic render input: '+rel);
 if(stat.isDirectory())return fs.readdirSync(file).sort().flatMap(n=>sourceFiles(root,path.join(rel,n)));
 if(!stat.isFile())throw new Error('non-file render input: '+rel);
 return [[rel.split(path.sep).join('/'),digestFile(file)]];
}

export function fingerprintFrameSource({root,composition,timeline,witnesses}){
 const paths=['src','public','package.json','package-lock.json','tsconfig.json','remotion.config.ts'];
 const inputs=paths.filter(p=>fs.existsSync(path.join(root,p))).flatMap(p=>sourceFiles(root,p));
 return sha(JSON.stringify({schema:SCHEMA,composition,timeline,witnesses,inputs}));
}

export function imageRaster(file,small=false){
 return exec('ffmpeg',['-v','error','-xerror','-nostdin','-threads','2','-i',file,'-map','0:v:0',
  '-filter_threads','1',...(small?['-vf',`scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,scale=${TOLERANCE.width}:${TOLERANCE.height}:flags=area:in_color_matrix=bt709`]:[]),
  '-frames:v','1','-pix_fmt',small?'rgb24':'rgba','-f','rawvideo','-']);
}

export function movieRasters(file,witnesses){
 const predicate=witnesses.map(w=>`eq(n\\,${w.frame})`).join('+'),{width,height}=TOLERANCE;
 const buf=exec('ffmpeg',['-v','error','-xerror','-nostdin','-threads','2','-i',file,'-map','0:v:0','-filter_threads','1',
  '-vf',`select=${predicate},scale=${width}:${height}:flags=area:in_color_matrix=bt709`,'-fps_mode','passthrough',
  '-frames:v',String(witnesses.length),'-an','-sn','-dn','-pix_fmt','rgb24','-f','rawvideo','-']);
 const bytes=width*height*3;
 if(buf.length!==bytes*witnesses.length)throw new Error('not every witness index exists in the exact MP4');
 return witnesses.map((_,i)=>buf.subarray(i*bytes,(i+1)*bytes));
}

export function lossyDifference(raw,encoded){
 if(raw.length!==encoded.length||raw.length!==TOLERANCE.width*TOLERANCE.height*3)throw new Error('invalid reference raster size');
 let sum=0,outliers=0,maxTileMean=0;
 const {width,height,tileSide}=TOLERANCE;
 for(let top=0;top<height;top+=tileSide)
  for(let left=0;left<width;left+=tileSide){
   let tileSum=0,channels=0;
   for(let y=top;y<Math.min(top+tileSide,height);y++)
    for(let x=left;x<Math.min(left+tileSide,width);x++)
     for(let c=0;c<3;c++){
      const i=(y*width+x)*3+c,d=Math.abs(raw[i]-encoded[i]);
      sum+=d; tileSum+=d; channels++;
      if(d>TOLERANCE.outlierDelta)outliers++;
     }
   maxTileMean=Math.max(maxTileMean,tileSum/channels);
  }
 return {mean:sum/raw.length,outlierFraction:outliers/raw.length,maxTileMean};
}

function cacheLabel(cache,sceneIds) {
 if(cache==null) return 'not-attested';
 if(!frame(cache.reused)||!frame(cache.rendered)||cache.reused+cache.rendered!==sceneIds.length)
  throw new Error('cache counts must cover exactly the current timeline scenes');
 if(!Array.isArray(cache.sceneIds)||cache.sceneIds.length!==cache.reused||
  new Set(cache.sceneIds).size!==cache.reused||cache.sceneIds.some(id=>!sceneIds.includes(id)))
  throw new Error('cache receipt needs the actual unique reused scene IDs');
 return cache.reused>0?'cache-hit-candidate-sampled':'cold-cache-candidate-sampled';
}

export function makeFrameReport({fileSha256,sourceSha256,browserSha256,browserVersion,remotionVersion,witnesses,reference,direct,encoded,cache,sceneIds}){
 const frames=witnesses.map((w,i)=>{
  const raw=reference.get(w.frame),seek=direct.get(w.frame),video=encoded[i];
  if(!raw?.raw?.length||!raw?.phone?.length||!seek?.length||!video?.length)
   throw new Error('renderer did not produce the expected witness '+w.frame);
  return {...w,sequentialSha256:sha(raw.raw),isolatedSha256:sha(seek),encodedSha256:sha(video),
   ...lossyDifference(raw.phone,video)};
 });
 return {schema:SCHEMA,fileSha256,sourceSha256,browserSha256,browserVersion,remotionVersion,
  cache:cache?{...cache,status:cacheLabel(cache,sceneIds)}:{status:cacheLabel(null,sceneIds)}, frames};
}

export function verifyFrameReportProof({report,fileSha256,sourceSha256,witnesses,encoded,sceneIds}){
 if(report?.schema!==SCHEMA||report.fileSha256!==fileSha256||report.sourceSha256!==sourceSha256)
  throw new Error('frame-determinism receipt missing or stale for the exact MP4 and authored sources');
 if(!isSha(report.browserSha256)||typeof report.browserVersion!=='string'||!report.browserVersion||
  typeof report.remotionVersion!=='string'||!report.remotionVersion)
  throw new Error('frame receipt needs measured browser and Remotion runtime identity');
 const {status,reused,rendered,sceneIds:reusedIds}=report.cache??{};
 if(status!==cacheLabel(reused!=null||rendered!=null?{reused,rendered,sceneIds:reusedIds}:null,sceneIds))
  throw new Error('invalid cache provenance in frame receipt');
 if(!Array.isArray(report.frames)||report.frames.length!==witnesses.length)
  throw new Error('frame receipt does not cover every required witness');
 for(const [i,w] of witnesses.entries()){
  const x=report.frames[i];
  if(x?.frame!==w.frame||x.label!==w.label||!encoded[i]?.length||x.encodedSha256!==sha(encoded[i]))
   throw new Error('frame receipt does not bind the exact decoded candidate at index '+w.frame);
  if(!isSha(x.sequentialSha256)||x.sequentialSha256!==x.isolatedSha256)
   throw new Error('history-dependent or dropped frame: sequential and direct seek disagree at frame '+w.frame);
  if(!Number.isFinite(x.mean)||x.mean<0||x.mean>TOLERANCE.mean||!Number.isFinite(x.outlierFraction)||
   x.outlierFraction<0||x.outlierFraction>TOLERANCE.outlierFraction||!Number.isFinite(x.maxTileMean)||
   x.maxTileMean<0||x.maxTileMean>TOLERANCE.tileMean)
   throw new Error('encoded candidate disagrees with the fresh reference at frame '+w.frame);
 }
}

export async function renderFrameWitnesses({entry,composition,timeline,witnesses,browser,temp,verifyFormat=true}){
 const [{bundle},renderer]=await Promise.all([import('@remotion/bundler'),import('@remotion/renderer')]);
 let puppeteer;
 const browserPath=fs.realpathSync(browser);
 const browserVersion=exec(browserPath,['--version']).toString('utf8').trim();
 // Recent full Chrome removed --headless=old, unlike dedicated headless-shell.
 const chromeMode=/headless[-_]shell/.test(path.basename(browserPath))?'headless-shell':'chrome-for-testing';
 try{
  const serveUrl=await bundle({entryPoint:entry,outDir:path.join(temp,'bundle'),onProgress:()=>{}});
  puppeteer=await renderer.openBrowser('chrome',{browserExecutable:browserPath,chromeMode,logLevel:'error'});
  const comp=await renderer.selectComposition({serveUrl,id:composition,puppeteerInstance:puppeteer,logLevel:'error'});
  if(comp.fps!==timeline.fps||comp.durationInFrames!==timeline.totalFrames||
     (verifyFormat&&(comp.width!==1080||comp.height!==1920)))
   throw new Error('Remotion composition does not match the canonical authored timeline and format');
  const references=new Map(),direct=new Map(),want=new Set(witnesses.map(w=>w.frame));
  const common={composition:comp,serveUrl,inputProps:{},imageFormat:'png',puppeteerInstance:puppeteer,logLevel:'error'};
  for(const {from,through} of witnessWindows(witnesses)){
   const hit=new Set();
   await renderer.renderFrames({...common,muted:true,concurrency:1,outputDir:null,frameRange:[from,through],
    onStart:()=>{},onFrameUpdate:()=>{},onFrameBuffer:(buffer,f)=>{
     if(!want.has(f))return;
     if(hit.has(f)||references.has(f))throw new Error('duplicate sequential witness at frame '+f);
     hit.add(f);
     const png=path.join(temp,`sequence-${f}.png`);
     fs.writeFileSync(png,buffer);
     references.set(f,{raw:imageRaster(png),phone:imageRaster(png,true)});
    },
   });
  }
  // renderStill creates a fresh browser page per call even on a reused browser.
  for(const {frame:f} of [...witnesses].reverse()){
   const png=path.join(temp,`seek-${f}.png`);
   await renderer.renderStill({...common,frame:f,output:png});
   direct.set(f,imageRaster(png));
  }
  // The installed Chrome wrapper and payload may be distinct files.
  const sibling=path.join(path.dirname(browserPath),'chrome');
  const browserSha256=sha(JSON.stringify([digestFile(browserPath),fs.existsSync(sibling)?digestFile(sibling):null,browserVersion]));
  return {reference:references,direct,browserSha256,browserVersion,
   remotionVersion:require('@remotion/renderer/package.json').version};
 } finally {
  if(puppeteer)await puppeteer.close({silent:true});
 }
}
