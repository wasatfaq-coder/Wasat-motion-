import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_AI_BLUEPRINTS,
  assertAiBlueprintPose,
  assertAllAiMechanisms,
  attentionState,
  buildAttentionPrismMatrix,
  buildAutoregressiveLoopRig,
  buildContextWindowFrame,
  buildEmbeddingSpaceStage,
  buildProbabilitySelectorGate,
  buildTokenizerConveyor,
  buildTransformerLayerStack,
  contextWindowState,
  embeddingSpaceState,
  layerStackState,
  loopRigState,
  probabilityGateState,
  softmax,
  tokenizerState,
} from '../src/lib/ai-mechanisms';
import {
  assertBlueprintContacts,
  checkBlueprintContacts,
  validateBlueprintIntegrity,
  type BlueprintSheet,
} from '../src/lib/blueprint-sheet';
import {
  findRefsTmpLeaks,
  validateBlueprintSheetJson,
  validateSchematicHonesty,
} from './lib/craft-gate.mjs';
import {
  GRAPHICS_BAND_360,
  PHONE_HEIGHT,
  PHONE_WIDTH,
  detectHeroOccupancy,
} from './lib/anatomy-qa-extended.mjs';

test('craft-gate blocks physical device/cutaway disguised as mode=schematic with empty objects[]', () => {
  const fake = {
    craftPolicyVersion: 2,
    strictCraft: true,
    referenceFidelity: {required: true, objects: []},
    mechanisms: {},
    scenes: {
      'scene-02': {
        mode: 'schematic',
        realObjects: [],
        objects: [],
        visualLayers: [
          {id: 'board-schematic', kind: 'diagram', flatReason: 'Cutaway board of GPU and VRAM chip.'},
        ],
      },
    },
  };
  const issues = validateSchematicHonesty(fake);
  assert.ok(issues.length >= 1, 'Expected craft-gate to catch fake schematic GPU cutaway');
  assert.match(issues[0], /craft-gate\(scene-02\)/);
});

test('craft-gate allows honest flat chart/table schematic and skips legacy non-strict topics', () => {
  const flatChart = {
    craftPolicyVersion: 2,
    strictCraft: true,
    scenes: {
      'scene-01': {
        mode: 'schematic',
        realObjects: [],
        objects: [],
        visualLayers: [{id: 'bars', kind: 'chart', flatReason: 'Bar chart of values.'}],
      },
    },
  };
  assert.deepEqual(validateSchematicHonesty(flatChart), []);

  const legacy = {
    scenes: {
      'scene-02': {
        mode: 'schematic',
        realObjects: [],
        objects: [],
        visualLayers: [{id: 'board', kind: 'diagram', flatReason: 'GPU cutaway chip'}],
      },
    },
  };
  assert.deepEqual(validateSchematicHonesty(legacy), []);
});

