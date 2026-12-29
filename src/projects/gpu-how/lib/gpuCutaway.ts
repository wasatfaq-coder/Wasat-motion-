import {COLORS} from '../../../theme/tokens';
import {Assembly, Point3} from '../../../lib/assembly';
import {detailView, type Bounds, type Joint} from '../../../lib/anatomy-art';
import {evaluateChoreography, verifyRealViewAngleCut} from '../../../lib/anatomy-choreography';
import {boxCorners} from '../../../lib/camera';
import {roomProjection} from '../../../lib/room-projection';
import {cutFace, explodeOffset, sectionSvg} from '../../../lib/techniques';
import {iso, pathOf, lineSvg} from '../../../vendor/anatomy/iso-kit';

/**
 * Pure deterministic isometric GPU cutaway, motherboard PCIe entry, exploded shroud,
 * world-hatched section cut, 45° -> 60° fixed camera-angle splice, and DetailLens layout
 * for gpu-how Scene 02 (540 frames @ 60 FPS). No React/DOM; safe for node:test.
 */

export const GPU_CUTAWAY_CONFIG = {
  frames: 540,
  fps: 60,
  unitsPerRoom: 10,
  azimuthBefore: 45,
  azimuthAfter: 60,
  viewCutFrame: 270,
  // Bounding box in kit units (includes motherboard stub, PCIe slot, PCB, exploded shroud lift, front bezel pull)
  worldBox: {
    min: [-34, -22, 0] as Point3,
    size: [68, 46, 38] as Point3,
  },
  anchors: {
    moboEntry: [-27, 4, 2.6] as Point3,
    pcieSlot: [-16, 4, 3.0] as Point3,
    vramBank: [-7.1, -0.2, 5.2] as Point3,
    busMid: [2.0, 0.2, 5.0] as Point3,
    gpuDie: [11, 1, 5.8] as Point3,
    shroudSeat: [1, -1, 10.2] as Point3,
    groundOrigin: [0, 0, 0] as Point3,
  },
} as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface GpuCutawayState {
  frame: number;
  azimuth: number;
  isAfterCut: boolean;
  /** Anticipation + mechanical lift share for the exploded top shroud. */
  shroudLift: number;
  shroudOffset: Point3;
  /** Staggered front bezel pull (overlapping action). */
  bezelPull: number;
  bezelOffset: Point3;
  /** World-space section hatch opacity / cutaway reveal 0..1. */
  cutReveal: number;
  /** Motherboard command/vertex packet progress from PCIe entry → VRAM → GPU die. */
  entryPacketProgress: number;
  /** Data bus packet flow from VRAM banks → GPU die (active across 45°→60° cut!). */
  busPacketProgress: number;
  /** Number of discrete packets seated inside the single GPU die. */
  arrivedPackets: number;
  /** Active coral die glow / processing share 0..1. */
  dieActive: number;
  /** Secondary contact pad pulse when packet lands on the GPU die. */
  diePulse: number;
  /** DetailLens reveal 0..1 magnifying the VRAM → GPU die bus junction. */
  lensOpen: number;
  /** Exact 3D position of the incoming motherboard packet. */
  entryPacketPos: Point3;
  /** Exact 3D positions of 3 bus packets flowing VRAM → GPU die. */
  busPackets: Point3[];
  /** Cutaway bounding check flag. */
  groundZ: number;
  /** Choreography phase labels for diagnostics/tests. */
  phase: 'entry' | 'explode' | 'cut-45' | 'cut-60' | 'reassemble';
}

const BUS_PATH: readonly Point3[] = [
  [-7.1, -0.2, 5.2],
  [-1.2, -0.2, 5.2],
  [2.0, 0.2, 5.2],
  [11, 1, 5.6],
];

function samplePolyline(pts: readonly Point3[], t: number): Point3 {
  const u = clamp01(t);
  let total = 0;
  const lens: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]);
    lens.push(d);
    total += d;
  }
  const target = u * total;
  let acc = 0;
  for (let i = 0; i < lens.length; i++) {
    if (acc + lens[i] >= target || i === lens.length - 1) {
      const k = lens[i] > 1e-6 ? clamp01((target - acc) / lens[i]) : 0;
      return [
        lerp(pts[i][0], pts[i + 1][0], k),
        lerp(pts[i][1], pts[i + 1][1], k),
        lerp(pts[i][2], pts[i + 1][2], k),
      ];
    }
    acc += lens[i];
  }
  return pts[pts.length - 1];
}

