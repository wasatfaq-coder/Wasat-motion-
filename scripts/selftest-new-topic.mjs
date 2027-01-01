#!/usr/bin/env node
// Self-test of the topic scaffold (root cause of a past miss: scripts/new-topic.mjs lagged behind the cover and
// style rules, so a fresh topic did not even compile). Creates a throw-away topic, then checks that it type-checks,
// lints, checks its covers, and rejects an empty production timeline as its only full-audit error.
// It also refuses a scene animated
// the old way (camOn, lerpCam, state outside a *.motion.ts), a solid past Assembly, a sample imported without consent,
// a repeated defect fixed without a guard, the rules of the visual register (mechanism cards, causal links per
// chapter, the light/dark field per chapter, the image journal, sensitive topics) and removes it again.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';

const slug = 'zz-selftest';
const pascal = 'ZzSelftest';
const tempDirs = [`projects/${slug}`, `public/${slug}`, `src/projects/${slug}`];
if (tempDirs.some((path) => fs.existsSync(path))) throw new Error('test topic already exists; refusing to overwrite it');
const root = fs.readFileSync('src/Root.tsx', 'utf8');
const sh = (cmd, args) => execFileSync(cmd, args, {stdio: 'pipe', encoding: 'utf8'});
let failed = null;
try {
  sh('node', ['scripts/new-topic.mjs', slug, 'Самопроверка шаблона', '--format', 'why']);
  const {tsImport}=await import('tsx/esm/api');
  const {score,studyFrames}=await tsImport(`../src/projects/${slug}/ActionStudy.tsx`,import.meta.url);
  const {pressPose}=await tsImport('../src/components/AnatomyPress.tsx',import.meta.url);
  let last, contacts=0;
  for(let f=0;f<studyFrames;f++){
    const pose=pressPose(score.sample(f).state);
    if(pose.seats.some((s,i)=>s.axis!==400 || (i>0&&s.top!==pose.seats[i-1].bottom)) ||
       pose.seats[0].bottom>207 || pose.seats[1].bottom<242 || pose.seats.at(-1).bottom!==pose.bottom ||
       pose.bottom>500 || (pose.bottom===500&&pose.cardX!==400))throw Error('broken press at frame '+f);
    if(pose.marked&&!last?.marked){
      if(pose.bottom!==500||pose.cardX!==400)throw Error('print appears outside contact');
      contacts++;
    }
    if(last&&(last.marked&&!pose.marked||Math.abs(last.cardX-pose.cardX)>8))
      throw Error('lost impression or discontinuous carrier');
    last=pose;
  }
  if(contacts!==1||last.cardX!==673||last.bottom!==365)throw Error('incomplete action study');
  sh('npx', ['tsc', '--noEmit']);
  sh('npx', ['eslint', 'src', '--max-warnings', '0']);
  sh('node', ['scripts/cover-check.mjs', '--quiet', `src/projects/${slug}/covers.ts`]);
  // A fresh scaffold must be valid editing input but must not pass a release
  // audit until it has actual timed scenes. Do not waive unrelated errors.
  sh('node', ['scripts/audit.mjs', '--quick', '--topic', slug]);
  let scaffoldErrors;
  try {
    sh('node', ['scripts/audit.mjs', '--topic', slug]);
    scaffoldErrors = [];
  } catch (e) {
    if (e.status !== 1) throw e;
    scaffoldErrors = String(e.stdout || '').split(/\r?\n/).filter(line => /^ERROR /.test(line));
  }
  const emptyTimelineError = 'ERROR timeline: scoped topic has no authored timed scenes; motion, captions and release are not verified';
  if (scaffoldErrors.length !== 1 || scaffoldErrors[0] !== emptyTimelineError)
    throw new Error(`expected only the empty-production-timeline blocker:\n${scaffoldErrors.join('\n')}`);
  if (!fs.readFileSync('src/Root.tsx', 'utf8').includes(`id="${pascal}Cover"`)) throw new Error('the scaffold did not register the cover composition');
  if (!fs.existsSync(`src/projects/${slug}/scenes.motion.ts`)) throw new Error('the scaffold did not create scenes.motion.ts');
  // the old way of animating (root cause of the motor-stand reel defects) must fail the topic audit
  fs.writeFileSync(
    `src/projects/${slug}/scenes/OldWay.tsx`,
    `import React from 'react';\nimport {useCurrentFrame} from 'remotion';\nimport {Kit} from '../../../lib/anatomy';\nimport {camOn, lerpCam} from '../../../lib/camera';\nexport const OldWay: React.FC = () => {\n  const f = useCurrentFrame();\n  const a = camOn([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]);\n  const c = lerpCam(a, a, f / 10);\n  return <Kit svg={String(c.zoom)} />;\n};\n`,
  );
  // a solid drawn straight from the kit, past Assembly, escapes the detail norm (§22.2): it must fail the topic audit
  fs.writeFileSync(
    `src/projects/${slug}/scenes/RawSolid.tsx`,
    `import * as K from '../../../vendor/anatomy/iso-kit';\nimport {anatomyProjection} from '../../../lib/anatomy';\nexport const RAW = K.solidSvg(K.slabOf({x: 0, y: 0, w: 4, d: 4, r: 1}, 0, 4, anatomyProjection(10)));\n`,
  );
  // a finished object of another topic imported without consent (§4) must fail the topic audit
  fs.writeFileSync(`src/projects/${slug}/scenes/Borrowed.ts`, `import {KIT_PAGES} from '../../../samples/UniversalKitSample';\nexport const B = KIT_PAGES.length;\n`);
  let refused = '';
  try {
    sh('node', ['scripts/audit.mjs', '--only', 'motion', '--quick', '--topic', slug]);
  } catch (e) {
    refused = String(e.stdout || '');
  }
  if (!/motion: .*camOn/.test(refused) || !/motion: .*no state from a \*\.motion\.ts/.test(refused)) throw new Error(`the topic audit did not refuse the old way of animating:\n${refused}`);
  if (!/reuse: .*Borrowed\.ts imports src\/samples\/UniversalKitSample/.test(refused)) throw new Error(`the topic audit accepted another topic's object without consent:\n${refused}`);
  if (!/detail: .*RawSolid\.tsx draws kit solids directly/.test(refused)) throw new Error(`the topic audit accepted a solid drawn past Assembly:\n${refused}`);
  for (const f of ['OldWay.tsx', 'RawSolid.tsx', 'Borrowed.ts']) fs.rmSync(`src/projects/${slug}/scenes/${f}`);
  const audit = () => {
    try {
      return {code: 0, out: sh('node', ['scripts/audit.mjs', '--quick', '--only', 'register', '--topic', slug])};
    } catch (e) {
      return {code: e.status ?? 1, out: String(e.stdout || '')};
    }
  };
  const expectError = (what, re) => {
    const r = audit();
    if (r.code === 0 || !re.test(r.out)) throw new Error(`the topic audit accepted ${what}:\n${r.out}`);
  };
  // a repeated defect fixed without its root cause and guard (decision 4); an old status (decision 15)
  const notes = `projects/${slug}/content/reviews/notes.json`;
  fs.writeFileSync(notes, JSON.stringify([{id: 'T1', status: 'fixed', repeat: true, text: 'arrow in the air', fix: 'moved it'}]));
  expectError('a repeated defect fixed without a guard', /notes: T1 is a repeated defect fixed without rootCause/);
  fs.writeFileSync(notes, JSON.stringify([{id: 'T2', status: 'verified', text: 'x'}]));
  expectError('the old status «verified»', /notes: T2 has status «verified»/);
  fs.writeFileSync(notes, JSON.stringify([{id: 'T3', status: 'fixed', text: 'first time', fix: 'done'}]));
  if (audit().code !== 0) throw new Error('the topic audit refused a first-time defect fixed in the topic (decision 4)');
  // the visual register: mechanism cards and causal links, the field per chapter, the old metaphor registry
  const regFile = `projects/${slug}/content/visual-register.json`;
  const base = JSON.parse(fs.readFileSync(regFile, 'utf8'));
  for (const name of ['productionPilot','frameDeterminism','defectEvidence','appearancePreflight'])
    if(base[name]?.required!==true || base[name].version!==1)
      throw new Error('new topic needs version 1 mandatory '+name);

  if (base.extendedQA?.required!==true) throw new Error('new topic needs mandatory event coverage');
  if (base.appearancePolicyVersion!==1) throw new Error('new topic needs the appearance policy marker');
  if (!base.constructionDetail?.required || !base.codeOnlyVisuals?.required || !base.mechanismCraft?.required || !base.objectBuild?.required || !base.screenCopy?.noMetaLabels || !base.referenceFidelity?.required || !base.anatomyStyle?.required || !base.facelessQA?.required || !base.poseContactQA?.required || !base.eventDirection?.storySeries?.enabled || !base.eventDirection?.animatic?.required || !base.eventDirection?.required || !base.eventDirection?.verticalStaging || !base.eventDirection?.demonstrations?.enabled || !base.eventDirection?.trackSync?.enabled || !base.eventDirection?.presentation?.enabled || !base.eventDirection?.referenceGate?.enabled || !base.eventDirection?.questionChain?.required) throw new Error('new topics must enable code-only visuals and craft validation');
  fs.writeFileSync(`src/projects/${slug}/scenes/Picture.tsx`, "export const P = () => <image href='hero.jpg'/>;");
  expectError('an imported background image', /code-only visuals: .*Picture.tsx/);
  fs.rmSync(`src/projects/${slug}/scenes/Picture.tsx`);
  fs.writeFileSync(`src/projects/${slug}/data/labels.json`,'{"kicker":"Вымышленный механизм"}');
  expectError('an on-screen meta-label',/screen copy: .*labels.json/);
  fs.rmSync(`src/projects/${slug}/data/labels.json`);
  if (!base.progression?.required) throw new Error('new topics must enable progression validation');
  const flatScene={chapter:1,mode:'schematic',location:'экран',objects:[],realObjects:[],
    visualLayers:[{id:'pixels',kind:'pixels',flatReason:'already a 2D grid'}]};
  const styleFixture=(scene)=>fs.writeFileSync(regFile,JSON.stringify({...base,progression:undefined,scenes:{'scene-01':scene}}));
  styleFixture(flatScene);
  const flatOk=audit();
  if(flatOk.code!==0)throw new Error(`the topic audit rejected an intrinsic 2D grid:\n${flatOk.out}`);
  styleFixture({...flatScene,objects:[{id:'pixels',role:'hero'}]});
  expectError('a physical object assigned a flat exemption',/anatomy style: scene-01\/pixels is object and cannot be marked flat/);
  styleFixture({...flatScene,visualLayers:[]});
  expectError('a missing visual inventory',/anatomy style: scene-01 needs an inventory/);
  const card = {name: 'весы привычки', idea: 'x', parts: [{part: 'чаша', claim: 'C1', source: 'S1'}], laws: 'x', verb: 'перевешивает', simplifies: 'x', misread: 'x', truth: 'x', status: 'approved'};
  // Only legacy fixtures may omit both policy flags. Check omission on
  // a fresh ordered topic before exercising the historic register checks.
  fs.writeFileSync(regFile,JSON.stringify({...base,craftPolicyVersion:undefined,strictCraft:undefined}));
  expectError('an ordered topic missing both craft markers',/cannot opt out/);
  const put = (r) => fs.writeFileSync(regFile, JSON.stringify({...base, progression: undefined, mechanismCraft: undefined, objectBuild: undefined, referenceFidelity: undefined, anatomyStyle: undefined, productionFlowVersion: undefined, craftPolicyVersion: undefined, strictCraft: undefined, ...r}));
  put({craftPolicyVersion: 2, strictCraft: true, scenes: {'scene-01': {chapter: 1, mode: 'schematic', location: 'мастерская', objects: [], realObjects: [], visualLayers: [{id: 'gpu-cutaway', kind: 'diagram', flatReason: 'Cutaway board of GPU chip.'}]}}});
  expectError('a physical cutaway disguised as schematic in strictCraft topic', /craft-gate\(scene-01\)/);
  put({mechanismCraft: {required: true}, mechanisms: {pump: card}, scenes: {'scene-01': {chapter: 1, mode: 'mechanism', mechanism: 'pump', location: 'мастерская'}}});
  expectError('a fictional mechanism without a 3D model', /craft «pump»: link a topic-owned/);
  put({objectBuild: {required: true}, scenes: {'scene-01': {chapter: 1, mode: 'literal', location: 'мастерская', objects: []}}});
  expectError('a flat literal object', /object build: scene-01 needs a built literal hero/);
  put({mechanisms: {m1: {name: 'насос'}}, scenes: {'scene-01': {chapter: 1, mode: 'mechanism', mechanism: 'm1', location: 'кухня'}}});
  expectError('a mechanism without its card', /mechanism «m1»: card misses/);
  put({mechanisms: {m1: card, m2: {...card, name: 'насос'}}, scenes: {'scene-01': {chapter: 1, mode: 'mechanism', mechanism: 'm1', location: 'кухня'}, 'scene-02': {chapter: 1, mode: 'mechanism', mechanism: 'm2', location: 'кухня'}}});
  expectError('a mechanism change without a bridge', /requires a causal bridge/);
  const alternate = JSON.parse(fs.readFileSync(regFile, 'utf8'));
  alternate.scenes['scene-02'].transition = 'morph-to-scheme';
  const first = {question: 'Как начинается процесс?', input: 'импульс', visibleAction: 'передача', result: 'движение', subject: 'первый механизм', takeaway: 'импульс начинает процесс'};
  const second = {...first, question: 'Что получается?', input: 'движение', visibleAction: 'открытие', result: 'выход', subject: 'второй механизм', takeaway: 'поток выходит', bridge: 'движение открывает второй узел'};
  alternate.progression = {required: true, scenes: {'scene-01': first, 'scene-02': second}};
  put(alternate);
  if (audit().code !== 0) throw new Error('the topic audit refused two connected mechanisms');
  alternate.progression.scenes['scene-02'] = {...first, bridge: second.bridge};
  put(alternate);
  expectError('repeated action, result and takeaway', /repeats the action, result and takeaway/);
  alternate.progression.scenes['scene-02'] = {bridge: second.bridge};
  put(alternate);
  expectError('an incomplete progression record', /requires question, input, visibleAction/);
  const linkedViaScheme = {
    mechanisms: alternate.mechanisms,
    scenes: {
      'scene-01': alternate.scenes['scene-01'],
      'scene-02': {chapter: 1, mode: 'schematic', location: 'схема'},
      'scene-03': {...alternate.scenes['scene-02'], location: 'мастерская', transition: 'bridge-object'},
    },
  };
  put(linkedViaScheme);
  expectError('a mechanism change separated by a schematic', /scene-03 requires a causal bridge.*scene-02.*scene-01/);
  linkedViaScheme.progression = {scenes: {'scene-03': {...second, bridge: 'импульс со схемы открывает второй узел'}}};
  put(linkedViaScheme);
  const legacy = audit();
  if (legacy.code !== 0) throw new Error(`the topic audit refused a documented legacy handoff through a schematic:\n${legacy.out}`);
  put({...linkedViaScheme, progression: undefined, scenes: {...linkedViaScheme.scenes, 'scene-03': {...linkedViaScheme.scenes['scene-03'], mechanism: 'm1'}}});
  if (audit().code !== 0) throw new Error('the topic audit refused an unchanged legacy mechanism');

  // dark and light chapters alternate by meaning; a dark scene in a light chapter, or a mixed chapter, is refused
  put({chapters: [{n: 1, title: 'а', field: 'light'}], scenes: {'scene-01': {chapter: 1, mode: 'literal', location: 'а', dark: true}}});
  expectError('a dark scene in a light chapter', /scene-01 is dark but chapter 1 is a light chapter/);
  put({chapters: [], scenes: {'scene-01': {chapter: 1, mode: 'literal', location: 'а'}, 'scene-02': {chapter: 1, mode: 'literal', location: 'б', dark: true}}});
  expectError('a chapter mixing light and dark scenes', /chapter 1 mixes light and dark/);
  put({chapters: [{n: 1, title: 'а', field: 'light'}, {n: 2, title: 'б', field: 'dark'}, {n: 3, title: 'в', field: 'light'}], scenes: {'scene-01': {chapter: 1, mode: 'literal', location: 'а'}, 'scene-02': {chapter: 2, mode: 'literal', location: 'б', dark: true}, 'scene-03': {chapter: 3, mode: 'literal', location: 'в'}}});
  if (audit().code !== 0) throw new Error('the topic audit refused light and dark chapters that alternate by meaning');
  put({metaphors: {x: {}}, scenes: {}});
  expectError('the old metaphor registry', /`metaphors` is the old registry/);
  // the image journal: another topic's mechanism is refused, the same series is allowed
  const LOG = 'docs/style/images-log.json';
  const log = fs.readFileSync(LOG, 'utf8');
  try {
    fs.writeFileSync(LOG, JSON.stringify({entries: [{topic: 'other', kind: 'mechanism', name: 'Весы привычки', series: 'привычки'}]}));
    put({mechanisms: {m1: card}, scenes: {'scene-01': {chapter: 1, mode: 'mechanism', mechanism: 'm1', location: 'кухня'}}});
    expectError('a mechanism of another topic', /journal: mechanism «весы привычки» was already used by «other»/);
    put({series: 'привычки', mechanisms: {m1: card}, scenes: {'scene-01': {chapter: 1, mode: 'mechanism', mechanism: 'm1', location: 'кухня'}}});
    if (audit().code !== 0) throw new Error('the topic audit refused a mechanism repeated inside its series (decision 14)');
  } finally {
    fs.writeFileSync(LOG, log);
  }
  // a religion topic must confirm the sensitive rules (decision 16)
  put({scenes: {}});
  const briefFile = `projects/${slug}/content/brief.yaml`;
  fs.writeFileSync(briefFile, fs.readFileSync(briefFile, 'utf8').replace(/^sensitive: .*$/m, 'sensitive: religion'));
  expectError('a religion topic without the sensitive checklist', /sensitive: religion topic; confirm/);
} catch (e) {
  failed = String(e.stdout || '') + String(e.stderr || '') + String(e.message || '');
} finally {
  for (const d of tempDirs) fs.rmSync(d, {recursive: true, force: true});
  fs.writeFileSync('src/Root.tsx', root);
}
if (failed) {
  console.log(`selftest-new-topic FAILED:\n${failed.slice(-1500)}`);
  process.exitCode = 1;
} else console.log('selftest-new-topic ok: a fresh topic compiles, lints and checks its covers; its empty timeline still blocks full release');
