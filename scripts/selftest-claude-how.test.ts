import {attentionCopy, MOTION, numberStyle, safeFrame} from '../src/projects/claude-how/scenes/attention.motion';
import {COLORS, contrastRatio} from '../src/theme/tokens';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ATTENTION_TOKENS,
  SCENE05_BLUEPRINT,
  SCENE05_DURATION_FRAMES,
  assertScene05Invariants,
  attentionBridgeState,
  buildAttentionBridge,
} from '../src/projects/claude-how/scene05Attention.parts';

test('claude-how Scene 5 obeys Option B (zero imports from ai-mechanisms.ts)', () => {
  const partsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/projects/claude-how/scene05Attention.parts.ts'),
    'utf8',
  );
  const sceneSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/projects/claude-how/scenes/Scene05Attention.tsx'),
    'utf8',
  );
  assert.doesNotMatch(partsSrc, /from\s+['"][^'"]*ai-mechanisms/);
  assert.doesNotMatch(sceneSrc, /from\s+['"][^'"]*ai-mechanisms/);
});

test('claude-how Scene 5 BlueprintSheet, softmax=1.00, part count >= 40, and zero Assembly lint issues', () => {
  assert.doesNotThrow(() => assertScene05Invariants());
  assert.equal(SCENE05_BLUEPRINT.objectId, 'attention-bridge');

  const settled = buildAttentionBridge(SCENE05_DURATION_FRAMES);
  assert.ok(settled.partCount >= 40, `Expected >= 40 parts, got ${settled.partCount}`);
  assert.deepEqual(settled.lintIssues, [], `Assembly lint issues: ${settled.lintIssues.join('; ')}`);

  // Softmax conservation at start, anticipation, mid-action, and settled hold
  for (const frame of [0, 30, 80, 140, 220, SCENE05_DURATION_FRAMES]) {
    const st = attentionBridgeState(frame);
    const sum = st.weights.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6, `frame ${frame}: softmax sum ${sum} != 1`);
  }

  // Dominant token must be КОТ (index 1) and second strongest ЗАКРЫВАЕТ (index 2)
  assert.equal(settled.state.dominantIndex, 1);
  assert.equal(ATTENTION_TOKENS[1].label, 'КОТ');
  assert.ok(settled.state.weights[1] > settled.state.weights[2]);
  assert.ok(settled.state.weights[2] > settled.state.weights[3]);
  assert.ok(settled.state.weights[3] > settled.state.weights[0]);
  assert.ok(settled.state.weights[0] > settled.state.weights[4]);
});

test('claude-how Scene 5 motion is deterministic with anticipation -> action -> hold', () => {
  const s0 = attentionBridgeState(0);
  const sAnt = attentionBridgeState(28);
  const sAct = attentionBridgeState(90);
  const sHold = attentionBridgeState(260);
  assert.equal(s0.phase, 'idle');
  assert.equal(attentionBridgeState(159).phase, 'action');
  assert.equal(attentionBridgeState(160).phase, 'settle');
  assert.equal(attentionBridgeState(192).phase, 'settle');
  assert.equal(attentionBridgeState(193).phase, 'hold');
  assert.equal(sAnt.phase, 'anticipation');
  assert.equal(sAct.phase, 'action');
  assert.equal(sHold.phase, 'hold');
  assert.deepEqual(attentionBridgeState(90).weights, sAct.weights);
});

test('phone labels and all three caption pages respect safe area, reading time and contrast', () => {
  assert.ok(numberStyle.fontSize >= 32 && contrastRatio(numberStyle.fill, COLORS.bg) >= 4.5);
  for(const [i,page] of attentionCopy.entries()) {
    assert.ok((attentionCopy[i+1]?.from ?? SCENE05_DURATION_FRAMES)-page.from >= 90);
  }
  for(const f of [0,95,96,159,160,191,192,193,299]){
    const {plates}=MOTION[0].pose(f);
    assert.equal(plates?.length,13);
    for(const p of plates ?? []) {
      assert.ok(p.x>=safeFrame.x0 && p.y>=safeFrame.y0 && p.x+p.w<=safeFrame.x1 && p.y+p.h<=safeFrame.y1, p.name);
    }
  }
});
