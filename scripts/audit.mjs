#!/usr/bin/env node
// Project audit without rendering (MASTER_PROMPT_FINAL v3.0, «Проверки»): types, lint, palette, on-screen text,
// geometry of house-style objects, motion, covers, rig; for a topic also captions, voice, timeline, the visual register
// (modes, mechanism cards, chapters and their light/dark field, coral meaning, data plates), the image journal, sensitive
// topics, claims and their trust, review notes and the sound map.
//
// Usage (core):   node scripts/audit.mjs            the shared core: src/lib, src/components, src/theme, src/samples
// Usage (topic):  node scripts/audit.mjs --topic <slug>
//   That topic (src/projects/<slug>/, projects/<slug>/content/, public/<slug>/ via its sound map) plus the shared core.
//   --content / --scenes / --timeline override one path.
// --quick          the fast level after an edit: skips the slow geometry checks (object-audit, lines, motion, rig,
//                  covers); the full level runs at a STOP, in pregate and in CI (decision 7).
// Mark the sound map as reviewed after re-syncing it: node scripts/audit.mjs --topic <slug> --stamp-sfx
// --only captions  run just one step (regression slice; a release audit does not pass --only)
// Exit code 1 if any ERROR.
import {execFileSync, execSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {tsImport} from 'tsx/esm/api';
import {AUDIT_INPUTS, hashInputs, markPassed, passedBefore} from './lib-cache.mjs';
import {checkProgression} from './lib/scene-progression.mjs';
import {authoredSfxProof} from './lib/local-sfx-assets.mjs';
import {atlasProblems} from './lib/atlas-layout.mjs';
import {retentionProblems} from './lib/retention-plan.mjs';
import {retentionBindingProblems} from './lib/retention-binding.mjs';
import {craftGeometryProblems, craftProblems} from './lib/mechanism-craft.mjs';
import {checkCodeOnlyVisuals} from './lib/code-only-visuals.mjs';
import {checkReferenceFidelity} from './lib/reference-fidelity.mjs';
import {checkScreenCopy} from './lib/screen-copy.mjs';
import {svgCopyProblems,svgCopySeverity} from './lib/svg-copy-audit.mjs';
import {checkAnatomyStyle,physicalBrandText} from './lib/anatomy-style.mjs';
import {checkEventDirection} from './lib/event-direction.mjs';
import {checkCausalPayoff} from './lib/causal-payoff.mjs';
import {checkDemonstrations} from './lib/anatomy-demonstrations.mjs';
import {checkAnatomyTrackSync} from './lib/anatomy-track-sync.mjs';
import {checkPresentation} from './lib/anatomy-presentation.mjs';
import {mechanismEvidenceProblems} from './lib/mechanism-evidence.mjs';
import {newExplanationTopic} from './lib/production-staging.mjs';
import {checkAnatomyReferencePlan} from './lib/anatomy-reference-gate.mjs';
import {checkStorySeriesPlan} from './lib/anatomy-story-series.mjs';
import {checkDirectorCardPlan} from './lib/anatomy-director-card.mjs';
import {checkFacelessPlan} from './lib/anatomy-faceless-qa.mjs';
import {checkPoseContactPlan} from './lib/anatomy-pose-contact-qa.mjs';
import {topicFrom} from './lib/topic.mjs';
import {AUDIT_REPORT_PREFIX, DRAFT_RELEASE_BLOCK, loadDraftManifest} from './lib/topic-draft-policy.mjs';
import {sceneSourceId} from './lib/scene-source.mjs';
import {checkConstructionDetailPlan} from './lib/anatomy-construction-detail.mjs';
import {findRefsTmpLeaks, validateBlueprintSheetJson, validateSchematicHonesty} from './lib/craft-gate.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const TOPIC = topicFrom();
const scenesDir = TOPIC?.scenes ?? null;
const contentDir = TOPIC?.content ?? null;
const timelineFile = TOPIC?.timeline ?? null;
const quick = process.argv.includes('--quick');
const stampSfx = process.argv.includes('--stamp-sfx');
const only = new Set(
  (arg('only', '') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);
const step = (name) => only.size === 0 || only.has(name);
const out = {error: [], warn: [], ok: []};
const add = (lvl, msg) => out[lvl].push(msg);
const finish = () => {
  if (TOPIC && !quick && !only.size && Object.hasOwn(loadDraftManifest(), TOPIC.slug)) add('error', DRAFT_RELEASE_BLOCK);
  for (const lvl of ['error', 'warn']) for (const m of out[lvl]) console.log(`${lvl.toUpperCase()} ${m}`);
  console.log(`\n${out.error.length} errors, ${out.warn.length} warnings, ${out.ok.length} ok`);
  if (process.argv.includes('--report-json')) console.log(AUDIT_REPORT_PREFIX + JSON.stringify({version: 1, full: !quick && !only.size, slug: TOPIC?.slug ?? null, errors: out.error, warnings: out.warn}));
  process.exit(out.error.length ? 1 : 0);
};
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
// The intake archive contains planning receipts, never a playable topic.
if (TOPIC?.slug === '_intake') {
  const {approvedEpisodes, fingerprint} = await import('./lib/topic-intake.mjs');
  const dir = path.join('projects', '_intake');
  const files = fs.readdirSync(dir).filter(name => name.endsWith('.json'));
  const names = new Set(files.map(name => name.replace(/-(analysis|proposal|decision)\.json$/, '')));
  if (!names.size) add('error', 'empty intake archive');
  for (const name of names) {
    try {
      const read = suffix => readJson(path.join(dir, name + '-' + suffix + '.json'));
      const analysis = read('analysis'), proposal = read('proposal'), decision = read('decision');
      if (fingerprint(analysis) !== fingerprint(proposal.analysis) || fingerprint(proposal) !== fingerprint(decision.proposal))
        throw Error('analysis, proposal and decision disagree');
      approvedEpisodes(decision);
      add('ok', name + ' intake');
    } catch (error) { add('error', name + ': ' + error.message); }
  }
  console.log('Intake receipts only. No production video checked.');
  finish();
}
const q = (s) => JSON.stringify(s);
const under = (file, dir) => file === dir || file.startsWith(dir + path.sep);
// A topic run checks src/projects/<slug>; a core run checks the shared core only.
const topicDir = TOPIC ? path.join('src', 'projects', TOPIC.slug) : null;
// Shared core checked together with every topic. Other topics are not part of it.
const SHARED_DIRS = ['src/lib', 'src/components', 'src/theme', 'src/samples'];
const SHARED_FILES = ['src/Root.tsx', 'src/index.ts'];
const run = (name, cmd) => {
  try {
    execSync(cmd, {stdio: 'pipe'});
    add('ok', name);
  } catch (e) {
    add('error', `${name}: ${String(e.stdout || '') + String(e.stderr || '')}`.trim().slice(0, 800));
  }
};
/** Same as run(), but argv is an array: the timeline path is not passed through a shell. */
const runFile = (name, file, args) => {
  try {
    execFileSync(file, args, {stdio: 'pipe', encoding: 'utf8'});
    add('ok', name);
  } catch (e) {
    add('error', `${name}: ${String(e.stdout || '') + String(e.stderr || '')}`.trim().slice(0, 800));
  }
};
// tsc is one program (tsconfig include: src). A topic run still typechecks that program, then reports only
// diagnostics in this topic, the shared core, or src/vendor. Diagnostics of another topic are left to that
// topic's audit and to the root run, which keeps the unfiltered tsc. An unparsed failure is never dropped.
const relOf = (file) => (path.isAbsolute(file) ? path.relative(process.cwd(), file) : path.normalize(file));
const inTscScope = (file) => {
  const rel = relOf(file);
  if (under(rel, path.join('src', 'vendor'))) return true;
  if (topicDir && under(rel, topicDir)) return true;
  if (SHARED_DIRS.some((d) => under(rel, d))) return true;
  return SHARED_FILES.includes(rel);
};
const runTsc = () => {
  if (!topicDir) return run('tsc', 'npx tsc --noEmit');
  let text = '';
  try {
    execSync('npx tsc --noEmit --pretty false', {stdio: 'pipe', encoding: 'utf8'});
    return add('ok', 'tsc');
  } catch (e) {
    text = String(e.stdout || '') + String(e.stderr || '');
  }
  const kept = [];
  let located = 0;
  for (const line of text.split('\n')) {
    const m = /^(.+?)\(\d+,\d+\):/.exec(line);
    if (!m) continue;
    located++;
    if (inTscScope(m[1])) kept.push(line);
  }
  if (!located || kept.length) add('error', `tsc: ${(kept.length ? kept.join('\n') : text).trim().slice(0, 800)}`);
  else add('ok', 'tsc');
};

/** run(), but skipped when the inputs are unchanged since the last pass (slow geometry checks; CI has no cache) */
const runCached = (name, cmd, inputs) => {
  const completeInputs = [...AUDIT_INPUTS, ...inputs];
  const snapshot = hashInputs(completeInputs, cmd);
  const cacheKey = `${name}:${crypto.createHash('sha256').update(cmd).digest('hex')}`;
  if (passedBefore(cacheKey, snapshot)) return add('ok', `${name} (unchanged since the last pass)`);
  const before = out.error.length;
  run(name, cmd);
  if (out.error.length === before) {
    if (snapshot && hashInputs(completeInputs, cmd) !== snapshot)
      add('error', `${name}: inputs changed during the check; rerun against stable sources`);
    else markPassed(cacheKey, completeInputs, cmd, snapshot);
  }
};

// 1) types, lint (warnings are errors too), captions of THIS topic's timeline.
// --timeline is forwarded as an argv element, so a defective topic timeline fails even when the root one is fine.
if (step('tsc')) runTsc();
const eslintRoots = topicDir ? [topicDir, ...SHARED_DIRS, ...SHARED_FILES].filter((r) => fs.existsSync(r)) : ['src'];
if (step('eslint')) run('eslint', `npx eslint ${eslintRoots.map(q).join(' ')} --max-warnings 0`);
if (TOPIC && step('captions')) {
  // Empty draft timelines are handled by the dedicated release blocker below.
  if (fs.existsSync(timelineFile) && !only.size && readJson(timelineFile)?.scenes?.length === 0)
    add('warn','captions: no timed scenes yet');
  else if (fs.existsSync(timelineFile)) runFile('captions', process.execPath, ['scripts/check-text.mjs', '--timeline', timelineFile]);
  else add('warn', `captions: no ${timelineFile} yet (build it after the voice: node scripts/build-timeline.mjs --topic ${TOPIC.slug})`);
}
// the voice says what the script says (§9.5): scripts/vo-check.mjs over the recognised speech; a topic without
// transcripts yet (voice not generated) gets a warning, not an error, and a passed check is never faked
if (TOPIC && step('voice')) {
  const trDir = path.join(contentDir, 'transcripts');
  if (fs.existsSync(trDir) && fs.readdirSync(trDir).some((f) => f.endsWith('.json'))) runFile('voice', process.execPath, ['scripts/vo-check.mjs', '--content', contentDir, '--quiet']);
  else if (fs.existsSync(timelineFile) && fs.existsSync(path.join(contentDir,'script.json')) &&
    [readJson(timelineFile),readJson(path.join(contentDir,'script.json'))].every(data =>
      data.audioMode === 'silent' && data.scenes?.length && data.scenes.every(s => !s.audio && (s.audioMode ?? 'silent') === 'silent')))
    console.log('N/A voice: explicitly silent script and timeline, no speech verified');
  else add('warn', `voice: no transcripts in ${trDir}; run scripts/transcribe.mjs after the voice so scripts/vo-check.mjs can compare it with the script`);
}
if (only.size && [...only].every((name) => name === 'tsc' || name === 'eslint' || name === 'captions' || name === 'voice')) finish();

// 2) palette: only theme tokens in components; no second (pink) accent.
// A topic run reads its own code and the shared core; a core run reads all of src/.
const walk = (d) => fs.readdirSync(d, {withFileTypes: true}).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const walkRoots = (roots) => roots.filter((r) => fs.existsSync(r)).flatMap((r) => (fs.statSync(r).isDirectory() ? walk(r) : [r]));
const srcFiles = walkRoots(topicDir ? [topicDir, ...SHARED_DIRS, ...SHARED_FILES] : ['src']).filter((f) => /\.tsx?$/.test(f) && !f.includes(`${path.sep}vendor${path.sep}`)); // vendored code keeps its defaults; our theme overrides them
for (const f of srcFiles.filter((f) => !f.includes(`${path.sep}theme${path.sep}`))) {
  fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
    if (/^\s*(\/\/|\*)/.test(l)) return;
    if (/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(l)) add('error', `palette: ${f}:${i + 1} colour outside tokens (§19.7): ${l.trim().slice(0, 90)}`);
    if (/accentSoft/.test(l)) add('error', `palette: ${f}:${i + 1} accentSoft is a second accent; use the coral accent or a neutral (§19.7)`);
  });
}