test('strict craft rejects unregistered physical heroes even with a fake chart; genuine GPU data stays flat', () => {
  const scene = {mode: 'schematic', realObjects: [], objects: [], visualLayers: [
    {id: 'values', kind: 'chart', flatReason: 'Bar chart of GPU performance values.'},
  ]};
  const reg = {craftPolicyVersion: 2, strictCraft: false, productionFlowVersion: 1, scenes: {shot: scene}};
  const manifest = (hero: string, heroDescription: string, what: string) => ({scenes: [{id: 'shot', hero, heroDescription, action: {what}}]});
  // Removing the boolean alone does not disable a declared v2 policy.
  const wrench = manifest('wrench', 'A wrench on a nut', 'The wrench turns the nut');
  const fake = validateSchematicHonesty(reg, {manifest: wrench});
  assert.ok(fake.some(m => m.includes('craft-gate(shot)')));
  assert.ok(fake.some(m => m.includes('opt out')));
  const russian = manifest('ключ', 'Гаечный ключ на гайке', 'Ключ поворачивает гайку');
  assert.ok(validateSchematicHonesty({...reg, strictCraft: true}, {manifest: russian}).some(m => m.includes('craft-gate(shot)')));
  const physicalGpu = manifest('GPU', 'GPU board', 'A physical GPU board rotates');
  assert.ok(validateSchematicHonesty({...reg, strictCraft: true}, {manifest: physicalGpu}).some(m => m.includes('craft-gate(shot)')));
  assert.ok(validateSchematicHonesty({...reg, strictCraft: true, scenes: {shot: {...scene, visualLayers: [{id: 'values', kind: 'chart', flatReason: 'GPU board cutaway chart'}]}}}).length);
  const genuineGpu = manifest('gpu-performance-chart', 'Bar chart of GPU performance', 'Bar height changes to reflect benchmark values');
  assert.deepEqual(validateSchematicHonesty({...reg, strictCraft: true}, {manifest: genuineGpu}), []);
  // Graph is the canonical visual-layer kind used by the Anatomy register.
  const graphScene = {...scene, visualLayers: [{id: 'values', kind: 'graph', flatReason: 'Bar graph of GPU performance'}]};
  const chartTransition = manifest('gpu-performance-chart', 'Bar chart of GPU performance', 'GPU performance chart turns into a table of values');
  assert.deepEqual(validateSchematicHonesty({...reg, strictCraft: true, scenes: {shot: graphScene}}, {manifest: chartTransition}), []);
  // Explicit opt-out is rejected even when the version marker is removed.
  for (const marker of [{strictCraft: false}, {strictCraft: null}, {craftPolicyVersion: 1}, {craftPolicyVersion: 'invalid'}]) {
    assert.ok(validateSchematicHonesty({productionFlowVersion: 1, ...marker, scenes: {shot: scene}}, {manifest: genuineGpu}).some(m => m.includes('opt out')));
  }
});

test('craft-gate requires mechanism card & model for mode=mechanism and referenceFidelity for literal realObjects', () => {
  const bad = {
    strictCraft: true,
    referenceFidelity: {required: true, objects: []},
    mechanisms: {},
    scenes: {
      'scene-01': {mode: 'mechanism', mechanism: 'token-gate', objects: [], realObjects: []},
      'scene-02': {mode: 'literal', objects: [], realObjects: ['kettle-v2']},
    },
  };
  const issues = validateSchematicHonesty(bad);
  assert.ok(issues.some((m) => m.includes('scene-01') && m.includes('mechanisms')));
  assert.ok(issues.some((m) => m.includes('scene-02') && m.includes('kettle-v2')));
});

test('BlueprintSheet validates mounts, real 2-view requirement, contact gaps, and blocks .refs-tmp/ refs', () => {
  const broken: BlueprintSheet = {
    objectId: 'demo-kettle',
    kind: 'real',
    units: 'kit',
    bounds: {width: 20, depth: 20, height: 24},
    sources: [{id: 's1', view: 'front', ref: '.refs-tmp/demo/front.png'}],
    parts: [
      {id: 'base', mount: 'missing-parent', dimensions: [20, 20, 4], purpose: 'Base'},
      {id: 'lid', mount: 'base', dimensions: [14, 14, 2], purpose: 'Lid'},
    ],
    contacts: [
      {
        id: 'lid-gap',
        fromPart: 'lid',
        toPart: 'base',
        fromPoint: [0, 0, 10],
        toPoint: [0, 0, 6],
        tolerance: 0.25,
        mode: 'seat',
      },
    ],
  };
  const tsIssues = validateBlueprintIntegrity(broken);
  assert.ok(tsIssues.some((s) => s.includes('2 distinct reference views')));
  assert.ok(tsIssues.some((s) => s.includes('.refs-tmp/')));
  assert.ok(tsIssues.some((s) => s.includes('ground')));
  assert.ok(tsIssues.some((s) => s.includes('exceeds tolerance')));

  const jsonIssues = validateBlueprintSheetJson(broken);
  assert.ok(jsonIssues.length >= 3);

  const leaks = findRefsTmpLeaks([
    {file: 'src/ok.ts', content: 'export const x = 1;'},
    {file: 'src/bad.ts', content: 'import img from ".refs-tmp/gpu/top.png";'},
  ]);
  assert.equal(leaks.length, 1);
  assert.match(leaks[0], /src\/bad\.ts/);
});

