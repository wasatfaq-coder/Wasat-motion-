#!/usr/bin/env node
// Master pipeline (MASTER_PROMPT_FINAL §14, §16): render video and audio, two-pass loudnorm to −14 LUFS with a
// true-peak check on the ENCODED AAC (retries with more headroom), format checks, faststart, cover, JSON report.
//
//   node scripts/master.mjs --topic <slug>                    # <Slug>Main + <Slug>Cover, src/projects/<slug>/data/timeline.json, out/<slug>
//   node scripts/master.mjs --skip-render                     # reuse out/master_video.mp4 and out/master_audio.wav
//
// Writes candidate.mp4, cover.png and candidate-report.json. A passed master emits a separate master-report.json.
// The default strict path needs approved preparation; only exact independent review promotes final.mp4.
// --verify-existing [--file candidate.mp4] verifies existing bytes without rendering or re-encoding.
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {findBrowser} from './lib/browser.mjs';
import {pascalOf,requireTopic} from './lib/topic.mjs';
import {assertTopicNotDeferred} from './lib/topic-draft-policy.mjs';
import {inspectExportMotion} from './lib/export-motion.mjs';
import {releaseInputProblems} from './lib/release-inputs.mjs';
import {renderHash} from './check-reference-release.mjs';
import {checkAnatomyAnimatic} from './lib/anatomy-animatic.mjs';
import {runMotionAutoReview} from './lib/anatomy-motion-auto-review.mjs';
import {hashDecodedAudioSha256} from './lib/audio-provenance.mjs';
import {releaseScope,scopeCoverageProblems} from './lib/topic-intake.mjs';
import {productionStagingProblems,newExplanationTopic} from './lib/production-staging.mjs';
import {hasInventionPolicy,verifyMechanismInventionStage,verifyInventionCraftBindings} from './lib/mechanism-invention-role.mjs';
import {productionFlowPolicy} from './lib/production-readiness.mjs';
import {renderReleaseCover,verifyReleaseCover} from './lib/cover-release.mjs';
import {finalReviewEvidence,verifyFinalReviewEvidence} from './lib/final-review-evidence.mjs';
import {appearancePolicy,verifyAppearance} from './lib/appearance-preflight.mjs';
import {checkConstructionDetailPlan} from './lib/anatomy-construction-detail.mjs';
import {anatomyReleaseProofProblems,anatomyReleaseSpeechProblems,promoteReviewedExport} from './lib/anatomy-release-proof.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
if (process.argv.includes('--candidate')) throw new Error('master requires separately authored production scenes and an exact reviewed animatic; --candidate cannot bypass those checks');
const TOPIC = requireTopic('master');
assertTopicNotDeferred(process.cwd(), TOPIC.slug);
// Pin the CLI (video, audio, stills) and frame verification to the same executable.
const selectedBrowser = arg('cache-browser', findBrowser());
if (selectedBrowser) process.env.WASAT_CHROME = path.resolve(selectedBrowser);
const COMP = TOPIC.comp;
// a topic's cover is <Slug>Cover next to <Slug>Main; its variant is the one the user chose (projects/<slug>/content/cover.json)
const COVER = TOPIC.cover;
const TIMELINE = TOPIC.timeline;
const readOptional = file => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
const referenceRegister = readOptional(path.join(TOPIC.content, 'visual-register.json'));
if (!referenceRegister) throw new Error('topic visual register is missing; stop before rendering');
const receipt = readOptional(path.join(TOPIC.content,'scope-approval.json'));
const canonicalContent = path.join('projects',TOPIC.slug,'content');
const canonicalRegister = readOptional(path.join(canonicalContent,'visual-register.json'));
if(canonicalRegister&&newExplanationTopic(TOPIC.slug)&&canonicalRegister.productionFlowVersion!==1)
  throw new Error('new canonical topics cannot opt out of the mandatory production workflow and explanation v3');
