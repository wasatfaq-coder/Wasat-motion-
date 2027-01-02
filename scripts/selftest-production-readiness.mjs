import assert from 'node:assert/strict';
import {physicalExplanation} from './fixtures/explanation-v3.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {runMechanismInventor} from './lib/mechanism-invention-role.mjs';
import {stageRoles,runRoleReview} from './lib/independent-role-review.mjs';
import {inspectProductionReadiness} from './lib/production-readiness.mjs';
import {inspectProductionPilot} from './lib/production-pilot-media.mjs';
import {inspectAnatomyAnimaticDraft} from './lib/anatomy-animatic-media.mjs';
import {anatomyAnimaticPlanFingerprint} from './lib/anatomy-animatic.mjs';
import {digestFile} from './lib/frame-determinism.mjs';
import {verifyAppearance} from './lib/appearance-preflight.mjs';
import {renderReleaseCover} from './lib/cover-release.mjs';
import {finalReviewEvidence} from './lib/final-review-evidence.mjs';
import {handoffFile} from './lib/release-handoff.mjs';
import {proposeTopicScope,approveTopicScope,makeScopeReceipt} from './lib/topic-intake.mjs';
const tmp=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'wasat-production-flow-')));
const put=(rel,value)=>{
 const file=path.join(tmp,rel);
 fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,typeof value==='string'?value:JSON.stringify(value));return file;
};
const cwd=process.cwd();
const slug='light-test',content='projects/'+slug+'/content',sceneDir='src/projects/'+slug,timelinePath=sceneDir+'/data/timeline.json';
const regPath=content+'/visual-register.json',passFile=content+'/reviews/appearance.json',pilotPath='out/'+slug+'/pilot.mp4',animaticPath='out/'+slug+'/animatic.mp4';
const withNow=fs.readFileSync('docs/short-platform-profiles.json','utf8');
const now=JSON.parse(withNow).checkedOn;
const given={outcome:'Точка светится после переключения',sourceRefs:['verified-switch']};
const sentence='Переключение включает светящуюся точку';
const outcome='Точка становится светлой и видимой';
const before='Точка тёмная и сливается с фоном';
const one={
 id:'one',unit:'switch',hero:'dot',heroDescription:'Точка на простой схеме подключения',
 before, action:{kind:'transform',what:sentence},result:outcome,witness:'Светлая точка видна без надписи',

};
Object.assign(one,physicalExplanation(one,{question:'Почему точку стало видно?',literal:'Показать переключение на исходной схеме',comparison:'Показать две схемы рядом'}));
const tl={fps:60,totalFrames:210,audioMode:'silent',hasAudio:false,scenes:[{id:'one',from:0,durationInFrames:210}]};
const register={
 releasePolicyVersion:1,scopePolicyVersion:1,productionFlowVersion:1,appearancePolicyVersion:1,appearancePreflight:{required:true,version:1},
 explanationSelection:{required:true,version:3},mechanismInvention:{required:true,version:1},productionPilot:{required:true,version:1},
 frameDeterminism:{required:true,version:1},defectEvidence:{required:true,version:1},phoneAudioReview:{required:true,version:1},
 codeOnlyVisuals:{required:true},screenCopy:{noMetaLabels:true},referenceFidelity:{required:true,objects:[]},
 mechanismCraft:{required:true},objectBuild:{required:true},anatomyStyle:{required:true},constructionDetail:{required:true},
 facelessQA:{required:true},poseContactQA:{required:true},progression:{required:true},
 scenes:{one:{mode:'schematic',realObjects:[],objects:[],visualLayers:[{id:'pixel',kind:'diagram',flatReason:'An abstract point rather than a physical assembly'}],
  constructionDetail:{version:1,parts:[],flatReason:'A marked node in simplified electronics diagram',handoff:{kind:'new',why:'Opening diagram introduces the primary switch'}},
  scopeResults:[{unit:'switch',event:'lights',outcome:given.outcome}]}},
 eventDirection:{
  required:true,verticalStaging:true,directorCard:{required:true,finishRequired:true},demonstrations:{enabled:true},
  trackSync:{enabled:true,mode:'silent'},presentation:{enabled:true},referenceGate:{enabled:true,mode:'silent',maker:'Fixture artist'},
  storySeries:{enabled:true},animatic:{required:true},questionChain:{required:true},
  scenes:{one:{events:[{id:'lights',kind:'change',frame:25,resultFrame:60,
    change:{anchor:'dot',focus:{part:'dot'},visibleThrough:90},
    resultWitness:{part:'dot',box:[480,900,600,1020],direction:'lighter'},input:before,action:sentence,result:outcome}],
   referenceBeats:[{id:'cue',kind:'change',event:'lights',from:0,through:209,before,after:outcome}]}},
 },
};
const story={audioMode:'silent',mainClaim:'verified-switch',scenes:[{id:'one',unit:'switch',source:['verified-switch'],fragments:[]}]};
const dossier={sources:[{id:'physical-source',title:'Fixture manual',url:'https://manufacturer.example/manual',locator:'Chapter 1'}],
 verification:[{id:'verified-switch',claim:'The switch controls the lamp.',source:'physical-source',trust:'replicated',status:'verified'}]};