test('JSON and TS contact-coordinate checks reject aligned points outside Assembly envelope; preserve genuine in-bounds anchors', () => {
  const valid: BlueprintSheet = {
    objectId: 'seat', kind: 'mechanism', units: 'kit',
    bounds: {width: 20, depth: 16, height: 12},
    sources: [{id: 's1', view: 'front', ref: 'docs/fixture.md'}],
    parts: [{id: 'base', mount: 'ground', dimensions: [20, 16, 2], purpose: 'plinth'},
      {id: 'top', mount: 'base', dimensions: [12, 12, 3], purpose: 'plate'}],
    contacts: [{id: 'seat', fromPart: 'top', toPart: 'base', mode: 'seat', fromPoint: [0, 0, 2], toPoint: [0, 0, 2], tolerance: 0.1}],
  };
  assert.deepEqual(validateBlueprintSheetJson(valid), []);
  for (const malformed of [
    {...valid, units: 'meters'}, {...valid, sources: []}, {...valid, kind: 'unknown'},
    {...valid, parts: [{...valid.parts[0], dimensions: [1, 2]}, valid.parts[1]]},
    {...valid, parts: [...valid.parts, valid.parts[0]]},
    {...valid, contacts: [...valid.contacts, valid.contacts[0]]},
    {...valid, parts: [...valid.parts, {id: 'loop', mount: 'loop', dimensions: [1, 1, 1], purpose: 'bad'}]},
    {...valid, contacts: [{...valid.contacts[0], fromPart: 'base'}]},
    {...valid, contacts: [{...valid.contacts[0], mode: 'fake'}]},
    {...valid, parts: [null]}, {...valid, contacts: [null]},
  ]) {
    const jsonIssues = validateBlueprintSheetJson(malformed);
    assert.ok(jsonIssues.length > 0);
    assert.deepEqual(validateBlueprintIntegrity(malformed as unknown as BlueprintSheet), jsonIssues);
  }

  assert.deepEqual(validateBlueprintIntegrity(valid), []);
  assert.equal(assertBlueprintContacts(valid)[0].ok, true);
  for (const point of [[1000, 1000, 1000], [10.01, 0, 2], [0, -8.01, 2], [0, 0, -0.01], [0, 0, 12.01]] as const) {
    const malformed: BlueprintSheet = {...valid, contacts: [{...valid.contacts[0], fromPoint: point, toPoint: point}]};
    assert.ok(validateBlueprintSheetJson(malformed).some(m => m.includes('outside Assembly bounds')));
    assert.ok(validateBlueprintIntegrity(malformed).some(m => m.includes('outside Assembly bounds')));
    assert.equal(checkBlueprintContacts(malformed)[0].ok, false);
    assert.throws(() => assertBlueprintContacts(malformed), /outside Assembly bounds/);
  }
  for (const tolerance of [NaN, Infinity, -1]) {
    const malformed: BlueprintSheet = {...valid, contacts: [{...valid.contacts[0], tolerance}]};
    assert.ok(validateBlueprintSheetJson(malformed).some(m => m.includes('nonnegative tolerance')));
    assert.ok(validateBlueprintIntegrity(malformed).some(m => m.includes('nonnegative tolerance')));
    assert.equal(checkBlueprintContacts(malformed)[0].ok, false);
  }
  for (const invalid of [[0, 0], [0, 0, NaN], ['0', '0', '2']]) {
    const malformed: BlueprintSheet = {...valid, contacts: [{...valid.contacts[0], fromPoint: invalid as unknown as BlueprintSheet['contacts'][number]['fromPoint']}]};
    assert.ok(validateBlueprintSheetJson(malformed).some(m => m.includes('finite numeric XYZ')));
    assert.ok(validateBlueprintIntegrity(malformed).some(m => m.includes('finite numeric XYZ')));
    assert.equal(checkBlueprintContacts(malformed)[0].ok, false);
  }
});