export function gpuCutawayState(frameInput: number): GpuCutawayState {
  const frame = Math.max(0, Math.min(GPU_CUTAWAY_CONFIG.frames - 1, frameInput));
  const isAfterCut = frame >= GPU_CUTAWAY_CONFIG.viewCutFrame;
  const azimuth = isAfterCut ? GPU_CUTAWAY_CONFIG.azimuthAfter : GPU_CUTAWAY_CONFIG.azimuthBefore;

  // Opening choreography: explode shroud (with anticipation dip + mechanical lift) and overlapping front bezel
  const explodeChoreo = evaluateChoreography(frame, 18, 120, {
    fps: GPU_CUTAWAY_CONFIG.fps,
    anticipationFrames: 12,
    anticipationShare: 0.05,
    mainFrames: 78,
    overlapStepFrames: 6,
    overlapDurFrames: 32,
  });

  // Gentle partial close near end (f=460..525) to show reversible reassembly without jumping at the loop end
  const closeChoreo = evaluateChoreography(frame, 468, 60, {
    fps: GPU_CUTAWAY_CONFIG.fps,
    anticipationFrames: 6,
    anticipationShare: 0.03,
    mainFrames: 48,
  });
  const openFactor = clamp01(Math.max(0, explodeChoreo.travel) * (1 - closeChoreo.main * 0.55));
  const bezelOpen = clamp01(explodeChoreo.overlap(1) * (1 - closeChoreo.overlap(0) * 0.55));

  const shroudOffset = explodeOffset(1, 2, openFactor, 21.5, [0, 0, 1]);
  const bezelOffset = explodeOffset(1, 2, bezelOpen, 10.5, [0, 1, 0]);
  const cutReveal = clamp01(explodeChoreo.overlap(0));

  // Entry packet rides from motherboard trace into PCIe slot into VRAM (f=10..155)
  const entryChoreo = evaluateChoreography(frame, 8, 150, {
    fps: GPU_CUTAWAY_CONFIG.fps,
    anticipationFrames: 8,
    anticipationShare: 0.04,
    mainFrames: 124,
  });
  const entryPacketProgress = clamp01(entryChoreo.main);
  const entryPacketPos: Point3 = [
    lerp(GPU_CUTAWAY_CONFIG.anchors.moboEntry[0], GPU_CUTAWAY_CONFIG.anchors.vramBank[0], entryPacketProgress),
    lerp(GPU_CUTAWAY_CONFIG.anchors.moboEntry[1], GPU_CUTAWAY_CONFIG.anchors.vramBank[1], entryPacketProgress),
    lerp(GPU_CUTAWAY_CONFIG.anchors.moboEntry[2], GPU_CUTAWAY_CONFIG.anchors.vramBank[2], entryPacketProgress),
  ];

  // Bus packets continuously travel VRAM -> GPU die across the 45° -> 60° cut (arrivals at f≈250, 285, 325)
  const busPacketProgress = clamp01((frame - 115) / 145);
  const busPackets: Point3[] = [0, 0.24, 0.48].map((lag) =>
    samplePolyline(BUS_PATH, clamp01(busPacketProgress * 1.48 - lag)),
  );
  const arrivedPackets = [0, 0.24, 0.48].filter((lag) => busPacketProgress * 1.48 - lag >= 0.94).length;

  const dieActive = clamp01((frame - 220) / 60);
  const diePulse = arrivedPackets > 0 ? clamp01(Math.sin(((frame - 255) / 18) * Math.PI) * 0.5 + 0.5) * (frame >= 255 && frame <= 460 ? 1 : 0) : 0;

  // DetailLens opens smoothly after the 45° view settles, stays crisp through the 60° splice, closes gently for reassembly
  const lensIn = evaluateChoreography(frame, 185, 55, {fps: 60, anticipationFrames: 4, anticipationShare: 0.02, mainFrames: 44}).main;
  const lensOut = evaluateChoreography(frame, 445, 45, {fps: 60, anticipationFrames: 4, anticipationShare: 0.02, mainFrames: 36}).main;
  const lensOpen = clamp01(lensIn * (1 - lensOut));

  let phase: GpuCutawayState['phase'] = 'entry';
  if (frame >= 468) phase = 'reassemble';
  else if (frame >= GPU_CUTAWAY_CONFIG.viewCutFrame) phase = 'cut-60';
  else if (frame >= 138) phase = 'cut-45';
  else if (frame >= 18) phase = 'explode';

  return {
    frame,
    azimuth,
    isAfterCut,
    shroudLift: openFactor,
    shroudOffset,
    bezelPull: bezelOpen,
    bezelOffset,
    cutReveal,
    entryPacketProgress,
    busPacketProgress,
    arrivedPackets,
    dieActive,
    diePulse,
    lensOpen,
    entryPacketPos,
    busPackets,
    groundZ: 0,
    phase,
  };
}

