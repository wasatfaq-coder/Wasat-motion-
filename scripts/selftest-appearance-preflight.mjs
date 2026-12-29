import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {verifyAppearance,appearanceEvidenceSha} from './lib/appearance-preflight.mjs';
import {fileSha256,handoffFile,approvedPreview} from './lib/release-handoff.mjs';

const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'wasat-appearance-')));
const put=(rel,v)=>{const f=path.join(root,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,Buffer.isBuffer(v)||typeof v==='string'?v:JSON.stringify(v));return f;};
const command=(p,args,props={})=>execFileSync(p,args,{stdio:'pipe',...props});
try {
 const slug='screens',content='projects/screens/content',scene='src/projects/screens',proof=content+'/reviews/appearance-frames',file=path.join(root,'out/screens/scene.preview.mp4');
 const views=['front','right'].map(view=>({view,source:'cert',locator:'manual figure for '+view}));
 const landmark=['silhouette','proportions','arrangement','signature-detail'].map((kind,i)=>({id:kind,kind,view:i%2?'right':'front',source:'cert',expectation:'Named silhouette and mount reference'}));
 const reg={appearancePolicyVersion:1,appearancePreflight:{required:true,version:1},anatomyStyle:{required:true},mechanismCraft:{required:true},codeOnlyVisuals:{required:true},objectBuild:{required:true},
  referenceFidelity:{required:true,objects:[{id:'display',maker:'Fixture Maker',model:'Screen Model',variant:'A',identityNote:'Side legs and mounting plate distinguish variant',role:'secondary',sources:[{id:'cert',kind:'manual',url:'https://manufacturer.example/displays/model-a.pdf',variant:'A',locator:'Manual page 3 and 4'}],views,landmarks:landmark,section:{mode:'none'}}]},
  scenes:{physical:{mode:'literal',objects:[{id:'display',model:'Display.parts.ts',role:'secondary',reality:'real'}],realObjects:['display'],realObjectViews:{display:['front','right']},visualLayers:[{id:'display',kind:'object'}]},
    diagram:{mode:'schematic',objects:[],realObjects:[],visualLayers:[{id:'cells',kind:'diagram',flatReason:'An abstract pixel grid shown apart from the physical chassis'}]}}};
 const regFile=put(content+'/visual-register.json',reg);
 put(content+'/production-scenes.json',{version:2,scenes:[{id:'physical'},{id:'diagram'}]});
 put(scene+'/data/timeline.json',{fps:60,totalFrames:60,scenes:[{id:'physical',from:0,durationInFrames:30},{id:'diagram',from:30,durationInFrames:30}]});
 const src=put(scene+'/Display.parts.ts','export const fixture=1;\n');
 fs.mkdirSync(path.dirname(file),{recursive:true});
 put('styles/anatomy/refs/AnatomyUniversal-2.png',fs.readFileSync('styles/anatomy/refs/AnatomyUniversal-2.png'));
 const selection={version:1,author:'Author',styleReference:'AnatomyUniversal-2.png',frames:[
   {scene:'physical',frame:4,file:'front.png'},{scene:'physical',frame:19,file:'right.png'},{scene:'diagram',frame:42,file:'grid.png'}]};
 const study={layer:'display',part:'foot',bounds:[20,80,122,289],projectedAspect:103/210,
   detail:[64,238],lit:[60,172],shade:[60,254],original:'dial-indicator'};
 reg.scenes.physical.constructionDetail={version:1,parts:[{layer:'display',part:'foot'}]};
 put(content+'/visual-register.json',reg);
 selection.frames[0].studies=[study];
 put(proof+'/frames.json',selection);
 const source="color=c=white:s=360x640:r=60,drawbox=x=20:y=80:w=103:h=210:color=0xc39d91:t=fill:enable='lt(n,10)',drawbox=x=75:y=80:w=103:h=210:color=0xc39d91:t=fill:enable='between(n,10,29)',drawbox=x=130:y=80:w=103:h=210:color=0xc39d91:t=fill:enable='gte(n,30)',drawbox=x=40:y=238:w=62:h=34:color=0x49302a:t=fill:enable='lt(n,10)'";
 for(const w of selection.frames) command('ffmpeg',['-v','error','-y','-f','lavfi','-i',source,
   '-vf',`select=eq(n\\,${w.frame})`,'-frames:v','1','-threads','1',path.join(root,proof,w.file)]);
 const render=(source,frames,out)=>command('ffmpeg',['-v','error','-y','-f','lavfi','-i',source,
  '-frames:v',String(frames),'-c:v','libx264','-threads','1',out]);
 render(source,60,file);
 const testStudy=(changes,expected)=>{
  put(proof+'/frames.json',{...selection,frames:[{...selection.frames[0],studies:changes},...selection.frames.slice(1)]});
  assert.throws(()=>verifyAppearance(root,slug,{identityOnly:true}),expected);
 };
 testStudy([],/missing phone study/);
 testStudy([study,study],/duplicate subject/);
 for(const [changes,expected] of [
  [{part:'unknown'},/registered construction/],
  [{original:'internal'},/original Anatomy/],
  [{projectedAspect:1},/proportions/],
  [{bounds:[0,80,102,289]},/visible contour/],
  [{detail:[24,79]},/outside the subject/],
  [{detail:[52,146]},/detail lost/],
  [{lit:study.shade,shade:study.lit},/indistinct or reversed/],
 ])testStudy([{...study,...changes}],expected);
 put(proof+'/frames.json',selection);
 // A generic plate must not stand in for every distinct scene in extended QA.
 const details={ref:'AnatomyUniversal-3.png',category:'diagram',rationale:'This reference only illustrates a layout.',isFallback:false};
 const plate=put('styles/anatomy/refs/AnatomyUniversal-3.png',fs.readFileSync('styles/anatomy/refs/AnatomyUniversal-3.png'));
 const evidenceArgs={root,slug,selection,frames:[],sceneIds:['physical','diagram'],requireSceneRefs:true};
 assert.throws(()=>appearanceEvidenceSha(evidenceArgs),/every timed scene/);
 evidenceArgs.selection={...selection,sceneReferences:{physical:details}};
 assert.throws(()=>appearanceEvidenceSha(evidenceArgs),/every timed scene/);
 evidenceArgs.selection.sceneReferences.diagram={...details,isFallback:true};
 assert.throws(()=>appearanceEvidenceSha(evidenceArgs),/not a fallback/);
 evidenceArgs.selection.sceneReferences.diagram={...details,ref:'AnatomyUniversal-2.png'};
 const mapped=appearanceEvidenceSha(evidenceArgs);
 const originalPlate=fs.readFileSync(plate);
 fs.appendFileSync(plate,'changed plate bytes');
 assert.notEqual(appearanceEvidenceSha(evidenceArgs),mapped);
 fs.writeFileSync(plate,originalPlate);
 evidenceArgs.selection.sceneReferences.physical={...details,rationale:'Changes in the reference explanation invalidate it.'};
 assert.notEqual(appearanceEvidenceSha(evidenceArgs),mapped);
 const identity=verifyAppearance(root,slug,{identityOnly:true});
 assert.throws(()=>verifyAppearance(root,slug),/appearance\.json/);
 const caps={matchesStyle:true,detailsReadable:true,supportsVisible:true,noStandIns:true,diagramHonest:true};
 const independent={name:'Reviewer',kind:'model',independent:true};
 const receipt={version:1,topic:slug,status:'pass',sourceSha256:identity.sourceSha256,evidenceSha256:identity.evidenceSha256,
   reviewer:independent,openFindings:[],scenes:[
     {id:'physical',...caps,observation:'On the phone frame the upright joins the base.',parts:[{id:'display',frame:4,matches:true,observation:'The stand joins the lower shell at the actual mount.'}]},
     {id:'diagram',...caps,observation:'The grid shows pixels, not a physical monitor.',parts:[]}],
   checks:landmark.map(l=>({object:'display',scene:'physical',frame:l.view==='front'?4:19,view:l.view,landmark:l.id,source:'cert',evidence:'Witness still compared to service diagram',observation:'The same shell landmarks appear in the same order',result:'pass'}))};
 const review=(x)=>put(content+'/reviews/appearance.json',x);
 const part=receipt.scenes[0].parts[0];
 Object.assign(part,{part:study.part,original:study.original,recognizedAs:'monitor',
   comparison:'The darker foot anchors the display like the indicator base.'});
 for(const change of [{original:'ripple-tank'},{frame:19},{recognizedAs:''},{comparison:part.observation}]){
  review({...receipt,scenes:[{...receipt.scenes[0],parts:[{...part,...change}]},receipt.scenes[1]]});
  assert.throws(()=>verifyAppearance(root,slug),/identify the subject/);
 }
 review({...receipt,reviewer:{...independent,name:'Author'}});
 assert.throws(()=>verifyAppearance(root,slug),/different from the author/);
 review({...receipt,openFindings:['Stand is floating']});
 assert.throws(()=>verifyAppearance(root,slug),/resolve open/);
 review({...receipt,scenes:[{...receipt.scenes[0],parts:[]},receipt.scenes[1]]});
 assert.throws(()=>verifyAppearance(root,slug),/subject.*not compared/);
 review({...receipt,scenes:[{...receipt.scenes[0],matchesStyle:false},receipt.scenes[1]]});
 assert.throws(()=>verifyAppearance(root,slug),/matchesStyle/);
 review({...receipt,checks:[{...receipt.checks[0],frame:5},...receipt.checks.slice(1)]});
 assert.throws(()=>verifyAppearance(root,slug),/exact witness still/);
 review({...receipt,checks:receipt.checks.slice(1)});
 assert.throws(()=>verifyAppearance(root,slug),/landmark.*no visual comparison/);
 review(receipt);
 const checked=verifyAppearance(root,slug);
 const before=fs.readFileSync(src);
 fs.appendFileSync(src,'export const layoutChanged=true;\n');
 assert.throws(()=>verifyAppearance(root,slug),/stale/);
 fs.writeFileSync(src,before);
 const png=path.join(root,proof,'right.png'),original=fs.readFileSync(png);
 fs.copyFileSync(path.join(root,proof,'front.png'),png);
 assert.throws(()=>verifyAppearance(root,slug),/duplicate picture/);
 fs.writeFileSync(png,'not a png');
 assert.throws(()=>verifyAppearance(root,slug),/PNG witness/);
 fs.writeFileSync(png,original);
 fs.writeFileSync(regFile,JSON.stringify({...reg,appearancePreflight:{required:false,version:1}}));
 assert.throws(()=>verifyAppearance(root,slug),/stay enabled/);
 fs.writeFileSync(regFile,JSON.stringify(reg));
 fs.writeFileSync(regFile,JSON.stringify({...reg,scenes:{...reg.scenes,physical:{...reg.scenes.physical,realObjects:[]}}}));
 assert.throws(()=>verifyAppearance(root,slug),/matching real\/invented/);
 fs.writeFileSync(regFile,JSON.stringify(reg));

 const sha256=await fileSha256(file);
 const general={version:1,role:'preview',status:'pass',reviewer:independent,artifacts:[{sha256}]};
 const preview={...general,topic:slug,appearance:{artifactSha256:sha256,sourceSha256:checked.sourceSha256,reviewSha256:checked.reviewSha256,
   matchesApprovedAppearance:true,observation:'The stand and casing match the approved phone-size appearance.'}};
 await assert.rejects(handoffFile(root,file,{previewReview:general}),/exact preview/);
 await assert.rejects(handoffFile(root,file,{previewReview:{...preview,topic:'renamed'}}),/conflicts/);
 assert.equal((await handoffFile(root,file,{previewReview:preview})).sha256,sha256);
 const alternate=path.join(root,'out/screens/alternate.preview.mp4');
 const checkAlternate=async pattern=>{
  const hash=await fileSha256(alternate);
  await assert.rejects(handoffFile(root,alternate,{previewReview:{...preview,artifacts:[{sha256:hash}],
   appearance:{...preview.appearance,artifactSha256:hash}}}),pattern);
 };
 render('testsrc2=s=360x640:r=60',60,alternate);
 await checkAlternate(/exact preview disagrees.*physical @ 4.*diagram @ 42/);
 // Keep the correct pictures and duration but move one picture across the exact scene sample.
 render(source.replace('gte(n,30)','gte(n,43)'),60,alternate);
 await checkAlternate(/exact preview disagrees.*diagram @ 42/);
 render(source,50,alternate); // Every witness still exists, but this is not the whole video.
 await checkAlternate(/full 60 fps timeline/);
 render(source.replace('r=60','r=30'),60,alternate);
 await checkAlternate(/full 60 fps timeline/);
 const moved=path.join(root,'same-bytes.preview.mp4');fs.copyFileSync(file,moved);
 await assert.rejects(handoffFile(root,moved,{previewReview:general}),/explicit project topic/);
 assert.equal((await handoffFile(root,moved,{previewReview:preview})).sha256,sha256);
 const stamp=put('test-preview-receipt.json',preview);
 const s=spawnSync(process.execPath,['scripts/gate-stamp.mjs','--review',stamp,file],{env:{...process.env,CLAUDE_PROJECT_DIR:root},encoding:'utf8'});
 assert.equal(s.status,0,s.stderr);
 assert.equal((await handoffFile(root,file)).sha256,sha256);
 assert.equal((await handoffFile(root,moved)).sha256,sha256);
 const oldDb=put('.claude/gate-pass.json',{[sha256]:{version:2,role:'preview',reviewer:independent,sha256}});
 await assert.rejects(handoffFile(root,file),/exact preview/);
 put('.claude/gate-pass.json',{[sha256]:await approvedPreview(file,preview,{root})});
 review({...receipt,scenes:[{...receipt.scenes[0],observation:'A new independent pass does not transfer the old handoff.'},receipt.scenes[1]]});
 await assert.rejects(handoffFile(root,file),/exact preview/);
 await assert.rejects(handoffFile(root,moved),/exact preview/);
 review(receipt);
 fs.appendFileSync(file,'mutated');
 await assert.rejects(handoffFile(root,file,{previewReview:preview}),/exact preview bytes/);
 fs.copyFileSync(moved,file);
 const sketchVideo=put('out/sketch/eskiz-forged.mp4','not a movie');
 await assert.rejects(handoffFile(root,sketchVideo),/ENOENT|strict master/);
 const sketchStill=put('out/sketch/eskiz-eye.png',original);
 const disguised=put('out/sketch/eskiz-forged.png',fs.readFileSync(moved));
 await assert.rejects(handoffFile(root,disguised),/extension must match/);
 assert.equal((await handoffFile(root,sketchStill)).role,'sketch');
 put('projects/old/content/visual-register.json',{});
 const oldFile=path.join(root,'out/old/plain.preview.mp4');fs.mkdirSync(path.dirname(oldFile),{recursive:true});fs.copyFileSync(moved,oldFile);
 assert.equal((await handoffFile(root,oldFile,{previewReview:general})).role,'preview');
 await assert.rejects(handoffFile(root,moved,{previewReview:{...general,topic:'old'}}),/canonical out/);
 const withoutPolicy={...reg};delete withoutPolicy.appearancePolicyVersion;delete withoutPolicy.appearancePreflight;
 fs.writeFileSync(regFile,JSON.stringify(withoutPolicy));
 await assert.rejects(handoffFile(root,file,{previewReview:preview}),/no longer declares/);
 fs.writeFileSync(regFile,JSON.stringify(reg));
 const wrongScope=path.join(root,'out/screens/linked.preview.mp4');fs.symlinkSync(oldFile,wrongScope);
 await assert.rejects(handoffFile(root,wrongScope,{previewReview:general}),/conflicts/);
 const disguisedLink=path.join(root,'out/sketch/eskiz-linked.png');fs.symlinkSync(file,disguisedLink);
 await assert.rejects(handoffFile(root,disguisedLink),/extension disagrees/);
 // On a scoped topic, an otherwise completed legacy-looking report is not enough.
 const final=path.join(root,'out/screens/final.mp4');fs.copyFileSync(moved,final);
 const checkNames=['release inputs','required editorial checks','whole script mapped to visual beats','topic audit','early animatic','visible motion','video stream','frame rate','frame count','audio stream','streams','faststart','motion','visual release','cover','unchanged export','promotion','Anatomy appearance'];
 const finalInfo={sha256,bytes:fs.statSync(final).size};
 const master={version:2,topic:slug,composition:'ScreensMain',disposition:'passed',audioMode:'silent',hasAudio:false,
   checks:Object.fromEntries(checkNames.map(k=>[k,{ok:true}])),files:{final:finalInfo,candidate:finalInfo}};
 put('out/screens/master-report.json',master);
 await assert.rejects(handoffFile(root,final),/current appearance receipt/);
 put('out/screens/master-report.json',{...master,appearancePreflight:checked});
 assert.equal((await handoffFile(root,final)).role,'final');
 assert.ok(oldDb);
 console.log('Appearance: physical props, exact stills, named independent review, source drift, direct/stamped preview, moved video, sketch bypass and master receipt tested.');
}finally{fs.rmSync(root,{recursive:true,force:true});}