test('All 7 AI/LLM Assembly mechanisms build >= 30 real parts, pass BlueprintSheets, and obey math/motion invariants', () => {
  const spec = fs.readFileSync('docs/ai-mechanisms.md','utf8');
  for (const bp of ALL_AI_BLUEPRINTS) {
    assert.equal(bp.sources[0].ref,'docs/ai-mechanisms.md#'+bp.objectId);
    assert.ok(spec.includes('### '+bp.objectId+'\n'));
    assertBlueprintContacts(bp);
    assert.deepEqual(validateBlueprintSheetJson(bp), []);
  }
  const summary = assertAllAiMechanisms();
  assert.equal(summary.length, 7);
  for (const item of summary) {
    assert.ok(item.partCount >= 30, `${item.name} has only ${item.partCount} parts`);
    assert.deepEqual(item.lintIssues, [], `${item.name} lint issues: ${item.lintIssues.join('; ')}`);
  }

  // Softmax sanity
  const s = softmax([1, 2, 3]);
  assert.ok(Math.abs(s.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(s[2] > s[1] && s[1] > s[0]);

  // Tokenizer anticipation dip & active cut contact
  const tokStart = tokenizerState(0);
  const tokCut = tokenizerState(92);
  assert.equal(tokStart.cutterDrop, 0);
  assert.ok(tokCut.cutterDrop > 0.7, 'Expected cutter to engage during cut phase');

  // Embedding space locks probe onto target cluster
  const embStart = embeddingSpaceState(0);
  const embLock = embeddingSpaceState(220);
  assert.ok(embLock.nearestDistance < embStart.nearestDistance);

  // Context window stays strictly within rack bounds
  const ctx0 = contextWindowState(0);
  const ctxEnd = contextWindowState(299);
  assert.equal(ctx0.windowStart, 0);
  assert.ok(ctxEnd.windowStart > 2.5 && ctxEnd.windowStart <= 3);

  // Attention weights strictly sum to 1.0 and peak changes meaningfully
  const att = attentionState(140);
  assert.ok(Math.abs(att.weights.reduce((a, b) => a + b, 0) - 1) < 1e-6);

  // Transformer layer stack ascends monotonically L1 -> L5
  const l0 = layerStackState(0);
  const lEnd = layerStackState(280);
  assert.equal(l0.activeLayer, 0);
  assert.equal(lEnd.activeLayer, 4);

  // Probability gate settles cleanly on winner with zero overshoot & exact distribution sum
  const pLock = probabilityGateState(260);
  assert.equal(pLock.locked, true);
  assert.equal(pLock.pawlPos, pLock.winnerIndex);
  assert.ok(pLock.dropProgress > 0.9);
  assert.ok(Math.abs(pLock.probabilities.reduce((a, b) => a + b, 0) - 1) < 1e-6);

  // Autoregressive loop seats returning token into slot #5 cleanly
  const loop0 = loopRigState(0);
  const loopEnd = loopRigState(260);
  assert.equal(loop0.seated, false);
  assert.equal(loopEnd.seated, true);

  // Individual SVG outputs are non-empty genuine Assembly markup
  for (const built of [
    buildTokenizerConveyor(95),
    buildEmbeddingSpaceStage(190),
    buildContextWindowFrame(160),
    buildAttentionPrismMatrix(140),
    buildTransformerLayerStack(180),
    buildProbabilitySelectorGate(230),
    buildAutoregressiveLoopRig(130),
  ]) {
    assert.ok(built.svg.includes('iso-fill'), `${built.name} missing Assembly iso-fill`);
    assert.ok(built.svg.length > 5000, `${built.name} SVG unexpectedly small`);
  }
});

test('detectHeroOccupancy catches empty band and collapsed-speck object, passes properly framed hero', () => {
  const makeCreamFrame = () => {
    const buf = Buffer.alloc(PHONE_WIDTH * PHONE_HEIGHT * 3);
    for (let i = 0; i < buf.length; i += 3) {
      buf[i] = 246;
      buf[i + 1] = 241;
      buf[i + 2] = 232;
    }
    return buf;
  };
  const paintRect = (buf: Buffer, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const idx = (y * PHONE_WIDTH + x) * 3;
        buf[idx] = 40;
        buf[idx + 1] = 42;
        buf[idx + 2] = 48;
      }
    }
  };

  // Empty graphics band
  const empty = detectHeroOccupancy({timeSeconds: 0, rgb: makeCreamFrame()});
  assert.equal(empty.defects[0]?.code, 'empty-graphics-band');

  // Collapsed speck inside graphics band (e.g. wrong projection scale shrinking 3D mesh to a dot)
  const speck = makeCreamFrame();
  const [gx0, gy0] = GRAPHICS_BAND_360;
  paintRect(speck, gx0 + 140, gy0 + 120, gx0 + 165, gy0 + 145);
  const collapsed = detectHeroOccupancy({timeSeconds: 1.5, rgb: speck});
  assert.equal(collapsed.defects[0]?.code, 'collapsed-hero');

  // Properly framed hero occupying solid portion of graphics band
  const good = makeCreamFrame();
  paintRect(good, gx0 + 60, gy0 + 50, gx0 + 270, gy0 + 230);
  const ok = detectHeroOccupancy({timeSeconds: 2.0, rgb: good});
  assert.deepEqual(ok.defects, []);
  assert.ok(ok.areaFraction > 0.25);
});