// 2a) dev-only .refs-tmp/ must never leak into src/ code or public/ assets
{
  const guardFile = path.join('src', 'lib', 'blueprint-sheet.ts');
  const leakCandidates = srcFiles
    .filter((f) => path.normalize(f) !== guardFile)
    .map((f) => ({
      file: f,
      content: fs
        .readFileSync(f, 'utf8')
        .replace(/\/\/.*$/gm, '')
        .replace(/\/\*[\s\S]*?\*\//g, ''),
    }));
  for (const leak of findRefsTmpLeaks(leakCandidates)) add('error', leak);
  if (fs.existsSync('public')) {
    for (const p of walk('public')) {
      if (/\.refs-tmp([\\/]|$)/.test(p)) add('error', `refs-tmp leak in ${p}: временные референсы запрещено копировать в public/.`);
    }
  }
}

// 3) on-screen text is classified by role, not by source filename (§10, §19.1, §20.4).
const orderedTextTopic=(slug)=>{
  const register=path.join('projects',slug,'content','visual-register.json');
  if(!fs.existsSync(register))return false;
  try{return readJson(register)?.productionFlowVersion!==undefined;}
  catch{return true;} // a damaged policy file must not downgrade its text check
};
const orderedFlag=new Map();
for (const f of srcFiles) {
  const part=f.split(path.sep);
  const own=part[0]==='src'&&part[1]==='projects'&&part.length>3;
  const slug=own?part[2]:null;
  if(slug&&!orderedFlag.has(slug))orderedFlag.set(slug,orderedTextTopic(slug));
  for (const {line,message} of svgCopyProblems(fs.readFileSync(f, 'utf8'), f))
    add(svgCopySeverity(own,orderedFlag.get(slug)), `text in frame: ${f}:${line} ${message}`);
}

// 2b) house-style objects (§22): geometry audit of every Assembly in *.parts.ts (collisions, floating parts, paint
// order, stand-in shapes) and the §22.2 part count. A topic run audits its own src/projects/<slug>/; the root run
// audits the rest of src/.
if (!quick) {
  const parts = srcFiles.filter((f) => f.endsWith('.parts.ts') && (topicDir ? under(f, topicDir) : !f.includes(`${path.sep}projects${path.sep}`)));
  if (parts.length) runCached(`object-audit (${parts.length} file${parts.length === 1 ? '' : 's'})`, `node scripts/object-audit.mjs --quiet ${parts.map((f) => JSON.stringify(f)).join(' ')}`, [...parts, ...parts.map((f) => f.replace(/\.ts$/, '.keys.json')), 'src/lib/assembly.ts', 'src/lib/anatomy.tsx', 'src/vendor/anatomy', 'scripts/object-audit.mjs']);
  // A layered sample uses the same normal geometry checks on the two actual paint passes.
  if (!TOPIC) runCached('founders pilot geometry', 'node scripts/check-gpu-founders-pilot.mjs', ['src/samples/gpu-fe', 'src/lib/assembly.ts', 'src/lib/anatomy.tsx', 'src/vendor/anatomy', 'scripts/check-gpu-founders-pilot.mjs']);
  // Every unanchored line is a core/ordered-topic blocker. Legacy topics retain their old warning policy.
  if (parts.length) {
    const registerPath = contentDir ? path.join(contentDir, 'visual-register.json') : null;
    const strictLines = !TOPIC || (registerPath && fs.existsSync(registerPath) && readJson(registerPath)?.productionFlowVersion === 1);
    let buf = '';
    const cmd = `node scripts/lines-check.mjs --quiet ${strictLines ? '--strict' : ''} ${parts.map((f) => JSON.stringify(f)).join(' ')}`;
    try {
      buf = execSync(cmd, {encoding: 'utf8'});
      add('ok', `lines-check (${parts.length} file${parts.length === 1 ? '' : 's'})`);
    } catch (e) {
      buf = `${e.stdout || ''}${e.stderr || ''}`;
      add('error', `lines-check: ${buf}`.trim().slice(-800));
    }
    if (!strictLines) for (const l of buf.split('\n')) if (l.startsWith('WARN ')) add('warn', `lines: ${l.slice(5)}`);
  }
}

// 2e) motion (§19.3, §22): every *.motion.ts walks its reel/scene frame by frame without rendering — paint-order
// cycles, moving parts through static ones, arrows off their owners, the hero out of the safe rect or off centre,
// jumps, jolts, pops and a broken loop. scripts/motion-check.mjs; cached by input hash like object-audit.
if (!quick) {
  const motions = srcFiles.filter((f) => f.endsWith('.motion.ts') && (topicDir ? under(f, topicDir) : !f.includes(`${path.sep}projects${path.sep}`)));
  if (motions.length) {
    const dirs = [...new Set(motions.map((f) => path.dirname(f)))];
    runCached(`motion-check (${motions.length} file${motions.length === 1 ? '' : 's'})`, `node scripts/motion-check.mjs --quiet ${motions.map((f) => JSON.stringify(f)).join(' ')}`, [...dirs, 'src/lib', 'src/theme', 'src/vendor/anatomy', 'scripts/motion-check.mjs']);
  }
}

// 2f) motion architecture (root cause of the motor-stand reel defects, closed for every topic): a topic file that
// animates house-style objects keeps its state in a *.motion.ts (so motion-check sees every frame), frames with camFit
// (hero + labels inside the safe rect) and moves with beatClock/blendCam. The old hand-tuned helpers are not allowed in
// src/projects: camOn/camOnBox (zoom numbers that crop the hero), lerpCam between pictures (a cross-fade, not a move).
{
  const topicCode = srcFiles.filter((f) => f.includes(`${path.sep}projects${path.sep}`) && (topicDir ? under(f, topicDir) : true) && /\.tsx?$/.test(f) && !f.endsWith('.motion.ts'));
  for (const f of topicCode) {
    const text = fs.readFileSync(f, 'utf8');
    const code = text.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const old = [...new Set(code.match(/\b(camOn|camOnBox|lerpCam)\(/g) ?? [])];
    if (old.length) add('error', `motion: ${f} uses ${old.map((x) => x.slice(0, -1)).join(', ')}; frame with camFit(hero corners, {rect: safeRect(), pins}) and move with beatClock/blendCam (src/lib/motion.ts)`);
    const animates = /useCurrentFrame\(/.test(code) && /(\.parts['"]|lib\/assembly['"]|<Kit\b)/.test(code);
    if (f.endsWith('.tsx') && animates && !/from '\.\/[^']+\.motion'/.test(code)) add('error', `motion: ${f} animates house-style objects but takes no state from a *.motion.ts; put the per-frame state (camera, angles, opacities, arrows) in a *.motion.ts exporting MOTION so motion-check walks every frame`);
  }
}

// 2h) detail norm everywhere (§22.2, §24): object-audit counts parts only of objects built with Assembly in *.parts.ts.
// Root cause of the gap: a scene could draw a solid straight from the kit (solidSvg, slabOf, cylinder…) and the object
// was never counted or checked, so a topic could look detailed in one place and bare in another. In topic code every
// solid goes through an Assembly; moving parts live in *.motion.ts (dynSolid), covers in covers.ts.
{
  const raw = /\b(solidSvg|slabOf|sphereOf|prismOf|solidOf|extrude|cylinder|tubePieces)\(/g;
  const topicCode = srcFiles.filter((f) => f.includes(`${path.sep}projects${path.sep}`) && (topicDir ? under(f, topicDir) : true) && /\.tsx?$/.test(f) && !/\.(parts|motion)\.ts$/.test(f) && !f.endsWith('covers.ts'));
  for (const f of topicCode) {
    const code = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const hits = [...new Set(code.match(raw) ?? [])];
    if (hits.length) add('error', `detail: ${f} draws kit solids directly (${hits.map((x) => x.slice(0, -1)).join(', ')}); build the object with Assembly in a *.parts.ts so object-audit counts and checks it (§22.2), moving parts with dynSolid in a *.motion.ts`);
  }
}

// 2j) no markup glued to an Assembly's picture as a string (scripts/lib/code-rules.mjs rawOverlay): it is painted
// outside the object's depth order. Topic code and the samples (the showcase is the model topics copy).
{
  const {rawOverlay} = await import('./lib/code-rules.mjs');
  const code = srcFiles.filter((f) => (f.includes(`${path.sep}projects${path.sep}`) ? (topicDir ? under(f, topicDir) : true) : f.includes(`${path.sep}samples${path.sep}`)) && /\.tsx?$/.test(f));
  for (const f of code) {
    const hits = rawOverlay(fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''));
    if (hits.length) add('error', `depth: ${f} glues markup to an Assembly picture as a string (${hits.map((h) => `«${h}»`).join(', ')}); pass it as \`extra\` so it is ordered by depth, or put text on a frontal layer`);
  }
}

// 2i) reuse with consent (§4, §24): a topic builds its own objects from the kit builders in src/lib. Importing another
// topic's code (src/projects/<other>) or the demo samples (src/samples) is allowed only for a catalog entry
// (src/lib/catalog.json) whose `consent` lists this topic. Root cause: nothing stopped a topic from quietly reusing a
// finished object or location of another topic.
{
  const catalog = readJson('src/lib/catalog.json').objects;
  const topicFiles = srcFiles.filter((f) => f.includes(`${path.sep}projects${path.sep}`) && (topicDir ? under(f, topicDir) : true) && /\.tsx?$/.test(f));
  for (const f of topicFiles) {
    const slug = f.split(`${path.sep}projects${path.sep}`)[1].split(path.sep)[0];
    const code = fs.readFileSync(f, 'utf8');
    for (const m of code.matchAll(/from ['"]([^'"]+)['"]/g)) {
      const target = path.normalize(path.join(path.dirname(f), m[1]));
      const rel = path.relative(process.cwd(), target).split(path.sep).join('/');
      const other = rel.match(/^src\/projects\/([^/]+)\//);
      const sample = rel.startsWith('src/samples/');
      if (!(other && other[1] !== slug) && !sample) continue;
      const entry = Object.values(catalog).find((e) => rel.startsWith(String(e.module).replace(/\.tsx?$/, '')));
      if (!entry || !(entry.consent ?? []).includes(slug))
        add('error', `reuse: ${f} imports ${rel}; build the object from the kit (src/lib) or record the user's consent for «${slug}» in src/lib/catalog.json (§4)`);
    }
  }
}

// 2g) review notes (regulation v3.0, decision 15): statuses open | fixed | user. A guard in shared code is owed only
// when a defect came back (`repeat: true`) or blocks the release (BLOCKER): then the note names its root cause and an
// existing scripts/… or src/… path that now catches it (decision 4).
if (TOPIC) {
  const notesFile = path.join(contentDir, 'reviews', 'notes.json');
  if (fs.existsSync(notesFile)) {
    let raw = null;
    try {
      raw = readJson(notesFile);
    } catch (e) {
      add('error', `notes: ${notesFile} is not valid JSON (${e.message})`);
    }
    const notes = Array.isArray(raw) ? raw : (raw?.notes ?? []);
    for (const n of notes) {
      if (!n) continue;
      if (!['open', 'fixed', 'user'].includes(n.status)) add('error', `notes: ${n.id} has status «${n.status}»; use open | fixed | user (decision 15)`);
      if (n.status !== 'fixed' || !(n.repeat || n.severity === 'BLOCKER')) continue;
      const missing = [];
      if (!String(n.rootCause ?? '').trim()) missing.push('rootCause');
      const guards = String(n.guard ?? '').match(/(?:scripts|src)\/[\w./-]+/g) ?? [];
      if (!guards.length) missing.push('guard (a scripts/… or src/… path)');
      for (const g of guards) if (!fs.existsSync(g.replace(/[.,;:)]+$/, ''))) missing.push(`guard path ${g} does not exist`);
      if (missing.length) add('error', `notes: ${n.id} is a ${n.repeat ? 'repeated' : 'BLOCKER'} defect fixed without ${missing.join(', ')}: fix it in shared code and name the check that now catches it (decision 4, docs/root-causes.md)`);
    }
  }
}

// 2d) covers: every covers.ts — title words and size, image share, safe column, 4:5 crop, techniques, one coral spot.
// A topic run checks its own covers.ts; a core run checks the style samples.
if (!quick) {
  const covers = srcFiles.filter((f) => path.basename(f) === 'covers.ts' && (topicDir ? under(f, topicDir) : !f.includes(`${path.sep}projects${path.sep}`)));
  if (covers.length) {
    run(`cover-check (${covers.length})`, `node scripts/cover-check.mjs --quiet ${covers.map((f) => JSON.stringify(f)).join(' ')}`);
    try {
      const outp = execSync(`node scripts/cover-check.mjs --quiet ${covers.map((f) => JSON.stringify(f)).join(' ')}`, {encoding: 'utf8'});
      for (const l of outp.split('\n').filter((l) => l.startsWith('WARN'))) add('warn', `cover: ${l.slice(6)}`);
    } catch {
      /* errors are reported by run() above */
    }
  }
}

// 2c) character rig: no foot sliding, rigid bones, IK reaches, part norm per outfit
if (!quick) runCached('rig-check', 'node scripts/rig-check.mjs --quiet', ['src/lib/rig.ts', 'src/lib/character.ts', 'src/lib/anatomy.tsx', 'src/vendor/anatomy', 'scripts/rig-check.mjs']);

// 3b) determinism of topic code: no CSS animation of the kit (flow/pulse); scenes use the Anatomy stage
for (const f of srcFiles.filter((f) => f.includes(`${path.sep}projects${path.sep}`) && f.endsWith('.tsx') && (!topicDir || under(f, topicDir)))) {
  const src = fs.readFileSync(f, 'utf8');
  if (/flow:\s*true|pulse:\s*true/.test(src)) add('error', `determinism: ${f} uses the kit's CSS animation (flow/pulse); animate from the frame number instead`);
  if (/scenes[\\/]Scene\d+/.test(f) && !/lib\/anatomy['"]/.test(src)) add('warn', `style: ${f} does not use src/lib/anatomy.tsx (AnatomyStage, anatomyProjection)`);
}

// the image journal (decision 14): docs/style/images-log.json lists the mechanisms, heroes and locations of finished
// topics and demos; a core run checks that it is well formed
const LOG = 'docs/style/images-log.json';
const journal = fs.existsSync(LOG) ? readJson(LOG) : null;
if (!journal) add('error', `journal: ${LOG} is missing (the image journal, decision 14)`);
else if (!Array.isArray(journal.entries) || journal.entries.some((e) => !e.topic || !e.kind || !e.name)) add('error', `journal: ${LOG} needs entries [{topic, kind: mechanism | hero | location, name, verb?, series?}]`);
else add('ok', `journal: ${journal.entries.length} entr${journal.entries.length === 1 ? 'y' : 'ies'}`);

if (!TOPIC) finish();

// ── topic only from here ────────────────────────────────────────────────────────────────────────────────────────
const norm = (x) => String(x ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
const briefFile = path.join(contentDir, 'brief.yaml');
const brief = fs.existsSync(briefFile) ? fs.readFileSync(briefFile, 'utf8') : '';
const briefField = (k) => (brief.match(new RegExp(`^${k}:\\s*([^#\\n]*)`, 'm')) ?? [])[1]?.trim().replace(/^['"]|['"]$/g, '') ?? '';
const FORMATS = ['how', 'why', 'history', 'numbers', 'faith'];
if (!brief) add('error', `brief: ${briefFile} not found`);
else {
  if (!FORMATS.includes(briefField('format'))) add('error', `brief: format «${briefField('format')}» must be one of ${FORMATS.join(' | ')} (decision 9)`);
  if (!['none', 'religion', 'politics', 'health'].includes(briefField('sensitive'))) add('error', `brief: sensitive must be none | religion | politics | health (decision 16)`);
}

// 4) Default to isometry. A front atlas view requires a stated purpose, source and shared event.
const regFile = path.join(contentDir, 'visual-register.json');
const reg = fs.existsSync(regFile) ? readJson(regFile) : null;
if (reg?.modelingStack!==undefined && reg?.productionFlowVersion===undefined)
  add('error','modelingStack requires the ordered production route; it cannot replace mandatory checks');
const ownFiles = [...new Set(walkRoots([topicDir, scenesDir]))];
if (reg?.codeOnlyVisuals?.required) {
  checkCodeOnlyVisuals(reg, ownFiles.filter((f) => /\.(?:[cm]?[jt]sx?|css)$/.test(f)), add);
  const assetRoots = [...ownFiles, ...walkRoots([path.join('public', TOPIC.prefix)])];
  for (const f of new Set(assetRoots)) {
    if (/\.(?:svgz?|png|jpe?g|gif|webp|avif|bmp|tiff?|ico|apng|heic|heif|jxl|pdf|mp4|webm|mov|m4v|avi|mkv|lottie|glb|gltf)$/i.test(f)) {
      add('error', `code-only visuals: remove production visual asset ${f}; draw it in source`);
    }
  }
}

checkScreenCopy(reg, ownFiles.filter((f) => /\.(?:[cm]?[jt]sx?|json)$/.test(f) && !/\.parts\.keys\.json$/.test(f)), add);
const sceneFiles = fs.existsSync(scenesDir) ? fs.readdirSync(scenesDir).filter((f) => sceneSourceId(f)).sort() : [];
const sceneSources=new Map();
for (const file of sceneFiles) {
  const id=sceneSourceId(file);
  if (sceneSources.has(id)) add('error',`timeline: two source files for ${id}: ${sceneSources.get(id)}, ${file}`);
  else sceneSources.set(id,file);
}
const sceneFileOf = (id) => sceneSources.get(id);
for (const f of sceneFiles) {
  const id = sceneSourceId(f);
  const src = fs.readFileSync(path.join(scenesDir, f), 'utf8');
  for (const issue of atlasProblems(reg?.scenes?.[id], /<(?:FrontalSvg|Cam2D|AnatomyAtlas)\b/.test(src))) add('error', `projection: ${f}: ${issue}`);
}

// 5) timeline continuity and beats
const tl = fs.existsSync(timelineFile) ? readJson(timelineFile) : {scenes: []};
if (reg?.scopePolicyVersion === 1 && !quick && !tl.scenes.length)
  add('error', 'timeline: scoped topic has no authored timed scenes; motion, captions and release are not verified');
let cursor = 0;
for (const s of tl.scenes) {
  if (s.from !== cursor) add('error', `timeline: ${s.id} starts at ${s.from}, expected ${cursor}`);
  cursor = s.from + s.durationInFrames;
  for (const b of s.beats ?? []) if (b.frame === null || b.frame < 0 || b.frame >= s.durationInFrames) add('error', `timeline: beat ${s.id}/${b.id} outside the scene or missing`);
  if (!sceneFileOf(s.id)) add('error', `timeline: no scene file for ${s.id} in ${scenesDir}`);
}
if (tl.totalFrames !== undefined && tl.totalFrames !== cursor) add('error', `timeline: totalFrames ${tl.totalFrames} ≠ sum ${cursor}`);
if (TOPIC && tl.scenes.length && reg?.scopePolicyVersion === 1 && !quick) {
  const receiptPath = path.join(contentDir,'scope-approval.json');
  try {
    const {releaseScope,scopeCoverageProblems} = await import('./lib/topic-intake.mjs');
    const scope = releaseScope(fs.existsSync(receiptPath)?readJson(receiptPath):null,{slug:TOPIC.slug,timeline:tl});
    for (const issue of scopeCoverageProblems(scope,reg,tl)) add('error','production scope: '+issue);
  } catch (e) {
    add('error','production scope: '+e.message);
  }
}

// The structural plan alone does not check the actual event target or hold.
if (TOPIC && !quick && !only.size && tl.scenes.length &&
    newExplanationTopic(TOPIC.slug) && reg?.productionFlowVersion !== 1)
  add('error','new canonical topic cannot disable the ordered production workflow or invention gate');
if (TOPIC && !quick && !only.size && tl.scenes.length &&
    (reg?.productionFlowVersion !== undefined || newExplanationTopic(TOPIC.slug))) {
  runFile('staging + timeline', process.execPath, ['scripts/check-production-scenes.mjs',
    '--topic', TOPIC.slug, '--content', contentDir, '--timeline', timelineFile, '--timeline-check']);
}

// A fresh scaffold may be empty; once there are timed scenes, its retention plan must cover the video.
const retentionFile = path.join(contentDir, 'retention.json');
if (fs.existsSync(retentionFile)) {
  const retention = readJson(retentionFile);
  if (retention.duration !== null || tl.scenes.length) {
    const {errors,warnings} = retentionProblems(retention,{strict:reg?.productionFlowVersion!==undefined});
    errors.push(...retentionBindingProblems(retention, reg, tl));
    errors.forEach((issue) => add('error', `retention: ${issue}`));
    warnings.forEach((issue) => add('warn', `retention: ${issue}`));
    if (tl.scenes.length && Number.isFinite(retention.duration) && Number.isFinite(tl.fps) && Math.abs(retention.duration * tl.fps - cursor) > 1) add('error', 'retention: plan duration differs from the timeline by more than one frame');
  }
} else if (reg?.releasePolicyVersion === 1 && tl.scenes.length) {
  add('error', 'retention: retention.json is required for new timed topics');
}


// 5c) claims: every script scene cites claims of the dossier; a claim's trust (review > replicated > single > opinion,
// decision 43) is said in the voice: a single study or an opinion needs the scene's `hedge`; the main idea never rests on
// an opinion
{
  const df = path.join(contentDir, 'dossier.json');
  const sf = path.join(contentDir, 'script.json');
  if (fs.existsSync(df) && fs.existsSync(sf)) {
    const dossier = readJson(df);
    const claims = Object.fromEntries((dossier.verification ?? []).map((v) => [v.id, v]));
    const TRUST = ['review', 'replicated', 'single', 'opinion'];
    for (const c of Object.values(claims)) if (c.trust && !TRUST.includes(c.trust)) add('error', `claims: ${c.id} trust «${c.trust}» must be ${TRUST.join(' | ')}`);
    const script = readJson(sf);
    for (const sc of script.scenes ?? []) {
      for (const id of sc.source ?? []) {
        const c = claims[id];
        if (!c) add('error', `claims: ${sc.id} cites ${id}, which is not in dossier.json verification (add the claim or fix the id)`);
        else if (/не подтверждено/.test(c.status ?? '')) add('error', `claims: ${sc.id} relies on ${id}, which the dossier marks «${c.status}»: confirm it or rephrase the voice`);
        else if (/упрощено|частично/.test(c.status ?? '') && !(sc.simplified ?? []).includes(id)) add('warn', `claims: ${sc.id} relies on ${id} («${c.status}»); say so in the voice and list it in the scene's \`simplified\``);
        if (c && ['single', 'opinion'].includes(c.trust) && !String(sc.hedge ?? '').trim()) add('error', `claims: ${sc.id} relies on ${id} (trust «${c.trust}») without a \`hedge\` said in the voice («в одном исследовании», «считается»), decision 43`);
      }
      if (!(sc.source ?? []).length) add('warn', `claims: ${sc.id} cites no source`);
    }
    const main = script.mainClaim ? claims[script.mainClaim] : null;
    if (main?.trust === 'opinion') add('error', `claims: the main idea rests on ${script.mainClaim}, an opinion (decision 43)`);
  }
}

// 6) visual register: chapters, modes, mechanism cards, symbols, coral meaning, the dark scene, data plates, locations,
// sensitive topics (decisions 10, 13, 16, 21, 34–40)
if (!reg) add('error', `register: ${regFile} not found — every scene needs a chapter, a mode and a location`);
else {
  checkReferenceFidelity(reg, add);
  checkEventDirection(reg, tl, add);
  checkCausalPayoff(reg, tl, add);
  checkDemonstrations(reg, tl, add);
  checkAnatomyTrackSync(reg, tl, add);
  checkPresentation(reg, tl, add);
  checkAnatomyReferencePlan(reg, tl, add);
  checkStorySeriesPlan(reg, tl, add);
  checkDirectorCardPlan(reg, tl, add);
  checkFacelessPlan(reg, tl, add);
  checkPoseContactPlan(reg, tl, add);
  checkAnatomyStyle(reg, [...sceneSources.keys(), ...tl.scenes.map(s=>s.id)], add);
  const scenes = reg.scenes ?? {};
  const mechs = reg.mechanisms ?? {};
  const CARD = ['idea', 'parts', 'laws', 'verb', 'simplifies', 'misread', 'truth', 'status'];
  for (const [id, m] of Object.entries(mechs)) {
    const miss = CARD.filter((k) => !m[k] || (Array.isArray(m[k]) && !m[k].length));
    if (miss.length) add('error', `mechanism «${id}»: card misses ${miss.join(', ')} (decision 40)`);
    for (const p of m.parts ?? []) if (!p.part || !p.claim || !p.source) add('error', `mechanism «${id}»: every part names {part, claim, source} — a part without a claim is decor (decision 19)`);
    if (m.inside && /head|body|brain|голов|тел|мозг/i.test(m.inside)) add('error', `mechanism «${id}» sits inside «${m.inside}»: a mechanism stands apart, never inside a head or a body (decision 19)`);
    if (m.status === 'rejected' && Object.values(scenes).some((s) => s.mechanism === id)) add('error', `mechanism «${id}» was rejected but is still used`);
    else if (!['approved', 'rejected'].includes(m.status)) add('warn', `mechanism «${id}»: status «${m.status}», needs the user's approval at STOP 1`);
  }
  const moduleCache = new Map();
  const detailInventory=new Map();
  const recordDetail=(scene,layer,assembly)=>{
    const prefix=assembly.name+'.';
    const items=[...assembly.R.solids,...(assembly.R.routes??[])];
    detailInventory.set(scene+'/'+layer,new Set(items.map(x=>x.name.startsWith(prefix)?x.name.slice(prefix.length):x.name)));
  };
  const modelPath = (model) => {
    if (typeof model !== 'string' || path.isAbsolute(model) || !model.endsWith('.parts.ts')) return null;
    const localized = path.join(topicDir, model);
    return under(localized, topicDir) && ownFiles.some((f) => path.normalize(f) === localized) ? localized : null;
  };
  const loadModel = (file) => {
    if (!moduleCache.has(file)) moduleCache.set(file, tsImport(pathToFileURL(path.resolve(file)).href, import.meta.url));
    return moduleCache.get(file);
  };
  if (reg.objectBuild?.required) {
    for (const [id, sc] of Object.entries(scenes)) {
      const inventory = sc.objects;
      const isFlatLiteral = sc.interface === 'real' || sc.data;
      if (!Array.isArray(inventory)) {
        add('error', `object build: ${id} must list objects, or [] for flat graphics without tangible objects`);
        continue;
      }
      if (sc.mode === 'literal' && !isFlatLiteral && !inventory.some((o) => o?.role === 'hero')) {
        add('error', `object build: ${id} needs a built literal hero object`);
      }
      const ids = new Set();
      for (const it of inventory) {
        const label = `object build: ${id} / ${it?.id ?? '?'}`;
        const roles = ['hero', 'secondary', 'prop', 'environment'];
        const file = modelPath(it?.model);
        if (!it || typeof it.id !== 'string' || !it.id.trim() || ids.has(it.id) || !roles.includes(it.role) || !file) {
          add('error', `${label}: use a unique id, tangible-object role and topic-owned *.parts.ts`);
          continue;
        }
        ids.add(it.id);
        if (reg.referenceFidelity?.required && !['real','invented'].includes(it.reality)) {
          add('error', `${label}: classify the object as real or invented`);
        }
        if (reg.referenceFidelity?.required && it.reality === 'real' && (!Array.isArray(sc.realObjects) || !sc.realObjects.includes(it.id))) {
          add('error', `${label}: connect this real object to its reference card via scene.realObjects`);
        }
        try {
          const shapes = (await loadModel(file))[it.export ?? 'OBJECT'];
          if (shapes?.role !== it.role || !shapes?.R?.items?.length || !shapes?.parts || !shapes?.keysApplied || shapes.unsettled?.length) {
            add('error', `${label}: expected a nonempty role=${it.role} Assembly with settled paint keys`);
          } else {
            recordDetail(id,it.id,shapes);
            if (reg.anatomyStyle?.required && it.reality==='real') {
              const ref = reg.referenceFidelity?.objects?.find(o=>o?.id===it.id);
              for (const brand of physicalBrandText(shapes.svg(),ref)) add('error', `${label}: remove product branding «${brand}» from the SVG surface`);
            }
          }
        } catch (e) { add('error', `${label}: cannot load model: ${e.message}`); }
      }
    }
  }
  const usedCraft = new Set(Object.values(scenes).filter((sc) => sc.mode === 'mechanism').map((sc) => sc.mechanism));
  for (const [id, m] of Object.entries(mechs)) {
    if (!m.craft && !(reg.mechanismCraft?.required && usedCraft.has(id))) continue;
    const validId = /^[a-z][a-z0-9-]*$/.test(id);
    const planFile = validId ? path.join(contentDir, 'mechanisms', `${id}.craft.json`) : null;
    const modelFile = modelPath(m.craft?.model);
    const error = (text) => add('error', `craft «${id}»: ${text}`);
    if (!modelFile) error('link a topic-owned *.parts.ts file in craft.model');
    if (!planFile || !fs.existsSync(planFile)) { error(`missing content/mechanisms/${id}.craft.json`); continue; }
    try {
      const plan = readJson(planFile);
      const failures = craftProblems(plan, m.parts);
      failures.forEach(error);
      if (modelFile && !failures.length) {
        const mod = await loadModel(modelFile);
        const model=mod[m.craft.export ?? 'MECHANISM'];
        const failures=craftGeometryProblems(plan,model,mod.stateSweep);
        failures.forEach(error);
        if(!failures.length)for(const [scene,s] of Object.entries(scenes))
          if(s.mode==='mechanism'&&s.mechanism===id)recordDetail(scene,id,model);
      }
    } catch (e) { error(`cannot load craft plan/model: ${e.message}`); }
  }
  if(tl.scenes.length && reg.productionFlowVersion!==undefined) {
    const {inspectCraftTrajectory}=await import('./lib/craft-trajectory.mjs');
    try {
      const result=await inspectCraftTrajectory(process.cwd(),TOPIC.slug,reg,tl,contentDir);
      result.issues.forEach(msg=>add('error',msg));
      if(!result.issues.length&&result.reports.length)
        add('ok','craft trajectory: '+result.reports.reduce((n,r)=>n+r.checkedFrames,0)+' rebuilt frame(s), local physical witnesses only');
    }catch(e){ add('error','craft trajectory: '+e.message); }
  }
  if(tl.scenes.length&&(reg.scopePolicyVersion===1||reg.constructionDetail?.required===true))
    checkConstructionDetailPlan(reg,tl,add,{lookup:(scene,layer)=>detailInventory.get(scene+'/'+layer)});
  if (Object.keys(reg.metaphors ?? {}).length) add('error', 'register: `metaphors` is the old registry; describe each invented image as a mechanism card in `mechanisms` (decision 40)');
  const prodPath = path.join(contentDir, 'production-scenes.json');
  const prodManifest = fs.existsSync(prodPath) ? readJson(prodPath) : null;
  const chapters = new Map((reg.chapters ?? []).map((c) => [c.n, c]));
  const darks = [];
  const order = tl.scenes.length ? tl.scenes.map((s) => s.id) : Object.keys(scenes);
  const seen = new Map();
  checkProgression(reg, order, add);
  const allow = reg.locationReuse ?? [];
  order.forEach((id, idx) => {
    const n = idx + 1;
    const sc = scenes[id];
    if (!sc) return add('error', `register: ${id} is not declared in ${regFile}`);
    if (!['literal', 'schematic', 'mechanism', 'symbol'].includes(sc.mode)) add('error', `register: ${id} mode must be literal | schematic | mechanism | symbol (decision 19)`);
    if (sc.chapter !== undefined && !chapters.has(sc.chapter) && sc.chapter !== 0) add('error', `register: ${id} chapter ${sc.chapter} is not in \`chapters\` (0 = hook or finale)`);
    if (sc.dark) darks.push(id);
    if (sc.mode === 'mechanism') {
      if (!mechs[sc.mechanism]) add('error', `register: ${id} is a mechanism scene without a registered mechanism card («${sc.mechanism ?? '?'}»)`);
      for (const msg of mechanismEvidenceProblems(sc, (Array.isArray(prodManifest?.scenes) ? prodManifest.scenes.find(c => c?.id === id) : undefined), {
        version: prodManifest?.version, selectionVersion: reg.explanationSelection?.version
      })) add('error', 'register: '+id+' '+msg+' (decision 34)');
    }
    if (sc.mode === 'symbol') {
      const catalog = readJson('src/lib/symbols/catalog.json').symbols;
      const beats = new Set((tl.scenes.find((s) => s.id === id)?.beats ?? []).map((b) => b.id));
      if (!(sc.symbols ?? []).length) add('error', `register: ${id} is a symbol scene without symbols [{id, state, cause, appearsOn, leavesOn}]`);
      for (const y of sc.symbols ?? []) {
        if (!catalog[y.id]) add('error', `register: ${id} symbol «${y.id}» is not in src/lib/symbols/catalog.json; a new symbol needs the user's choice (decision 39)`);
        const miss = ['state', 'cause', 'appearsOn', 'leavesOn'].filter((k) => !String(y[k] ?? '').trim());
        if (miss.length) add('error', `register: ${id} symbol «${y.id}» misses ${miss.join(', ')} (a symbol shows a cause)`);
        for (const k of ['appearsOn', 'leavesOn']) if (y[k] && beats.size && !beats.has(y[k]) && y[k] !== 'after') add('error', `register: ${id} symbol «${y.id}» ${k} «${y[k]}» is not a beat of this scene (or «after»)`);
      }
      if (sc.interface === 'real' || sc.data) add('error', `register: ${id} shows an interface or data: these stay literal, never symbolic`);
    }
    if (sc.interface === 'real' && !['literal', 'mechanism'].includes(sc.mode)) add('error', `register: ${id} real interface requires literal mode`);
    if (sc.data && sc.data.plane !== 'frontal') add(sc.data.waiver ? 'warn' : 'error', `data accuracy: ${id} shows measured values on a «${sc.data.plane}» plane; compared values sit on a frontal plate${sc.data.waiver ? ` — waiver: ${sc.data.waiver}` : ''}`);
    if (sc.data?.plane === 'frontal' && !String(sc.data.source ?? '').trim()) add('warn', `data: ${id} plate names no source and date (decision 19)`);
    const loc = sc.location;
    if (!loc) return add('error', `register: ${id} has no location (a real location in every scene, decision 26)`);
    const hub = allow.find((a) => a.location === loc);
    if (hub && !hub.scenes.includes(n)) add('error', `location: «${loc}» is used in scene ${n}, which is not in its allowed list — design a new location`);
    const prev = seen.get(loc);
    if (prev !== undefined && n - prev > 1 && !allow.some((a) => a.location === loc && a.scenes.includes(prev) && a.scenes.includes(n)))
      add('error', `location: «${loc}» reused in scene ${n} after scene ${prev} — design a new location or record the return in locationReuse`);
    seen.set(loc, n);
  });
  // transitions (section 9): six kinds inside a chapter, never twice in a row; a hard cut only between chapters
  {
    const {tsImport} = await import('tsx/esm/api');
    const {transitionProblems} = await tsImport(new URL('../src/lib/transitions.ts', import.meta.url).href, import.meta.url);
    // scene i (from the second) declares `transition`: how the picture arrives from scene i − 1
    const idx = order.map((id, i) => i).filter((i) => i > 0 && scenes[order[i]]?.transition);
    const seq = idx.map((i) => scenes[order[i]].transition);
    const chapters = idx.length ? [scenes[order[idx[0] - 1]]?.chapter ?? 0, ...idx.map((i) => scenes[order[i]]?.chapter ?? 0)] : [];
    for (const p of transitionProblems(seq, chapters)) add('error', `transitions: ${p} (section 9)`);
  }
  // the field (light or dark) belongs to a chapter and changes only on a chapter boundary (decision of 20.11.2026)
  {
    const fieldOf = new Map((reg.chapters ?? []).filter((c) => c.field).map((c) => [c.n, c.field]));
    for (const [n, f] of fieldOf) if (!['light', 'dark'].includes(f)) add('error', `register: chapter ${n} field «${f}» must be light | dark`);
    const seenField = new Map();
    for (const id of order) {
      const sc = scenes[id];
      if (!sc || sc.chapter === undefined) continue;
      const f = sc.dark ? 'dark' : 'light';
      const want = fieldOf.get(sc.chapter) ?? seenField.get(sc.chapter);
      if (want && want !== f) {
        if (fieldOf.has(sc.chapter)) add('error', `register: ${id} is ${f} but chapter ${sc.chapter} is a ${want} chapter: the field changes only between chapters`);
        else add('error', `register: chapter ${sc.chapter} mixes light and dark scenes (${id}); declare \`chapters[].field\` and keep one field per chapter`);
      }
      if (!seenField.has(sc.chapter)) seenField.set(sc.chapter, f);
    }
    const first = order.map((id) => scenes[id]).find((s) => s?.chapter !== undefined);
    const last = [...order].reverse().map((id) => scenes[id]).find((s) => s?.chapter !== undefined);
    if (first && last && !!first.dark !== !!last.dark) add('warn', 'register: the first and the last scene have different fields; the finale returns to the opening field (section 5)');
  }
  // coral: one meaning per topic, any number of coral parts (decision 21)
  const withCoral = Object.entries(scenes).filter(([, v]) => v.coral);
  if (withCoral.length && !reg.coralMeaning) add('error', 'register: scenes declare `coral` but the register has no `coralMeaning` (one meaning per topic, decision 21)');
  for (const [id, v] of withCoral) if (reg.coralMeaning && v.coral !== true && v.coral !== reg.coralMeaning) add('error', `register: ${id} gives coral the meaning «${v.coral}», the topic's is «${reg.coralMeaning}»`);
  // the image journal: a mechanism, hero or location of another topic is not used again, unless both are one series
  if (journal) {
    const own = [
      ...Object.entries(mechs).map(([id, m]) => ({kind: 'mechanism', name: m.name ?? id})),
      ...(reg.heroes ?? []).map((h) => ({kind: 'hero', name: h})),
      ...[...new Set(Object.values(scenes).map((v) => v.location).filter(Boolean))].map((l) => ({kind: 'location', name: l})),
    ];
    for (const o of own) {
      const clash = journal.entries.find((e) => e.topic !== TOPIC.slug && e.kind === o.kind && norm(e.name) === norm(o.name) && !(reg.series && e.series === reg.series));
      if (clash) add('error', `journal: ${o.kind} «${o.name}» was already used by «${clash.topic}»; design a new one (or declare the same \`series\`, decision 14)`);
    }
  }
  // sensitive topics (decision 16): the register confirms each rule the gate will check
  const sens = briefField('sensitive');
  if (sens === 'religion') {
    const need = ['noDepiction', 'worshipNotMechanism', 'quotesWithReference', 'opinionsAsOpinions', 'exactArabic', 'restrainedSound', 'noCoralOnHoly'];
    const miss = need.filter((k) => reg.sensitive?.[k] !== true);
    if (miss.length) add('error', `sensitive: religion topic; confirm in the register \`sensitive\`: ${miss.join(', ')} (decision 16)`);
    for (const [id, sc] of Object.entries(scenes)) if (sc.mode === 'mechanism' && sc.about === 'worship') add('error', `sensitive: ${id} turns worship into a mechanism (decision 16)`);
  } else if (sens === 'politics' || sens === 'health') {
    if (reg.sensitive?.sourcesOnScreen !== true) add('error', `sensitive: ${sens} topic; confirm \`sensitive.sourcesOnScreen\` in the register (sources and hedges on screen, decision 16)`);
  }
  // craft-gate v2: block fake mode="schematic" + empty objects[] and validate *.blueprint.json files
  for (const msg of validateSchematicHonesty(reg, {manifest: prodManifest})) add('error', msg);
  if (fs.existsSync(contentDir)) {
    for (const f of walk(contentDir).filter((p) => p.endsWith('.blueprint.json'))) {
      for (const msg of validateBlueprintSheetJson(readJson(f))) add('error', `${f}: ${msg}`);
    }
  }
}

// 7) sound map of this topic: files exist (public/<slug>/ for its voice, public/audio for shared sfx), beats exist,
// events inside their scene, reviewed after the last scene change
const smFile = path.join(contentDir, 'sound-map.json');
const hashOf = (id) => {
  const f = sceneFileOf(id);
  return f ? crypto.createHash('sha256').update(fs.readFileSync(path.join(scenesDir, f))).digest('hex').slice(0, 16) : null;
};
if (fs.existsSync(smFile)) {
  const sm = readJson(smFile);
  sm._reviewed = sm._reviewed ?? {};
  for (const s of tl.scenes) {
    for (const [i,e] of (sm[s.id] ?? []).entries()) {
      try{
        const proof=authoredSfxProof(process.cwd(),e);
        if(JSON.stringify(proof??null)!==JSON.stringify(s.sfx?.[i]?.provenance??null))throw Error('rebuild timeline: authored SFX provenance changed');
      }catch(error){add('error',`sound: ${s.id} ${error.message}`);}
      if (!fs.existsSync(path.join('public', e.file))) add('error', `sound: ${s.id} missing file ${e.file}`);
      const b = (s.beats ?? []).find((x) => x.id === e.beat);
      if (!b) add('error', `sound: ${s.id} unknown beat «${e.beat}»`);
      else if (b.frame + e.offset < 0 || b.frame + e.offset >= s.durationInFrames) add('warn', `sound: ${s.id} ${e.file} at ${b.frame + e.offset} is outside the scene`);
    }
    if (stampSfx) sm._reviewed[s.id] = hashOf(s.id);
    else if (sm._reviewed[s.id] !== hashOf(s.id)) add('warn', `sound: ${s.id} scene code changed after the sound map was reviewed — re-check sfx reasons and offsets, then run with --stamp-sfx`);
  }
  if (stampSfx) {
    fs.writeFileSync(smFile, JSON.stringify(sm, null, 2) + '\n');
    add('ok', 'sound map stamped as reviewed');
  }
} else add('warn', `sound: ${smFile} not found`);

finish();