const orderedProduction=productionFlowPolicy(canonicalRegister)||productionFlowPolicy(referenceRegister);
if(orderedProduction&&!productionFlowPolicy(canonicalRegister))throw new Error('ordered production requires the canonical workflow policy');
const scoped = orderedProduction || referenceRegister.scopePolicyVersion === 1 || canonicalRegister?.scopePolicyVersion === 1 || !!receipt;
if (scoped && (TOPIC.comp !== `${pascalOf(TOPIC.slug)}Main` ||
    path.resolve(TOPIC.content) !== path.resolve(canonicalContent) ||
    path.resolve(TIMELINE) !== path.resolve('src','projects',TOPIC.slug,'data','timeline.json')))
  throw new Error('approved scope must use the canonical topic composition, content and timeline; input overrides are for legacy review only');
if(orderedProduction&&(path.resolve(TOPIC.scenes)!==path.resolve('src','projects',TOPIC.slug,'scenes')||TOPIC.prefix!==TOPIC.slug))
  throw new Error('ordered production requires canonical scene sources and public audio prefix');
const tl = JSON.parse(fs.readFileSync(TIMELINE, 'utf8'));
const scope = scoped ? releaseScope(receipt,{slug:TOPIC.slug,timeline:tl}) : null;
const hasAudio = tl.hasAudio !== false;
const voiced = tl.audioMode !== 'silent';
if (voiced && !hasAudio) throw new Error('voiced timeline cannot declare hasAudio:false');
const coverFile = path.join(TOPIC.content, 'cover.json');
const coverChoice = !orderedProduction && fs.existsSync(coverFile) ? JSON.parse(fs.readFileSync(coverFile, 'utf8')) : null;
if(orderedProduction&&process.argv.includes('--cover-props'))throw new Error('ordered production requires the approved cover variant in cover.json; --cover-props cannot override it');
const COVER_PROPS = arg('cover-props', JSON.stringify({variant: coverChoice?.variant ?? 'a'}));
const OUT = arg('out', path.join('out', TOPIC.slug));
const canonicalFrameReport=path.join(OUT,'frame-determinism.json');
const frameReport=arg('frame-report',canonicalFrameReport);
if(orderedProduction&&(!frameReport||path.resolve(frameReport)!==path.resolve(canonicalFrameReport)))
  throw new Error('ordered production requires frame-determinism.json beside the master');
const CONC = arg('concurrency', String(Math.max(1, os.cpus().length - 1)));
const VERIFY = process.argv.includes('--verify-existing');
const SKIP = process.argv.includes('--skip-render') || VERIFY;
const FILE = arg('file');
if (process.argv.includes('--file') && (!VERIFY || !FILE || FILE.startsWith('--')))
  throw new Error('--file requires --verify-existing and an explicit candidate MP4');
const TARGET = {I: -14, I_TOL: 0.5, TP_MAX: -1.5, LRA: 11};

fs.mkdirSync(OUT, {recursive: true});
const video = path.join(OUT, 'master_video.mp4');
const audio = path.join(OUT, 'master_audio.wav');
const final = path.join(OUT, 'final.mp4');
const candidate = path.join(OUT, 'candidate.mp4');
const subject = VERIFY ? FILE ?? (fs.existsSync(candidate) ? candidate : final) : candidate;
const cover = path.join(OUT, 'cover.png');
const animatic=orderedProduction?path.join('out',TOPIC.slug,'animatic.mp4'):arg('animatic',path.join(OUT,'animatic.mp4'));
if(orderedProduction&&(process.argv.includes('--pilot')||process.argv.includes('--animatic')))
  throw new Error('ordered production requires canonical out/<topic>/pilot.mp4 and animatic.mp4');
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, {encoding: 'utf8', maxBuffer: 1 << 26, ...opts});
// ffmpeg prints the loudnorm JSON on stderr
const loudnorm = (input, filter) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', input, '-vn', '-af', filter, '-f', 'null', '-'], {encoding: 'utf8', maxBuffer: 1 << 26});
  if (r.status !== 0) throw new Error(`ffmpeg failed on ${input}: ${r.stderr.slice(-800)}`);
  const m = r.stderr.match(/\{[^{}]*"target_offset"[^{}]*\}/);
  if (!m) throw new Error(`loudnorm JSON not found for ${input}`);
  return JSON.parse(m[0]);
};