test('ordered scenes cannot lose both craft flags or disguise hardware as a chart', () => {
  const sc = {mode:'schematic', objects:[], realObjects:[], visualLayers:[{kind:'chart', id:'chart'}]};
  const registry = {productionFlowVersion:1, strictCraft:true, craftPolicyVersion:2, scenes:{s:sc}};
  const check = (heroDescription:string) => validateSchematicHonesty(registry, {
    manifest:{scenes:[{id:'s',hero:'unit',heroDescription, action:{what:'Рука поворачивает ручку'}}]},
  });
  for (const hero of ['Ноутбук', 'Велосипед', 'Электрический трансформатор']) assert.ok(check(hero).length);
  assert.deepEqual(check('График температуры насоса'), []);
  assert.match(validateSchematicHonesty({productionFlowVersion:1,scenes:{s:sc}}).join(),/strictCraft/);
  assert.match(validateSchematicHonesty({...registry,scenes:{s:{...sc,heroKind:'physical'}}}).join(),/schematic/);
  const mech={...registry,scenes:{s:{mode:'mechanism',mechanism:'m'}}};
  const timed={...mech, mechanisms:{m:{craft:{model:'rig.parts.ts'}}}};
  assert.match(validateSchematicHonesty(timed,{modelExists:()=>false}).join(),/craft.model/);
  assert.deepEqual(validateSchematicHonesty(timed,{modelExists:()=>true}),[]);
  for (const model of [undefined, '../outside.parts.ts', '/tmp/other.parts.ts','fake.svg']) {
    assert.match(validateSchematicHonesty({...mech, mechanisms:{m:{libraryRef:'made-up',craft:{model}}}}).join(),/craft.model/);
  }
});

// Inspect the same 3D prisms used by the renderer. The state alone cannot prove contact.
function slab(build:ReturnType<typeof buildTokenizerConveyor>, id:string) {
  const s = build.assembly.R.solids.find((p:{name:string}) => p.name === build.assembly.name + '.' + id);
  assert.equal(s?.kind,'prism',id);
  const xs = s.poly.map(([x]:number[]) => x);
  const ys = s.poly.map((p:number[]) => p[1]);
  return {left:Math.min(...xs),right:Math.max(...xs),y:(Math.max(...ys)+Math.min(...ys))/2,z:s.s0,top:s.s1};
}