const cmd=(args)=>spawnSync(process.execPath,['--import','./clock.mjs',...args],{cwd:tmp,encoding:'utf8'});
const state=()=>{
 const child=cmd(['scripts/production-status.mjs','--topic',slug,'--json']);
 assert.ok(child.status===1||child.status===0,child.stderr);
 return JSON.parse(child.stdout);
};
const check=(id,re)=>{
 const status=state(); assert.equal(status.firstBlocked?.id,id,JSON.stringify(status.firstBlocked));
 if(re)assert.match(status.firstBlocked.detail,re);
 const i=status.stages.findIndex(row=>row.id===id);
 assert.ok(status.stages.slice(0,i).every(s=>s.status==='pass'));
 assert.ok(status.stages.slice(i+1).every(s=>s.status==='waiting'));
};
const render=(file,src,r,size='360x640')=>execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',src+'=s='+size+':r='+r+':d=3.5','-c:v','libx264','-threads','1',path.join(tmp,file)],{stdio:'pipe'});
try{
 const originalDate=Date;globalThis.Date=class extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return originalDate.parse(now);}};
 const proposal=proposeTopicScope({topic:'Когда загорается метка',target:'youtube-shorts',analysis:{audience:'зритель без подготовки',question:'Почему точка светится?',answer:'Её состояние зависит от переключателя.',
  units:[{id:'switch',question:'Почему эта точка светится?',dependsOn:[],narratedSeconds:2,visualSeconds:4,readHoldSeconds:1,...given}]},now});
 const approval=approveTopicScope(proposal,{option:'single',witness:proposal.fingerprint,approvedBy:'Fixture scope owner',now});
 const scope=makeScopeReceipt(approval,{slug,index:1,now});
 put('clock.mjs',`const Native=Date; globalThis.Date=class extends Native {constructor(...a){super(...(a.length?a:[${JSON.stringify(now)}]));} static now(){return Native.parse(${JSON.stringify(now)});}};`);
 fs.symlinkSync(path.join(cwd,'scripts'),path.join(tmp,'scripts'),'dir');
 put(regPath,register);check('scope',/scope-approval/);
 put(content+'/scope-approval.json',scope);check('sources',/script/);
 put(content+'/script.json',story);put(content+'/dossier.json',dossier);check('sources',/review-authors/);
 fs.symlinkSync(path.join(cwd,'.claude'),path.join(tmp,'.claude'),'dir');
 put(content+'/review-authors.json',{version:1,stages:{sources:['Fixture author'],staging:['Fixture artist','Fixture inventor'],timing:['Fixture editor']}});
 const adapter=put('fixture-review-adapter.mjs',`import fs from 'node:fs'; const r=JSON.parse(fs.readFileSync(0,'utf8'));
 console.log(JSON.stringify({version:1,requestSha256:r.requestSha256,role:r.role,stage:r.stage,status:'pass',
 reviewer:{id:'Fixture independent test runner',kind:'model',host:'synthetic test only'},executionId:r.role+'/'+r.stage,
 blockers:[],findings:r.sceneIds.flatMap(scene=>r.criteria.map(criterion=>({scene,criterion,verdict:'pass',observation:'Synthetic observation of a test fixture only',evidence:'fixture test data'})))}));`);
 const recordRoles=stage=>stageRoles[stage].forEach(role=>runRoleReview(tmp,slug,stage,role,process.execPath,[adapter]));
 check('sources',/role-sources/);recordRoles('sources');check('staging',/production-scenes/);
 put(content+'/production-scenes.json',{version:3,scenes:[one]});check('staging',/mechanism-invention/);
 const inventionAdapter=put('fixture-inventor-adapter.mjs',`import fs from 'node:fs'; const r=JSON.parse(fs.readFileSync(0,'utf8'));
 console.log(JSON.stringify({version:1,role:r.role,requestSha256:r.requestSha256,author:{id:'Fixture inventor',kind:'model',host:'synthetic test only'},executionId:'fixture-inventor-run',status:'completed',blockers:[],scenes:${JSON.stringify([{id:one.id,domain:one.explanation.domain,invention:one.invention}])}}));`);
 runMechanismInventor(tmp,slug,process.execPath,[inventionAdapter]);check('staging',/role-staging/);
 recordRoles('staging');check('timing',/timeline/);
 const inventionFile=content+'/mechanism-invention.json',inventionBytes=fs.readFileSync(path.join(tmp,inventionFile));
 put(inventionFile,{...JSON.parse(inventionBytes),executionId:'different-fixture-inventor'});check('staging',/stale/);
 fs.writeFileSync(path.join(tmp,inventionFile),inventionBytes);check('timing',/timeline/);
 put(timelinePath,tl);put(content+'/timing.json',{spokenNumbers:{}});put(content+'/directing-plan.json',{fixture:true});
 for (const policy of ['productionPilot','frameDeterminism','defectEvidence','phoneAudioReview']){
   put(regPath,{...register,[policy]:{required:false,version:1}});
   check('staging',/stale/);recordRoles('staging');
   check('timing',new RegExp(policy));
 }
 put(regPath,register);recordRoles('staging');
 put(content+'/directing-plan.json',{beats:[{events:[{},{}]}]});check('timing',/multiple visual events require/);
 put(content+'/directing-plan.json',{fixture:true});check('timing',/role-timing/);recordRoles('timing');check('pilot',/production-preflight/);
 fs.mkdirSync(path.join(tmp,'out',slug),{recursive:true});render(pilotPath,'testsrc2',30);
 const pArgs={slug,content:path.join(tmp,content),file:path.join(tmp,pilotPath),timeline:path.join(tmp,timelinePath),scene:'one'};
 const {identity,errors}=inspectProductionPilot({...pArgs,identityOnly:true});
 assert.deepEqual(errors,[]);
 const pilot={...identity,version:1,hardestBecause:'Demonstrating the explicit visible trigger in one view',
  witness:{before:{frame:5,observed:'The marker is dark on the left'},action:{frame:34,observed:'The marker brightens at the right moment'},result:{frame:89,observed:'The brighter marker is clearly visible'}},
  muteResult:'The state change reads on mute',mobileReadability:'Silhouette holds up on small screen',seamCheck:'No unintended overlap in the shape animation',
  annotationCheck:'The indicator is attached to the marker',geometry:{kind:'graphic',noMechanismReason:'A flat digital diagram models the visible state only'},
  timing:{actualRenderSeconds:3,environment:'Fixture encoder with one local thread',measuredCommand:'Recorded ffmpeg call with explicit constants',estimateMinutes:{render:[1,3],revisions:[0,2],review:[1,2]}},findings:[]};
 const pilotReceipt=content+'/reviews/production-preflight.json';put(pilotReceipt,pilot);check('animatic',/anatomy-animatic/);
 assert.throws(()=>verifyAppearance(tmp,slug,{identityOnly:true}),/animatic/);
 render(animaticPath,'testsrc',60);
 const draft=inspectAnatomyAnimaticDraft(path.join(tmp,animaticPath));
 const animatic={version:1,status:'pass',planSha256:anatomyAnimaticPlanFingerprint(register,tl),draft,
  reviewer:{name:'Second fixture reviewer',kind:'model',independent:true},
  cold:{mutedFirst:true,width:360,height:640,retelling:'A dark dot became plainly bright after the switch moved.',playback:[{from:0,through:209}]},
  sound:{actualNarration:false,playback:[],unmappedClauses:[]},
  scenes:[{id:'one',beats:[{id:'cue',visual:'state-change',observed:'The point visibly changed from dark to bright.',actionFrame:25,resultFrame:60,resultThrough:180}]}]};
 const animaticReceipt=content+'/reviews/anatomy-animatic.json';
 put(animaticReceipt,{...animatic,draft:{...draft,sha256:'f'.repeat(64)}});check('animatic',/SHA-256/);
 render(animaticPath,'testsrc',60,'640x360');
 put(animaticReceipt,{...animatic,draft:inspectAnatomyAnimaticDraft(path.join(tmp,animaticPath))});
 check('animatic',/360.640/);
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc=s=360x640:r=60:d=3.5','-f','lavfi',
   '-i','sine=f=440:r=48000:d=3.5','-c:v','libx264','-threads','1','-c:a','aac',path.join(tmp,animaticPath)],{stdio:'pipe'});
 put(animaticReceipt,{...animatic,draft:inspectAnatomyAnimaticDraft(path.join(tmp,animaticPath))});
 check('animatic',/exactly the audio tracks planned/);
 render(animaticPath,'testsrc',60);
 put(animaticReceipt,{...animatic,draft:inspectAnatomyAnimaticDraft(path.join(tmp,animaticPath))});check('appearance',/frames.json/);
 assert.equal(inspectProductionReadiness(tmp,slug).stages.at(-1).id,'animatic');
 const views=content+'/reviews/appearance-frames';
 put(views+'/frames.json',{version:1,author:'Fixture artist',styleReference:'AnatomyUniversal-2.png',frames:[{scene:'one',frame:81,file:'result.png'}]});
 put(sceneDir+'/Main.tsx','export const fixture=1;\n');
 put(sceneDir+'/covers.ts','export {COVERS} from '+JSON.stringify(path.join(cwd,'src/samples/covers.ts'))+';\n');
 put(content+'/cover.json',{variant:'b',chosen:true,approval:{variant:'b',by:'Fixture scope owner',reference:'fixture-cover-approval'}});
 fs.mkdirSync(path.join(tmp,'styles/anatomy/refs'),{recursive:true});
 fs.copyFileSync('styles/anatomy/refs/AnatomyUniversal-2.png',path.join(tmp,'styles/anatomy/refs/AnatomyUniversal-2.png'));
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=white:s=360x640','-frames:v','1','-threads','1',path.join(tmp,views,'result.png')],{stdio:'pipe'});
 const id=verifyAppearance(tmp,slug,{identityOnly:true}); assert.match(id.predecessorsSha256,/^[a-f0-9]{64}$/);
 const review={...id,version:1,status:'pass',reviewer:{name:'Appearance fixture reviewer',kind:'model',independent:true},openFindings:[],
  scenes:[{id:'one',matchesStyle:true,detailsReadable:true,supportsVisible:true,noStandIns:true,diagramHonest:true,
    observation:'The diagram preserves the intended foreground scale.',parts:[]}],checks:[]};
 put(passFile,review);check('master',/master-report/);
 const roleFile=content+'/reviews/role-sources-fact-checker.json';
 const roleReceipt=JSON.parse(fs.readFileSync(path.join(tmp,roleFile),'utf8'));
 put(roleFile,{...roleReceipt,executionId:'Different fixture execution'});check('appearance',/upstream evidence changed/);
 fs.writeFileSync(path.join(tmp,roleFile),JSON.stringify(roleReceipt,null,2)+'\n');check('master',/master-report/);
 put(pilotReceipt,{...pilot,mobileReadability:'Readability confirmed separately on a phone'});
 check('appearance',/upstream evidence changed/);
 put(pilotReceipt,pilot);check('master',/master-report/);
 const masterPath='out/'+slug+'/master-report.json',finalPath=path.join(tmp,'out',slug,'final.mp4');
 const readiness=verifyAppearance(tmp,slug);
 const checks=['release inputs','required editorial checks','whole script mapped to visual beats','topic audit','early animatic','visible motion',
   'video stream','frame rate','frame count','audio stream','streams','faststart','motion','visual release','cover','unchanged export','promotion',
   'approved learning scope','separately authored production scenes','hardest scene pilot','Anatomy appearance','frame determinism','defect evidence','phone speaker mix','current final review evidence'];
 render('out/'+slug+'/final.mp4','smptebars',60);
 const info={sha256:digestFile(finalPath),bytes:fs.statSync(finalPath).size};
 const coverPath=path.join(tmp,'out',slug,'cover.png');
 const cover=renderReleaseCover({root:tmp,topic:slug,file:coverPath,render:target=>execFileSync('ffmpeg',
   ['-v','error','-f','lavfi','-i','testsrc2=s=1080x1920','-frames:v','1','-c:v','png','-threads:v','1',target],{stdio:'pipe'})});
 const finalReview=content+'/reviews/anatomy-style.json';
 const approvedReview={status:'pass',sha256:info.sha256};
 for(const leaf of ['anatomy-style','construction-detail','defect-evidence'])put(content+'/reviews/'+leaf+'.json',approvedReview);
 put(content+'/sound-map.json',{});put('out/'+slug+'/frame-determinism.json',approvedReview);
 const finalEvidence=finalReviewEvidence({root:tmp,topic:slug,register,finalDirectory:path.dirname(finalPath),hasAudio:false});
 const master={version:2,topic:slug,composition:'LightTestMain',disposition:'passed',audioMode:'silent',hasAudio:false,
   productionScope:{fingerprint:scope.fingerprint},checks:Object.fromEntries(checks.map(k=>[k,{ok:true}])),
   files:{final:info,candidate:info,cover},appearancePreflight:readiness,finalReviewEvidence:finalEvidence};
 put(masterPath,{...master,appearancePreflight:{...readiness,predecessorsSha256:'c'.repeat(64)}});check('handoff',/current appearance receipt/);
 const omitted=structuredClone(master);delete omitted.checks['phone speaker mix'];
 put(masterPath,omitted);check('handoff',/incomplete/);
 put(masterPath,{...master,files:{final:info,candidate:info}});check('handoff',/SHA-256 of the approved cover/);
 put(masterPath,{...master,finalReviewEvidence:undefined});check('handoff',/complete current final review evidence/);
 put(masterPath,{...master,productionScope:{fingerprint:'f'.repeat(64)}});check('handoff',/approved scope disagrees/);
 put(masterPath,master);assert.equal(state().firstBlocked,null);
 put(finalReview,{status:'blocked',sha256:info.sha256});check('handoff',/final review evidence changed: Anatomy visual review/);
 put(finalReview,approvedReview);
 const newNotes=put(content+'/reviews/notes.json',[{severity:'blocker'}]);
 check('handoff',/final review evidence changed: development notes/);fs.unlinkSync(newNotes);
 const frameRecord=path.join(tmp,'out',slug,'frame-determinism.json');fs.unlinkSync(frameRecord);
 check('handoff',/missing current final review evidence: frame reproducibility/);
 put('out/'+slug+'/frame-determinism.json',approvedReview);assert.equal(state().firstBlocked,null);
 assert.deepEqual(await handoffFile(tmp,coverPath),{version:1,role:'cover',sha256:cover.sha256});
 const coverBytes=fs.readFileSync(coverPath);
 fs.appendFileSync(coverPath,'Different cover bytes');check('handoff',/complete 1080×1920 PNG/);
 await assert.rejects(handoffFile(tmp,coverPath),/complete 1080×1920 PNG/);
 fs.writeFileSync(coverPath,coverBytes);
 put(regPath,{...register,phoneAudioReview:{required:false,version:1}});
 recordRoles('staging');
 assert.throws(()=>verifyAppearance(tmp,slug),/phoneAudioReview/);
 put(regPath,register);recordRoles('staging');
 fs.appendFileSync(finalPath,'Different final bytes');check('handoff',/changed after/);
 fs.appendFileSync(path.join(tmp,animaticPath),'Different exact bytes');
 check('animatic',/SHA-256/);
 fs.appendFileSync(path.join(tmp,pilotPath),'Different pilot bytes');
 check('pilot',/exact decoded pilot/);
 assert.ok(!fs.existsSync(path.join(tmp,'out',slug,'candidate-report.json')),'status must not generate artifacts');
 console.log('Ordered production: first blocker, no later checks, canonical exact MP4, predecessor receipt drift and mutation; no status writes.');
}finally{fs.rmSync(tmp,{force:true,recursive:true});}
