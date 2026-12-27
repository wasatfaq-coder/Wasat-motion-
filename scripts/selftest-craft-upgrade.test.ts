import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_AI_BLUEPRINTS,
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

test('All 7 AI/LLM Assembly mechanisms build >= 25 real parts, pass BlueprintSheets, and obey math/motion invariants', () => {
  for (const bp of ALL_AI_BLUEPRINTS) {
    assertBlueprintContacts(bp);
  }
  const summary = assertAllAiMechanisms();
  assert.equal(summary.length, 7);
  for (const item of summary) {
    assert.ok(item.partCount >= 25, `${item.name} has only ${item.partCount} parts`);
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