test('token train never intersects and the blade seats at two distinct stationary seams', () => {
  const seams:number[]=[];
  let previous, lastCut=0;
  for(let f=0;f<300;f++){
    const build=buildTokenizerConveyor(f);
    const st=tokenizerState(f);
    const blocks=[0,1,2,3].map(i=>slab(build,'tok-'+i));
    const blade=slab(build,'cutter-blade');
    const active=blade.z<=blocks[0].top;
    assert.equal(Boolean(st.cutFlash),active);
    assert.deepEqual(build.lintIssues,[]);
    for(let i=1;i<4;i++)assert.ok(blocks[i-1].right<=blocks[i].left+1e-6,'overlap at '+f);
    if(active) {
      assert.deepEqual(previous,blocks);
      const left=blocks.findIndex(b=>Math.abs(b.right-blade.left)<1e-6);
      assert.ok(left>=0 && left<3 && Math.abs(blocks[left+1].left-blade.right)<1e-6,'blade at '+f);
      if(st.cuts!==lastCut) {
        assert.ok(Math.abs(blade.z-6.4)<1e-6);
        seams.push(left);
      }
    }
    assert.equal(st.cuts,seams.length);
    lastCut=st.cuts;
    previous=blocks;
    if(f===96) {
      const bad=structuredClone(ALL_AI_BLUEPRINTS[0]);
      bad.contacts[0].fromPoint[2]=2.2;
      assert.throws(()=>assertAiBlueprintPose(bad,build.assembly,f),/misses/);
    }
  }
  assert.deepEqual(seams,[2,1]);
});

test('drawing, window counter, selector lock and return contact agree at transitions', () => {
  let slot=-1;
  for(let f=0;f<300;f++){
    const st=contextWindowState(f);
    assert.equal(st.activeSlot-st.evictedCount+1,5);
    if(st.activeSlot!==slot){
      const build=buildContextWindowFrame(f);
      const tops=Array.from({length:8},(_,i)=>slab(build,'slot-'+i).top);
      assert.equal(tops.filter(z=>z>8).length,5);
      assert.equal(tops.indexOf(Math.max(...tops)),st.activeSlot);
      slot=st.activeSlot;
    }
    const loop=loopRigState(f);
    assert.equal(loop.seated,loop.loopProgress===1);
    assert.equal(loop.cycleCount,loop.seated?2:1);
  }
  for(const f of [177,195,196,299]){
    const rig=buildAutoregressiveLoopRig(f);
    const block=slab(rig,'loop-token'), socket=slab(rig,'target-socket');
    const gap=Math.hypot((block.left+block.right-socket.left-socket.right)/2,block.y-socket.y,block.z-socket.top);
    assert.equal(gap<1e-6,f>=196);
    assert.equal(loopRigState(f).seated,gap<1e-6);
  }
  for(const f of [0,150,157,158,299]){
    const gate=buildProbabilitySelectorGate(f);
    assert.equal(gate.assembly.R.solids.some((s:{name:string})=>s.name.endsWith('.winner-token')),f>=158);
    if(f>=158)assert.equal(probabilityGateState(f).pawlPos,probabilityGateState(f).winnerIndex);
  }
});

test('empty CLI inputs cannot pass as checked data, captionless shots stay legal',()=>{
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-empty-'));
  const invoke=(script:string,...args:string[])=>spawnSync(process.execPath,[path.resolve('scripts',script),...args],{cwd,encoding:'utf8'});
  try {
    assert.notEqual(invoke('blueprint-check.mjs','--topic','unknown').status,0);
    assert.notEqual(invoke('blueprint-check.mjs','missing.blueprint.json').status,0);
    fs.mkdirSync(path.join(cwd,'projects/test/content'),{recursive:true});
    fs.mkdirSync(path.join(cwd,'src/projects/test/data'),{recursive:true});
    fs.writeFileSync(path.join(cwd,'projects/test/content/visual-register.json'),'{}');
    const timeline=path.join(cwd,'src/projects/test/data/timeline.json');
    fs.writeFileSync(timeline,JSON.stringify({fps:60,scenes:[]}));
    assert.equal(invoke('blueprint-check.mjs','--topic','test').status,2);
    assert.equal(invoke('blueprint-check.mjs','--topic','test','--trajectory').status,2);
    assert.equal(invoke('check-text.mjs','--timeline',timeline).status,1);
    fs.writeFileSync(timeline,JSON.stringify({fps:60,scenes:[{id:'silent',durationInFrames:120,pages:[]}]}));
    const valid=invoke('check-text.mjs','--timeline',timeline);
    assert.equal(valid.status,0);
    assert.match(valid.stdout,/not applicable/i);
  } finally {fs.rmSync(cwd,{recursive:true,force:true});}
});
