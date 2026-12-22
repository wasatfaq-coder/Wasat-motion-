import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {TOLERANCE,digestFile,fingerprintFrameSource,imageRaster,lossyDifference,makeFrameReport,movieRasters,
 renderFrameWitnesses,selectWitnesses,verifyFrameReportProof,witnessWindows} from './lib/frame-determinism.mjs';

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-frame-determinism-test-'));
const config={required:true,version:1,witnesses:[{frame:5,label:'end of motion'}]};
const tl={fps:60,totalFrames:12,scenes:[{id:'one',from:0,durationInFrames:5},{id:'two',from:5,durationInFrames:7}]};
const witnesses=selectWitnesses(tl,config);
const ffmpeg=args=>execFileSync('ffmpeg',['-hide_banner','-v','error','-y',...args],{stdio:['ignore','pipe','pipe']});
try {
 assert.deepEqual(witnesses.map(x=>x.frame),[0,4,5,6,11]);
 assert.equal(witnesses[2].label,'end of motion');
 assert.deepEqual(witnessWindows(witnesses),[{from:0,through:6},{from:8,through:11}]);
 assert.throws(()=>selectWitnesses({...tl,totalFrames:10},config),/fill/);
 assert.throws(()=>selectWitnesses(tl,{...config,witnesses:[{frame:20,label:'out of episode'}]}),/inside/);
 const spread={fps:60,totalFrames:60,scenes:Array.from({length:12},(_,i)=>({id:'s'+i,from:i*5,durationInFrames:5}))};
 const cache={reused:1,rendered:11,sceneIds:['s3']};
 const allCuts=selectWitnesses(spread,config);
 assert.deepEqual(selectWitnesses(spread,config,cache),allCuts);
 for(const {from} of spread.scenes.slice(1))
  for(const f of [from-1,from,from+1])assert.ok(allCuts.some(w=>w.frame===f),'missing cut neighbour '+f);
 assert.equal(allCuts.length,35);
 assert.throws(()=>selectWitnesses(spread,config,{...cache,sceneIds:['wrong-id']}),/actual unique reused/);
 const file=path.join(tmp,'encoded.mp4');
 ffmpeg(['-f','lavfi','-i','color=c=white:size=180x320:rate=60','-frames:v','12','-c:v','libx264',
  '-pix_fmt','yuv420p','-colorspace','bt709','-an',file]);
 const encoded=movieRasters(file,witnesses);
 const root=path.join(tmp,'project');
 fs.mkdirSync(path.join(root,'src'),{recursive:true});
 const source=path.join(root,'src','index.ts');
 fs.writeFileSync(source,'initial project');
 const sourceId={root,composition:'Fixture',timeline:tl,witnesses};
 const exact={fileSha256:digestFile(file),sourceSha256:fingerprintFrameSource(sourceId)};
 const proof={...exact,witnesses,encoded,sceneIds:tl.scenes.map(s=>s.id)};
 const pristine=Buffer.alloc(TOLERANCE.width*TOLERANCE.height*3,255);
 assert.ok(lossyDifference(pristine,encoded[0]).mean<1);
 const reference=new Map(witnesses.map(w=>[w.frame,{raw:pristine,phone:pristine}]));
 const direct=new Map(witnesses.map(w=>[w.frame,pristine]));
 const mockRuntime={browserSha256:'c'.repeat(64),browserVersion:'synthetic',remotionVersion:'synthetic'};
 const report=makeFrameReport({...proof,reference,direct,...mockRuntime,cache:{reused:1,rendered:1,sceneIds:['one']}});
 assert.doesNotThrow(()=>verifyFrameReportProof({...proof,report}));
 assert.equal(report.cache.status,'cache-hit-candidate-sampled');
 assert.equal(makeFrameReport({...proof,reference,direct,...mockRuntime}).cache.status,'not-attested');
 assert.equal(makeFrameReport({...proof,reference,direct,...mockRuntime,cache:{reused:0,rendered:2,sceneIds:[]}}).cache.status,'cold-cache-candidate-sampled');
 assert.throws(()=>makeFrameReport({...proof,reference,direct,...mockRuntime,cache:{reused:1,rendered:0,sceneIds:['two']}}),/cover exactly/);
 const orderBug=new Map(direct);
 orderBug.set(5,Buffer.alloc(pristine.length,1));
 const bad=makeFrameReport({...proof,reference,direct:orderBug,...mockRuntime});
 assert.throws(()=>verifyFrameReportProof({...proof,report:bad}),/direct seek disagree at frame 5/);
 const wrong=encoded.map((b,i)=>i===2?Buffer.alloc(b.length,10):b);
 const wrongProof={...proof,encoded:wrong};
 const drift=makeFrameReport({...wrongProof,reference,direct,...mockRuntime});
 assert.throws(()=>verifyFrameReportProof({...wrongProof,report:drift}),/encoded candidate disagrees at frame 5|encoded candidate disagrees with the fresh reference at frame 5/);
 assert.throws(()=>verifyFrameReportProof({...wrongProof,report}),/exact decoded candidate/);
 const content=path.join(root,'projects','fixture','content');
 const timelinePath=path.join(root,'src','projects','fixture','data','timeline.json');
 const receipt=path.join(root,'receipt.json');
 fs.mkdirSync(content,{recursive:true});
 fs.mkdirSync(path.dirname(timelinePath),{recursive:true});
 fs.writeFileSync(timelinePath,JSON.stringify(tl));
 fs.writeFileSync(path.join(content,'visual-register.json'),JSON.stringify({frameDeterminism:config}));
 const cliPath=path.resolve('scripts/check-frame-determinism.mjs');
 const verifyCli=(options=[])=>execFileSync(process.execPath,[cliPath,'--topic','fixture','--file',file,
  '--report',receipt,'--verify-report',...options],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});
 fs.writeFileSync(receipt,JSON.stringify({...report,sourceSha256:fingerprintFrameSource({...sourceId,composition:'FixtureMain'})}));
 assert.match(verifyCli(),/sampled frames passed/);
 assert.throws(()=>verifyCli(['--cache-reused','0','--cache-rendered','2']),/reads cache provenance/);
 fs.writeFileSync(source,'changed scene');
 assert.throws(()=>verifyFrameReportProof({...proof,report,sourceSha256:fingerprintFrameSource(sourceId)}),/stale/);
 const short=path.join(tmp,'short.mp4');
 ffmpeg(['-i',file,'-frames:v','10','-c:v','copy',short]);
 assert.throws(()=>movieRasters(short,witnesses),/not every witness index/);

 const bars=path.join(tmp,'bars.png'),barsMovie=path.join(tmp,'bars.mp4');
 ffmpeg(['-f','lavfi','-i','testsrc=size=1080x1920:rate=60','-frames:v','1','-threads','1',bars]);
 ffmpeg(['-loop','1','-framerate','60','-i',bars,'-frames:v','2','-vf','scale=out_color_matrix=bt709,format=yuv420p',
  '-c:v','libx264','-threads','1','-crf','16','-colorspace','bt709',barsMovie]);
 const barsCheck=lossyDifference(imageRaster(bars,true),movieRasters(barsMovie,[{frame:1}])[0]);
 assert.ok(barsCheck.mean<1&&barsCheck.maxTileMean<4,'chroma subsampling should not falsely reject colorful encoded material');

 const chromeOnPath=(process.env.PATH??'').split(path.delimiter).map(dir=>path.join(dir,'google-chrome')).find(file=>{
  try{fs.accessSync(file,fs.constants.X_OK);return true;}catch{return false;}
 });
 const github=process.env.GITHUB_ACTIONS==='true';
 const browser=process.env.WASAT_FRAME_TEST_BROWSER||(github?chromeOnPath:null);
 if(github&&!browser)throw new Error('GitHub Actions requires real Chromium: install google-chrome or set WASAT_FRAME_TEST_BROWSER');
 if(browser){
  const entry=path.resolve('scripts/fixtures/frame-determinism/entry.tsx');
  const actual=async composition=>{
   const temp=fs.mkdtempSync(path.join(tmp,'browser-'));
   return renderFrameWitnesses({entry,composition,timeline:tl,witnesses,browser,temp,verifyFormat:false,compact:false});
  };
  const still=await actual('Stable');
  assert.ok(witnesses.every(({frame})=>still.reference.get(frame).raw.equals(still.direct.get(frame))),
   'real deterministic fixture must have identical rendered RGBA in both workflows');
  const browserRaw=path.join(tmp,'live-chromium.rgba'),browserMovie=path.join(tmp,'live-chromium.mp4');
  let heldFrame=0;
  fs.writeFileSync(browserRaw,Buffer.concat(Array.from({length:tl.totalFrames},(_,i)=>{
   if(still.reference.has(i))heldFrame=i;
   return still.reference.get(heldFrame).raw;
  })));
  ffmpeg(['-f','rawvideo','-pixel_format','rgba','-video_size','180x320','-framerate','60','-i',browserRaw,
   '-vf','scale=out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-threads','1','-crf','16',
   '-colorspace','bt709',browserMovie]);
  const liveProof={...proof,fileSha256:digestFile(browserMovie),encoded:movieRasters(browserMovie,witnesses)};
  const liveReceipt=makeFrameReport({...liveProof,...still});
  assert.doesNotThrow(()=>verifyFrameReportProof({...liveProof,report:liveReceipt}),
   'real Remotion before/after source frames must also match the encoded candidate within the declared tolerance');
  const history=await actual('Historical');
  assert.ok(witnesses.some(({frame})=>!history.reference.get(frame).raw.equals(history.direct.get(frame))),
   'real history-dependent fixture must produce a mismatch');
 }
 console.log('Frame determinism: FFmpeg fixture checks exact candidate, bounded joins, stale sources, cache provenance, history and corrupted visual evidence.'+
  (browser?' Real Chromium positive/negative fixtures passed.':' Chromium optional fixture not run; a production pass still requires the live browser.'));
} finally {fs.rmSync(tmp,{force:true,recursive:true});}
