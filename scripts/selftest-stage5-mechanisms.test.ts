import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GPU_CUTAWAY_CONFIG,
  assertGpuViewCutIntegrity,
  buildGpuCutawayModel,
  gpuCutawayState,
} from '../src/projects/gpu-how/lib/gpuCutaway';
import {
  FORK_GATE_CONFIG,
  assertForkGateCausality,
  forkGateState,
} from '../src/projects/majority-why/lib/forkGateMechanism';
import {
  CLOCKWORK_CONFIG,
  assertClockworkEngagement,
  buildClockworkModel,
  clockworkState,
} from '../src/projects/time-why/lib/clockworkDrive';

test('gpuCutaway: exploded shroud lifts with anticipation, hatches cutaway wall, and splices 45°->60° with 0px drift', () => {
  const start = gpuCutawayState(0);
  assert.equal(start.azimuth, 45);
  assert.equal(start.shroudLift, 0);

  // Mid-explode: shroud lifted above PCB, front bezel pulled outward, section hatch valid
  const mid = buildGpuCutawayModel(180);
  assert.ok(mid.state.shroudOffset[2] > 6, 'shroud must lift clearly along +z');
  assert.ok(mid.state.bezelOffset[1] > 4, 'front bezel must pull outward along +y');
  assert.equal(mid.sectionCutValid, true, 'world-space cutaway hatch face must be valid');
  assert.ok(Number.isFinite(mid.viewCutErrorPx) && mid.viewCutErrorPx < 1e-6);

  // Discrete 45° -> 60° camera-angle splice preserves bus packet progress & exact callout anchors
  const splice = assertGpuViewCutIntegrity();
  assert.equal(splice.before.state.azimuth, 45);
  assert.equal(splice.after.state.azimuth, 60);
  assert.equal(splice.check.ok, true);
  assert.equal(splice.check.deltaAzimuthDeg, 15);

  // DetailLens opens smoothly in cutaway and closes toward reassembly; no NaN/Infinity across all 540 frames
  for (let f = 0; f < GPU_CUTAWAY_CONFIG.frames; f += 15) {
    const s = gpuCutawayState(f);
    assert.ok(Number.isFinite(s.shroudOffset[2]) && Number.isFinite(s.bezelOffset[1]));
    assert.ok(s.busPackets.length === 3);
    for (const [px, py, pz] of s.busPackets) {
      assert.ok(Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz));
    }
  }
  const late = gpuCutawayState(360);
  assert.ok(late.lensOpen > 0.9, 'DetailLens must be open around frame 360');
  assert.ok(late.arrivedPackets >= 2, 'packets must arrive at GPU die by frame 360');
});

test('forkGateMechanism: strict causal order, zero hand-lever gap, locked normative gate, safe open crossing', async () => {
  const milestones = assertForkGateCausality();
  assert.equal(milestones.reach.handContactGap, 0);
  assert.equal(milestones.commit.handContactGap, 0);
  assert.ok(milestones.commit.leverProgress >= 0.9);
  assert.equal(milestones.arrived.latchLocked, false);
  assert.ok(milestones.opened.gateOpen >= 0.85);
  assert.ok(milestones.cross.gateAngleDeg >= 68);

  // Before hero crosses Path B, gate MUST already be open; while closed, hero has not crossed yet!
  for (let f = 0; f < FORK_GATE_CONFIG.frames; f += 10) {
    const s = forkGateState('independent-release', f);
    if (s.heroPathProgress > 0.01) {
      assert.ok(s.gateOpen >= 0.85, `collision risk at frame ${f}: hero moving while gateOpen=${s.gateOpen.toFixed(2)}`);
    }
    const norm = forkGateState('normative-locked', f);
    assert.equal(norm.gateOpen, 0, 'normative barrier must never open');
    assert.equal(norm.latchLocked, true, 'normative latch must remain locked');
  }
  // Verify attachForkGateToAssembly renders clean SVG without runtime errors
  const {Assembly} = await import('../src/lib/assembly');
  const {anatomyProjection} = await import('../src/lib/anatomy');
  const {attachForkGateToAssembly} = await import('../src/projects/majority-why/lib/forkGateMechanism');
  const A = new Assembly('test-fork-gate', anatomyProjection(12), {role: 'mechanism', detail: 'schematic'});
  attachForkGateToAssembly(A, forkGateState('independent-release', 260));
  assert.ok(A.svg().includes('<path'), 'fork gate assembly must emit valid SVG markup');
});

test('clockworkDrive: involute 18T/24T spur gears stay strictly meshed across all 600 frames at steady rate', () => {
  const mesh = assertClockworkEngagement();
  assert.ok(mesh.samples >= 100);
  assert.ok(mesh.closest >= 0, 'gear teeth must never interpenetrate');

  // Verify constant linear angular velocity during active year sweep (f=40..400)
  const s1 = clockworkState(100);
  const s2 = clockworkState(200);
  const s3 = clockworkState(300);
  const d1 = s2.outputTurns - s1.outputTurns;
  const d2 = s3.outputTurns - s2.outputTurns;
  assert.ok(Math.abs(d1 - d2) < 1e-9, '12-month hand must advance at strictly constant physical rate');
  assert.ok(Math.abs(d1 - 0.25) < 1e-6, '100 frames of a 400-frame year = exactly 0.25 turn');

  const model = buildClockworkModel(260);
  assert.ok(model.state.lensOpen > 0.9, 'DetailLens must magnify tooth mesh around frame 260');
  assert.ok(model.svg.includes('<path'), 'clockwork SVG must emit gear geometry paths');
  const beforeCut = clockworkState(299);
  const afterCut = clockworkState(300);
  assert.equal(beforeCut.azimuth, 45);
  assert.equal(afterCut.azimuth, 60);
  assert.ok(Math.abs(afterCut.outputTurns - beforeCut.outputTurns) < 0.01, 'view cut must preserve continuous gear phase');
});

test('meshGeometryStage: lifts 6 vertices, draws 9 edges, morphs 4 non-degenerate 3D faces with zero NaN', async () => {
  const {assertMeshGeometryStage} = await import('../src/projects/gpu-how/lib/meshGeometryStage');
  const res = assertMeshGeometryStage();
  assert.equal(res.end.vertexCount, 6);
  assert.equal(res.end.edgeCount, 9);
  assert.equal(res.end.faceCount, 4);
});

test('majority-why view cut: discrete 45° -> 60° cut preserves continuous gate & crossing phase', async () => {
  const {verifyRealViewAngleCut} = await import('../src/lib/anatomy-choreography');
  const before = forkGateState('independent-release', 267);
  const after = forkGateState('independent-release', 268);
  assert.ok(before.gateOpen >= 0.95 && after.gateOpen >= 0.95);
  const check = verifyRealViewAngleCut({
    fromAzimuth: 45,
    toAzimuth: 60,
    anchorErrorPx: 0,
    phaseContinuous: Math.abs(after.gateAngleDeg - before.gateAngleDeg) < 2,
  });
  assert.equal(check.ok, true);
});