const t0 = Date.now();
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s] ${m}`);
const eventCoverageRequired = referenceRegister.extendedQA?.required===true || canonicalRegister?.extendedQA?.required===true;
const additionalRequiredChecks = [
  ['event coverage',{required:eventCoverageRequired}],
  ['hardest scene pilot',referenceRegister.productionPilot],
  ['Anatomy appearance', {required: appearancePolicy(referenceRegister)||appearancePolicy(canonicalRegister)}],
  ['frame determinism',referenceRegister.frameDeterminism],
  ['defect evidence',referenceRegister.defectEvidence],
  ['phone speaker mix',referenceRegister.phoneAudioReview],
].filter(([,policy])=>policy?.required===true).map(([name])=>name);
const report = {version:2,topic:TOPIC.slug,composition: COMP, timeline: TIMELINE, audioMode:tl.audioMode, hasAudio, disposition:'candidate', checks: {}, loudness: {}, files: {},
  additionalRequiredChecks,
  ...(scope ? {productionScope:{target:scope.target,episodeId:scope.episode.id,
    approvedLimitSeconds:scope.episode.approvedLimitSeconds, fingerprint:scope.approval}} : {})};
const check = (name, ok, detail) => {
  report.checks[name] = {ok, detail};
  log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
};

// 1) Preflight a separately authored production before any master render.
// A non-canonical legacy diagnostic may still report its editorial findings,
// but cannot be promoted as a new topic by omitting the canonical register.
if(newExplanationTopic(TOPIC.slug)&&!canonicalRegister)
  check('canonical explanation route',false,'new topics require the canonical register and explanation selection v3; an external legacy diagnostic cannot be released');
const script = readOptional(path.join(TOPIC.content,'script.json'));
const inputProblems = releaseInputProblems(referenceRegister, tl, script, readOptional(path.join(TOPIC.content,'dossier.json')),{scope});
check('release inputs',inputProblems.length === 0,inputProblems.join('; ') || 'topic inputs present');
const proofProblems = anatomyReleaseProofProblems(referenceRegister,tl);
check('required editorial checks',proofProblems.length === 0,proofProblems.join('; ') || 'all editorial checks enabled');
const detailProblems=[];
checkConstructionDetailPlan(referenceRegister,tl,(_,message)=>detailProblems.push(message));
check('scene construction detail',tl.scenes?.length>0&&detailProblems.length===0,
 detailProblems.join('; ')|| (tl.scenes?.length?'all scenes declare support, motion and meaning':'the production timeline is empty'));
const speechProblems = anatomyReleaseSpeechProblems(referenceRegister,tl,script,readOptional(path.join(TOPIC.content,'timing.json'))?.spokenNumbers);
check('whole script mapped to visual beats',speechProblems.length === 0,speechProblems.join('; ') || 'every spoken word belongs to a planned visual beat');
if (scope) {
  const coverage = scopeCoverageProblems(scope,referenceRegister,tl);
  check('approved learning scope',coverage.length===0,coverage.join('; ')||'each approved block has a timed visible result');
  const manifest=readOptional(path.join(TOPIC.content,'production-scenes.json'));
  const staging=productionStagingProblems(manifest,{scope,timeline:tl,register:referenceRegister,script,slug:TOPIC.slug,
    explanationSelectionRequired:referenceRegister.explanationSelection?.required===true});
  if(hasInventionPolicy(canonicalRegister,manifest)||hasInventionPolicy(referenceRegister,manifest))try{
    verifyMechanismInventionStage(process.cwd(),TOPIC.slug,canonicalRegister,manifest);
    verifyInventionCraftBindings(process.cwd(),TOPIC.slug,referenceRegister,manifest);
  }catch(error){staging.push(error.message);}
  check('separately authored production scenes',staging.length===0,staging.join('; ')||'a distinct action and handoff are declared for every scene');
}
if(!scope&&(hasInventionPolicy(canonicalRegister)||hasInventionPolicy(referenceRegister)))check('separately authored production scenes',false,'a new invention policy cannot skip approved scope and staging');
if (orderedProduction || referenceRegister.kinematics?.required === true) {
  const {mechanicalProblems} = await import('./lib/mechanical-joints.mjs');
  const issues = await mechanicalProblems({register:referenceRegister,timeline:tl,slug:TOPIC.slug,
    manifest:readOptional(path.join(TOPIC.content,'production-scenes.json'))});
  check('mechanical joints',issues.length===0,issues.join('; ') || 'all applicable mechanical mounts checked');
}
const runGate = (name, args) => {
  const r = spawnSync(process.execPath,args,{encoding:'utf8',maxBuffer:1<<22});
  check(name,r.status === 0,(r.status === 0 ? r.stdout : (r.stdout ?? '')+'\n'+(r.stderr ?? '')).trim().slice(-3500) || r.error?.message || name);
};
function writeReport() {
  const dest=path.join(OUT,report.disposition==='passed'?'master-report.json':'candidate-report.json');
  const temp=dest+'.'+process.pid+'.tmp';
  fs.writeFileSync(temp,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  fs.renameSync(temp,dest);
  log('report: '+dest);
}
if(appearancePolicy(canonicalRegister)||appearancePolicy(referenceRegister)){
  try{
    report.appearancePreflight=verifyAppearance(process.cwd(),TOPIC.slug);
    check('Anatomy appearance',!!report.appearancePreflight,'current sources and independently reviewed stills');
  }catch(error){check('Anatomy appearance',false,error.message);}
}
if(orderedProduction&&report.appearancePreflight){
  // The flow-aware appearance gate already validated these exact canonical predecessors.
  check('hardest scene pilot',true,'verified predecessor of current appearance');
  if (voiced) check('voice coverage',true,'verified predecessor of current appearance');
  check('early animatic',true,'verified predecessor of current appearance');
}else if(!orderedProduction){
  if(referenceRegister.productionPilot?.required===true)
    runGate('hardest scene pilot',['scripts/check-production-pilot.mjs','--topic',TOPIC.slug,
      '--content',TOPIC.content,'--timeline',TIMELINE,'--file',arg('pilot',path.join(OUT,'pilot.mp4'))]);
  if (voiced) runGate('voice coverage',['scripts/vo-check.mjs','--topic',TOPIC.slug,'--content',TOPIC.content,'--timeline',TIMELINE]);
  {
    const issues=[];
    try{
      if(referenceRegister.eventDirection?.animatic?.required!==true)issues.push('strict master needs an early animatic');
      else{
        const draftReview=readOptional(path.join(TOPIC.content,'reviews','anatomy-animatic.json'));
        if(!fs.existsSync(animatic))issues.push('review the exact early animatic before full production');
        else checkAnatomyAnimatic(referenceRegister,tl,draftReview,(_,msg)=>issues.push(msg),{draftSha256:await renderHash(animatic)});
      }
    }catch(error){issues.push(error.message);}
    check('early animatic',issues.length===0,issues.join('; ')||'review for the exact early draft is valid');
  }
}
if(!orderedProduction||report.appearancePreflight)
  runGate('topic audit',['scripts/audit.mjs',...(scoped?[]:['--quick']),'--topic',TOPIC.slug,'--content',TOPIC.content,'--scenes',TOPIC.scenes,'--timeline',TIMELINE]);
if (Object.values(report.checks).some(c=>!c.ok)) {
  report.disposition = 'candidate-not-approved';
  writeReport();
  process.exit(1);
}

if (!SKIP) {
  log(`render video (${COMP}, concurrency ${CONC})`);
  {
    const {localSceneRendererIdentity,masterVideoFlags,renderSceneCache}=await import('./lib/scene-render-cache.mjs');
    const invoke=(dest,extra=[])=>sh('npx',['remotion','render','src/index.ts',COMP,dest,...masterVideoFlags,
      `--concurrency=${CONC}`,'--log=error',...extra],{stdio:'inherit'});
    let cached=false;
    if(process.argv.includes('--scene-cache')){
      try{
        if(!scoped||referenceRegister.explanationSelection?.required!==true)
          throw new Error('scene cache is opt-in for new canonical topics only');
        const browser=arg('cache-browser',process.env.WASAT_CHROME);
        if(!browser)throw new Error('pass --cache-browser with the local Chromium executable for a reproducible cache key');
        const runtime=localSceneRendererIdentity(browser);
        const reusedSceneIds=[];
        report.sceneCache=renderSceneCache({root:process.cwd(),slug:TOPIC.slug,timeline:tl,runtime,out:video,
          renderScene:(s,dest)=>invoke(dest,[`--browser-executable=${fs.realpathSync(browser)}`,
            `--frames=${s.from}-${s.from+s.durationInFrames-1}`]),
          report:log,observeScene:state=>{if(state.reused)reusedSceneIds.push(state.id);},
        });
        report.sceneCache.reusedSceneIds=reusedSceneIds;
        cached=true;
        log(`scene cache: ${report.sceneCache.reused} reused, ${report.sceneCache.rendered} rendered`);
      }catch(error){
        report.sceneCache={fallback:error.message};
        log('scene cache disabled; use the ordinary full render: '+error.message);
      }
    }
    if(!cached)invoke(video);
  }
  if (hasAudio) {
    log('render audio');
    sh('npx', ['remotion', 'render', 'src/index.ts', COMP, audio, '--codec=wav', `--concurrency=${CONC}`, '--log=error'], {stdio: 'inherit'});
  }
}
for (const f of (VERIFY ? [subject] : hasAudio ? [video,audio] : [video])) if (!fs.existsSync(f)) throw new Error(`missing ${f} (render a candidate first)`);

// 2) loudness: measure the mix, then encode AAC and re-measure the delivered file; lower the TP target until it passes
const verificationSha = VERIFY ? await renderHash(subject) : null;
if (VERIFY) {
  if (hasAudio) {
    const la = loudnorm(subject, `loudnorm=I=${TARGET.I}:TP=${TARGET.TP_MAX}:LRA=${TARGET.LRA}:print_format=json`);
    report.loudness.final = {I:+la.input_i,TP:+la.input_tp,LRA:+la.input_lra};
    check('loudness',Math.abs(+la.input_i - TARGET.I) <= TARGET.I_TOL,`${la.input_i} LUFS on the existing export`);
    check('true peak',+la.input_tp <= TARGET.TP_MAX,`${la.input_tp} dBTP on the existing export`);
  }
} else if (hasAudio) {
  const m1 = loudnorm(audio, `loudnorm=I=${TARGET.I}:TP=${TARGET.TP_MAX}:LRA=${TARGET.LRA}:print_format=json`);
  report.loudness.mix = {I: +m1.input_i, TP: +m1.input_tp, LRA: +m1.input_lra};
  let tp = TARGET.TP_MAX;
  let measured = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const filter = `loudnorm=I=${TARGET.I}:TP=${tp}:LRA=${TARGET.LRA}:measured_I=${m1.input_i}:measured_TP=${m1.input_tp}:measured_LRA=${m1.input_lra}:measured_thresh=${m1.input_thresh}:offset=${m1.target_offset}:linear=true`;
    sh('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', video, '-i', audio, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-af', filter, '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', subject]);
    const m = loudnorm(subject, `loudnorm=I=${TARGET.I}:TP=${TARGET.TP_MAX}:LRA=${TARGET.LRA}:print_format=json`);
    measured = {I: +m.input_i, TP: +m.input_tp, LRA: +m.input_lra, tpTarget: tp, attempt};
    log(`AAC attempt ${attempt}: ${measured.I} LUFS, TP ${measured.TP} dBTP (target TP ${tp})`);
    if (measured.TP <= TARGET.TP_MAX && Math.abs(measured.I - TARGET.I) <= TARGET.I_TOL) break;
    tp = +(tp - 0.4).toFixed(1);
  }
  report.loudness.final = measured;
  check('loudness', Math.abs(measured.I - TARGET.I) <= TARGET.I_TOL, `${measured.I} LUFS (target ${TARGET.I} ± ${TARGET.I_TOL})`);
  check('true peak', measured.TP <= TARGET.TP_MAX, `${measured.TP} dBTP (max ${TARGET.TP_MAX}), measured on the AAC`);

} else {
  sh('ffmpeg',['-y','-hide_banner','-loglevel','error','-i',video,'-map','0:v:0','-c:v','copy','-an','-sn','-dn','-movflags','+faststart',subject]);
}
const checkedSha = verificationSha ?? await renderHash(subject);
const readFinalEvidence=()=>finalReviewEvidence({root:process.cwd(),topic:TOPIC.slug,register:referenceRegister,finalDirectory:OUT,hasAudio});
let finalEvidence;
if(orderedProduction&&VERIFY){
  try{finalEvidence=readFinalEvidence();}
  catch(error){check('current final review evidence',false,error.message);}
}
const cadence = await inspectExportMotion(subject, orderedProduction ? tl : undefined, referenceRegister);
for (const scene of cadence.scenes ?? []) {
  for (const action of scene.actions) {
    if (action.warning) (report.warnings ??= []).push(`${scene.id}/${action.event} @ ${action.through}: ${action.warning}`);
  }
}
report.cadence = cadence;
check('visible motion', !cadence.problem, cadence.problem ?? `${cadence.visibleChanges} visible transitions in ${cadence.frames} decoded frames`);

// 3) format
const probe = JSON.parse(sh('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', subject]));
const v = probe.streams.find((s) => s.codec_type === 'video')??{};
const a = probe.streams.find((s) => s.codec_type === 'audio');
const expected = tl.totalFrames;
check('video stream', v.codec_name === 'h264' && v.pix_fmt === 'yuv420p' && v.width === 1080 && v.height === 1920, `${v.codec_name} ${v.width}×${v.height} ${v.pix_fmt} ${v.color_space}`);
check('frame rate', v.r_frame_rate === '60/1' && v.avg_frame_rate === '60/1', `r ${v.r_frame_rate}, avg ${v.avg_frame_rate}`);
check('frame count', +v.nb_read_frames === expected, `${v.nb_read_frames} frames (timeline ${expected})`);
check('audio stream', hasAudio ? a && a.codec_name === 'aac' && a.sample_rate === '48000' && a.channels === 2 : !a,
  a ? `${a.codec_name} ${a.sample_rate} Hz ${a.channels} ch` : (hasAudio ? 'missing' : 'intentional silent master'));
if(voiced){
  try{
    const styleReview=readOptional(path.join(TOPIC.content,'reviews','anatomy-style.json'));
    const sha256=await hashDecodedAudioSha256(subject);
    report.finalAudio={sha256,format:'PCM s16le stereo 48000 Hz'};
    check('reviewed narration audio',styleReview?.finalAudioSha256===sha256,'decoded narration mix SHA-256 '+sha256);
  }catch(error){check('reviewed narration audio',false,error.message);}
}
check('streams', probe.streams.length === (hasAudio ? 2 : 1), 'one picture, optional planned audio, no automatic subtitle tracks');
const head = fs.readFileSync(subject).subarray(0, 1 << 20);
const moov = head.indexOf('moov');
const mdat = head.indexOf('mdat');
check('faststart', moov >= 0 && (mdat < 0 || moov < mdat), 'moov before mdat');
report.files.candidate = {path: subject, bytes: fs.statSync(subject).size, seconds: +probe.format.duration, sha256:checkedSha};
if(!VERIFY){
  try{report.motionExpert=runMotionAutoReview(subject);}
  catch(error){report.motionExpert={status:'agent-pending',reason:error.message,releaseApproval:false};}
}
// motion (pixels of the delivered file): crop, an empty half, pops/jumps; scene starts of the timeline are cuts
{
  const {decode, checkFrames} = await import('./motion-check.mjs');
  const cuts = (tl.scenes ?? []).map(sc=>sc.from).filter(f=>Number.isSafeInteger(f)&&f>0);
  const motion = checkFrames(decode(subject), {captions: true, cuts});
  report.motion = motion;
  check('motion', motion.length === 0, motion.length ? motion.map((m) => `${m.kind}: ${m.text}`).join('; ') : 'no crop, empty half, pop or jump (scripts/motion-check.mjs)');
}

// New topics require a bounded Remotion reproducibility check against the actual master bytes.
if(referenceRegister.frameDeterminism?.required===true){
  const browser=arg('frame-browser',arg('cache-browser',process.env.WASAT_CHROME));
  const stats=report.sceneCache;
  runGate('frame determinism',['scripts/check-frame-determinism.mjs','--topic',TOPIC.slug,
    '--content',TOPIC.content,'--timeline',TIMELINE,'--file',subject,'--report',frameReport,
    ...(VERIFY ? ['--verify-report'] : []),...(browser ? ['--browser',browser] : []),
    ...(Number.isSafeInteger(stats?.reused)&&Number.isSafeInteger(stats?.rendered) ?
      ['--cache-reused',String(stats.reused),'--cache-rendered',String(stats.rendered),
        ...(stats.reused>0 ? ['--cache-scenes',stats.reusedSceneIds.join(',')] : [])] : []),
  ]);
}
if(referenceRegister.defectEvidence?.required===true)
  runGate('defect evidence',['scripts/check-defect-evidence.mjs','--topic',TOPIC.slug,'--content',TOPIC.content,'--file',subject]);

// Review identifies the exact encoded file. A generated candidate can be viewed but is not approved before opening it independently.
if (eventCoverageRequired) {
  const qaPath=path.join(OUT,`qa-${checkedSha}.json`);
  runGate('event coverage',['scripts/review-qa-extended.mjs','--topic',TOPIC.slug,'--content',TOPIC.content,
    '--timeline',TIMELINE,'--video',subject,'--out',qaPath]);
  if (report.checks['event coverage'].ok) report.eventReportSha256=await renderHash(qaPath);
}
runGate('visual release',['scripts/check-reference-release.mjs','--require-anatomy','--topic',TOPIC.slug,'--content',TOPIC.content,'--timeline',TIMELINE,'--file',subject,'--animatic',animatic]);

// 4) cover
if(orderedProduction){
  try{
    const options={root:process.cwd(),topic:TOPIC.slug,file:cover};
    const verified=VERIFY?verifyReleaseCover({...options,checkDesign:true}):renderReleaseCover({...options,render:(dest,composition,props)=>{
      log('render approved cover');
      sh('npx',['remotion','still','src/index.ts',composition,dest,`--props=${JSON.stringify(props)}`,'--image-format=png','--log=error']);
    }});
    report.files.cover={path:cover,...verified};
    check('cover',true,`approved ${verified.variant}, decoded PNG ${verified.sha256}`);
  }catch(error){check('cover',false,error.message);}
}else{
  if (!VERIFY) {
    log('render cover');
    sh('npx', ['remotion', 'still', 'src/index.ts', COVER, cover, `--props=${COVER_PROPS}`, '--image-format=png', '--log=error']);
  }
  if (fs.existsSync(cover)) report.files.cover = {path: cover, bytes: fs.statSync(cover).size};
  check('cover', fs.existsSync(cover), cover);
  if (coverChoice && !coverChoice.chosen) {
    report.warnings = [...(report.warnings ?? []), `cover variant ${coverChoice.variant} rendered, but ${coverFile} says the user has not chosen it yet (§19.5)`];
    log(`WARN cover: the user has not chosen a variant yet (${coverFile})`);
  }
}

if(referenceRegister.phoneAudioReview?.required===true)
  runGate('phone speaker mix',['scripts/check-phone-audio-review.mjs','--topic',TOPIC.slug,'--content',TOPIC.content,'--timeline',TIMELINE,'--file',subject]);

check('unchanged export',checkedSha === await renderHash(subject),'SHA-256 of bytes checked');
if(orderedProduction){
  if(!VERIFY)check('current final review evidence',false,'candidate only; use release:anatomy after independent review');
  else if(finalEvidence)try{
    verifyFinalReviewEvidence(finalEvidence,readFinalEvidence());
    report.finalReviewEvidence=finalEvidence;
    check('current final review evidence',true,'current verification receipts are bound to this master');
  }catch(error){check('current final review evidence',false,error.message);}
}
if (Object.values(report.checks).every(c=>c.ok)) {
  try {
    if(orderedProduction)verifyReleaseCover({root:process.cwd(),topic:TOPIC.slug,file:cover,expected:report.files.cover});
    await promoteReviewedExport(subject,final,checkedSha,renderHash);
    report.files.final = {...report.files.candidate,path:final};
    check('promotion',true,final);
  } catch (error) { check('promotion',false,error.message); }
}
const failed = Object.entries(report.checks).filter(([, c]) => !c.ok).map(([k]) => k);
report.disposition = failed.length ? 'candidate-not-approved' : 'passed';
writeReport();
log(failed.length ? `FAILED: ${failed.join(', ')}` : `OK: ${final} (${(report.files.final.bytes / 1e6).toFixed(1)} MB, ${report.files.final.seconds} s)`);
process.exit(failed.length ? 1 : 0);