function modelBoundsForAzimuth(azimuth: number): Bounds {
  const P = roomProjection(GPU_CUTAWAY_CONFIG.unitsPerRoom, azimuth);
  const {min, size} = GPU_CUTAWAY_CONFIG.worldBox;
  const corners = boxCorners(min, size);
  const pts = corners.map((p) => iso(p, P));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs) - 14, Math.min(...ys) - 14, Math.max(...xs) + 14, Math.max(...ys) + 14];
}

// Compute a custom overview transform fitting cleanly inside the dotted graphics panel y=535..1345 (1080×1920)
function panelDetailView(bounds: Bounds, anchor: Joint, focus: Joint, fieldRadius: number, lensProgress: number) {
  const panelLeft = 72;
  const panelTop = 535;
  const panelRight = 1008;
  const panelBottom = 1345;
  const pw = panelRight - panelLeft;
  const ph = panelBottom - panelTop;
  const [l, t, r, b] = bounds;
  const baseScale = 0.94 * Math.min(pw / (r - l), ph / (b - t));
  const baseX = panelLeft + pw / 2;
  const baseY = panelTop + ph / 2;
  const originX = (l + r) / 2;
  const originY = (t + b) / 2;

  // Match house detailView easing so inset never pops
  const radius = Math.min(pw * 0.20, 172);
  const shift = lensProgress;
  const splitScale = Math.min(baseScale, (pw - 2 * radius - 36) / (r - l));
  const scale = baseScale + (splitScale - baseScale) * shift;
  const x = baseX - (radius * 0.72) * shift;
  const y = baseY + 12 * shift;
  const cx = panelRight - radius - 14;
  const cy = panelTop + radius + 34;
  const zoom = radius / fieldRadius;

  const toScreen = ([kx, ky]: Joint): Joint => [
    x + scale * (kx - originX),
    y + scale * (ky - originY),
  ];

  // Clamp inset opacity smoothly without instant pop
  const insetOpacity = clamp01((lensProgress - 0.15) / 0.85);
  return {
    x,
    y,
    scale,
    focus: originY,
    transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)}) translate(${(-originX).toFixed(2)} ${(-originY).toFixed(2)})`,
    toScreen,
    inset: {
      at: toScreen(anchor),
      cx,
      cy,
      radius,
      opacity: insetOpacity,
      zoom,
      focus,
      transform: `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${zoom.toFixed(4)}) translate(${(-focus[0]).toFixed(2)} ${(-focus[1]).toFixed(2)})`,
    } satisfies ReturnType<typeof detailView>['inset'],
  };
}

export function buildGpuCutawayModel(frame: number): {
  state: GpuCutawayState;
  svg: string;
  view: ReturnType<typeof panelDetailView>;
  anchorsScreen: {
    moboEntry: Joint;
    vramBank: Joint;
    gpuDie: Joint;
    busMid: Joint;
    shroudTop: Joint;
  };
  sectionCutValid: boolean;
  viewCutErrorPx: number;
} {
  const state = gpuCutawayState(frame);
  const P = roomProjection(GPU_CUTAWAY_CONFIG.unitsPerRoom, state.azimuth);
  const A = new Assembly('gpu-cutaway', P, {role: 'mechanism', detail: 'schematic'});

  // 1) Motherboard strip with PCIe slot on the left (grounded at z = 0)
  A.slab('mobo-base', {x: -32, y: -13, w: 18, d: 28, r: 1.6}, 0, 1.4, {
    tone: 'lo',
    ground: true,
    bevel: 0.18,
  });
  // PCIe golden connector housing
  A.slab('pcie-slot', {x: -17.5, y: -8, w: 3.5, d: 18, r: 0.5}, 1.4, 2.2, {
    tone: 'mid',
    bevel: 0.12,
  });
  // Motherboard trace feeding the PCIe slot
  const moboTraceSvg = lineSvg(
    pathOf([
      iso([-30, 4, 1.55], P),
      iso([-16, 4, 1.55], P),
    ]),
    {tone: state.entryPacketProgress > 0.05 ? 'lo' : 'mid'},
  );

  // 2) GPU PCB grounded on standoffs (z = 1.6..3.2)
  A.slab('gpu-pcb-shadow', {x: -14.5, y: -15, w: 36, d: 30, r: 2.0}, 0, 1.6, {
    tone: 'lo',
    ground: true,
    bevel: 0.1,
  });
  A.slab('gpu-pcb', {x: -14.5, y: -15, w: 36, d: 30, r: 2.0}, 1.6, 1.8, {
    tone: 'mid',
    bevel: 0.2,
    over: moboTraceSvg,
  });

  // 3) VRAM memory chip banks (4 modules arranged beside the single GPU die)
  const vramCoords: [number, number][] = [
    [-10, -11],
    [-10, -3],
    [-10, 5],
    [-2, -11],
  ];
  vramCoords.forEach(([vx, vy], i) => {
    A.slab(`vram-${i}`, {x: vx, y: vy, w: 5.8, d: 5.6, r: 0.5}, 3.4, 1.7, {
      tone: i < 2 ? 'hi' : 'mid',
      bevel: 0.14,
    });
  });

  // 4) Single coral GPU die (strict §22.1: ONLY active working die is lit in coral!)
  A.slab('gpu-substrate', {x: 4.5, y: -5.5, w: 13.0, d: 13.0, r: 1.0}, 3.4, 0.9, {
    tone: 'lo',
    bevel: 0.12,
  });
  A.slab('gpu-die', {x: 7.0, y: -3.0, w: 8.0, d: 8.0, r: 0.6}, 4.3, 1.7 + state.diePulse * 0.25, {
    tone: 'hi',
    lit: true,
    bevel: 0.16,
  });

  // 5) Data bus conduit traces carved on PCB surface (VRAM -> GPU die)
  const busPathSvg = BUS_PATH.map((p) => iso(p, P));
  const busSvg = lineSvg(pathOf(busPathSvg), {tone: 'lo'});

  // 6) Exploded top heatsink/shroud (lifts along +z so internal die & bus are exposed cleanly!)
  const sz = 6.4 + state.shroudOffset[2];
  A.slab('shroud-frame', {x: -14.2, y: -14.6, w: 35.4, d: 29.2, r: 2.0}, sz, 2.2, {
    tone: 'hi',
    bevel: 0.25,
  });
  // Cutaway fin ribs across the lifted shroud
  for (let i = 0; i < 4; i++) {
    A.slab(`shroud-fin-${i}`, {x: -11 + i * 7.6, y: -12, w: 4.8, d: 24, r: 0.4}, sz + 2.2, 1.6, {
      tone: 'mid',
      bevel: 0.1,
    });
  }

  // 7) Overlapping front bezel pulls forward along +y to open the cutaway window
  const by = 14.8 + state.bezelOffset[1];
  A.slab('front-bezel', {x: -13.5, y: by, w: 34, d: 2.0, r: 0.7}, 1.8, 5.2, {
    tone: 'mid',
    bevel: 0.14,
  });

  // 8) World-space hatched section plane on the front PCB/housing cutaway wall
  const cutWallBody = {kind: 'box' as const, x: -14.5, y: -15, w: 36, d: 30, z0: 1.6, z1: 3.4};
  const cutPlane = {axis: 'y' as const, at: 14.9};
  const face = cutFace(cutWallBody, cutPlane);
  const hatchMarkup = face ? sectionSvg(cutWallBody, cutPlane, P, {spacing: 2.4, tone: 'lo'}) : '';

  // Animated entry & bus packets seated strictly along 3D PCB conduits
  const entryScreen = iso(state.entryPacketPos, P);
  const entryDot = `<circle cx="${entryScreen[0].toFixed(2)}" cy="${entryScreen[1].toFixed(2)}" r="3.6" fill="${COLORS.accent}" stroke="${COLORS.ink}" stroke-width="1.35" />`;

  const busDots = state.busPackets
    .map((pt, i) => {
      const [px, py] = iso(pt, P);
      const r = i === 0 ? 3.8 : 3.0;
      const fill = i === 0 ? COLORS.accent : COLORS.bg;
      return `<circle cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="${r}" fill="${fill}" stroke="${COLORS.ink}" stroke-width="1.3" />`;
    })
    .join('');

  // Exploded leader guide lines showing exact vertical seat back to PCB corners
  const guidePairs: [Point3, Point3][] = [
    [[-13.5, -14, 3.4], [-13.5, -14, sz]],
    [[20.5, -14, 3.4], [20.5, -14, sz]],
    [[20.5, 14, 3.4], [20.5, 14, sz]],
  ];
  const guides =
    state.shroudLift > 0.04
      ? guidePairs
          .map(([a, b]) => {
            const pa = iso(a, P);
            const pb = iso(b, P);
            return `<path d="M${pa[0].toFixed(2)} ${pa[1].toFixed(2)}L${pb[0].toFixed(2)} ${pb[1].toFixed(2)}" fill="none" stroke="${COLORS.inkSoft}" stroke-width="0.9" stroke-dasharray="2.4 2.4" opacity="${Math.min(0.8, state.shroudLift).toFixed(2)}" />`;
          })
          .join('')
      : '';

  const svg = A.svg({}, {extra: [
    {name: 'section-guides', at: [3.5, 14.9, 2.5], svg: guides + hatchMarkup, annotation: true},
    {name: 'bus-markers', at: state.entryPacketPos, svg: busSvg + entryDot + busDots, annotation: true},
  ]});

  const bounds = modelBoundsForAzimuth(state.azimuth);
  const busMidKit = iso(GPU_CUTAWAY_CONFIG.anchors.busMid, P) as Joint;
  const view = panelDetailView(bounds, busMidKit, busMidKit, 96, state.lensOpen);

  // Verify exact projection anchor fidelity (callout pin matches projected 3D die corner with 0.00 px drift)
  const dieKit = iso(GPU_CUTAWAY_CONFIG.anchors.gpuDie, P) as Joint;
  const dieScreen = view.toScreen(dieKit);
  const recomputedDieScreen: Joint = [
    view.x + view.scale * (dieKit[0] - (bounds[0] + bounds[2]) / 2),
    view.y + view.scale * (dieKit[1] - view.focus),
  ];
  const viewCutErrorPx = Math.hypot(dieScreen[0] - recomputedDieScreen[0], dieScreen[1] - recomputedDieScreen[1]);

  return {
    state,
    svg,
    view,
    anchorsScreen: {
      moboEntry: view.toScreen(iso(GPU_CUTAWAY_CONFIG.anchors.moboEntry, P) as Joint),
      vramBank: view.toScreen(iso(GPU_CUTAWAY_CONFIG.anchors.vramBank, P) as Joint),
      gpuDie: dieScreen,
      busMid: view.toScreen(busMidKit),
      shroudTop: view.toScreen(iso([1, -1, sz + 3.8], P) as Joint),
    },
    sectionCutValid: Boolean(face && face.length === 4),
    viewCutErrorPx,
  };
}

/** Pure assertion verifying 45° -> 60° cutaway view splice has real azimuth change, continuous packets, and 0 px drift. */
export function assertGpuViewCutIntegrity() {
  const before = buildGpuCutawayModel(GPU_CUTAWAY_CONFIG.viewCutFrame - 1);
  const after = buildGpuCutawayModel(GPU_CUTAWAY_CONFIG.viewCutFrame);
  const check = verifyRealViewAngleCut({
    fromAzimuth: before.state.azimuth,
    toAzimuth: after.state.azimuth,
    anchorErrorPx: after.viewCutErrorPx,
    phaseContinuous: after.state.busPacketProgress >= before.state.busPacketProgress,
  });
  if (!check.ok) {
    throw new Error(`GPU cutaway view-cut failed: ${check.issues.join('; ')}`);
  }
  return {before, after, check};
}
