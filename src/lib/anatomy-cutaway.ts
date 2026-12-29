import {Assembly, G, type Extra, type Point3} from './assembly';
import {detailView, type Bounds, type Joint} from './anatomy-art';
import {gearAngles, involuteSpur, type GearPoint, type Spur} from './anatomy-spur-gear';
import {boxCorners, camFit, safeRect, screenOf, type Cam} from './camera';
import type {P3} from './iso';
import {ANATOMY_AZIMUTH, roomProjection} from './room-projection';
import {cutFace, explodeOffset, sectionSvg, type Cut, type CutBody} from './techniques';
import {iso, type Plane, type Projection} from '../vendor/anatomy/iso-kit';

const DRIVE_GEAR: Spur = involuteSpur(18, 2 / 3, {thinning: 0.014});
const DRIVEN_GEAR: Spur = involuteSpur(24, 2 / 3, {thinning: 0.014});
const GEAR_CENTER_DISTANCE = DRIVE_GEAR.pitch + DRIVEN_GEAR.pitch; // 14 kit units

export const cutawayConfig = {
  unitsPerRoom: 10,
  seconds: 14,
  fps: 60,
  frames: 14 * 60,
  viewCutIn: 444, // 7.4 s: 45° -> 60°
  viewCutOut: 648, // 10.8 s: 60° -> 45°
  driveGear: DRIVE_GEAR,
  drivenGear: DRIVEN_GEAR,
  centerDistance: GEAR_CENTER_DISTANCE,
  dims: {
    baseW: 44,
    baseD: 28,
    baseH: 3.2,
    wallH: 14.8,
    wallT: 3.0,
    gearZ: 7.0,
    gearH: 4.2,
    driveCenter: [14, 14] as const,
    drivenCenter: [14 + GEAR_CENTER_DISTANCE, 14] as const,
    lidZ: 18.0,
    lidH: 3.0,
    lidLift: 10.5,
    shroudPull: 10.0,
    indexRadius: 5.2,
    indexPinR: 1.25,
    indexPinH: 4.4,
    indexCapR: 1.35,
  },
  anchors: {
    groundOrigin: [0, 0, 0] as Point3,
    driveAxis: [14, 14, 9.1] as Point3,
    drivenAxis: [14 + GEAR_CENTER_DISTANCE, 14, 9.1] as Point3,
    meshContact: [14 + DRIVE_GEAR.pitch, 14, 9.1] as Point3,
    cutWallFront: [4.5, 24.4, 10.6] as Point3,
  },
} as const;

const WORLD_MIN: P3 = [-0.4, -0.4, 0];
const WORLD_SIZE: P3 = [4.8, 4.1, 3.35];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (t: number, a: number, b: number) => {
  const f = clamp01((t - a) / (b - a));
  return f * f * f * (10 + f * (-15 + 6 * f));
};

function reducerAngles(turns: number, phase = 7.45) {
  const ratio = DRIVE_GEAR.teeth / DRIVEN_GEAR.teeth;
  const base = gearAngles(0, phase);
  return {
    input: 360 * turns,
    output: base.output - 360 * turns * ratio,
  };
}

export type CutawayState = {
  frame: number;
  seconds: number;
  chapter: 0 | 1 | 2 | 3 | 4;
  azimuth: number;
  turns: number;
  angles: {input: number; output: number};
  lidOpen: number;
  cutOpen: number;
  lensOpen: number;
  lidOffset: Point3;
  shroudOffset: Point3;
  indexPinTip: Point3;
  groundZ: number;
  seated: boolean;
};

/** Deterministic 5-phase choreography: overview -> cutaway/explode -> DetailLens -> 60 deg cut -> reassembly. */
export function cutawayState(frame: number): CutawayState {
  if (!Number.isInteger(frame) || frame < 0 || frame >= cutawayConfig.frames) {
    throw Error('Frame outside cutaway study: ' + frame);
  }
  const {fps, viewCutIn, viewCutOut, dims} = cutawayConfig;
  const seconds = frame / fps;
  const turns = frame / (fps * 3);
  const angles = reducerAngles(turns);
  const lidOpen = clamp01(smooth(seconds, 2.2, 3.6) - smooth(seconds, 12.1, 13.5));
  const cutOpen = clamp01(smooth(seconds, 2.9, 4.4) - smooth(seconds, 11.2, 12.6));
  const lensOpen = clamp01(smooth(seconds, 4.8, 5.45) - smooth(seconds, 6.7, 7.3));
  const azimuth = frame >= viewCutIn && frame < viewCutOut ? 60 : ANATOMY_AZIMUTH.default;
  const chapter: 0 | 1 | 2 | 3 | 4 =
    frame < 132 ? 0 : frame < 288 ? 1 : frame < viewCutIn ? 2 : frame < viewCutOut ? 3 : 4;

  const lidOffset = explodeOffset(1, 2, lidOpen, dims.lidLift, [0, 0, 1]);
  const shroudOffset = explodeOffset(1, 2, cutOpen, dims.shroudPull, [0, 1, 0]);
  const outRad = (angles.output * Math.PI) / 180;
  const indexPinTip: Point3 = [
    dims.drivenCenter[0] + dims.indexRadius * Math.cos(outRad),
    dims.drivenCenter[1] + dims.indexRadius * Math.sin(outRad),
    dims.gearZ + dims.gearH + 5.0,
  ];
  return {
    frame,
    seconds,
    chapter,
    azimuth,
    turns,
    angles,
    lidOpen,
    cutOpen,
    lensOpen,
    lidOffset,
    shroudOffset,
    indexPinTip,
    groundZ: 0,
    seated: lidOpen === 0 && cutOpen === 0,
  };
}

function gearRingAt(spur: Spur, cx: number, cy: number, degrees: number): Plane[] {
  const rad = (degrees * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return spur.points.map(([px, py]: GearPoint): Plane => [cx + c * px - s * py, cy + s * px + c * py]);
}

function sectionExtras(P: Projection, cutOpen: number, lidOpen: number): Extra[] {
  const extras: Extra[] = [];
  if (cutOpen > 0.05) {
    const leftCutWall: CutBody = {kind: 'box', x: 3.0, y: 3.0, w: 3.0, d: 21.8, z0: 3.2, z1: 18.0};
    const rightCutWall: CutBody = {kind: 'box', x: 38.0, y: 3.0, w: 3.0, d: 21.8, z0: 3.2, z1: 18.0};
    const yCut: Cut = {axis: 'y', at: 24.4};
    for (const [id, body, at] of [
      ['section.wall.left', leftCutWall, [4.5, 24.4, 10.6] as Point3],
      ['section.wall.right', rightCutWall, [39.5, 24.4, 10.6] as Point3],
    ] as const) {
      if (cutFace(body, yCut)) {
        extras.push({
          name: id,
          at,
          svg: sectionSvg(body, yCut, P, {spacing: 2.1, tone: 'mid'}),
          opacity: clamp01(cutOpen),
          annotation: true,
          bias: 0.4,
        });
      }
    }
  }
  if (lidOpen > 0.05) {
    const rimBack: CutBody = {kind: 'box', x: 3.0, y: 3.0, w: 38.0, d: 3.0, z0: 3.2, z1: 18.4};
    const zCut: Cut = {axis: 'z', at: 18.0};
    if (cutFace(rimBack, zCut)) {
      extras.push({
        name: 'section.rim.back',
        at: [22, 4.5, 18.05],
        svg: sectionSvg(rimBack, zCut, P, {spacing: 2.2, tone: 'mid'}),
        opacity: clamp01(lidOpen),
        annotation: true,
        bias: 0.2,
      });
    }
  }
  return extras;
}

/** Builds the complete 3D reducer assembly at the given fixed azimuth and mechanical phase. */
export function buildCutawayAssembly(state: CutawayState) {
  const P = roomProjection(cutawayConfig.unitsPerRoom, state.azimuth);
  const A = new Assembly('cutaway', P, {role: 'mechanism'});
  const {baseW, baseD, baseH, wallH, wallT, gearZ, gearH, driveCenter, drivenCenter, lidZ, lidH} = cutawayConfig.dims;

  A.slab('base', {x: 0, y: 0, w: baseW, d: baseD, r: 2.4}, 0, baseH, {
    ground: true,
    shadow: 'hero',
    className: 'cl-dark',
    steps: 4,
    bevel: 0.5,
  });

  for (const [idx, [bx, by]] of [
    [2.6, 2.6],
    [baseW - 2.6, 2.6],
    [2.6, baseD - 2.6],
    [baseW - 2.6, baseD - 2.6],
  ].entries()) {
    A.turned(
      `bolt${idx}`,
      [
        [0, 1.3],
        [0.65, 1.3],
        [0.95, 0.95],
        [0.95, 0],
      ],
      G.frameAlong([bx, by, baseH], [0, 0, 1]),
      {tone: 'mid', className: 'cl-dark'},
    );
  }

  A.slab('wall.back', {x: 3.0, y: 3.0, w: 38.0, d: wallT, r: 0.9}, baseH, wallH, {className: 'cl-mid', steps: 4});
  A.slab('wall.left', {x: 3.0, y: 6.0, w: wallT, d: 18.4, r: 0.8}, baseH, wallH, {className: 'cl-mid', steps: 4});
  A.slab('wall.right', {x: 38.0, y: 6.0, w: wallT, d: 18.4, r: 0.8}, baseH, wallH, {className: 'cl-mid', steps: 4});

  A.slab('bed', {x: 6.4, y: 6.4, w: 31.2, d: 16.0, r: 1.2}, baseH, 1.4, {tone: 'lo', steps: 4});
  A.cyl('bearing.in', driveCenter[0], driveCenter[1], 3.1, baseH + 1.4, gearZ - (baseH + 1.4), {className: 'cl-dark'});
  A.cyl('bearing.out', drivenCenter[0], drivenCenter[1], 3.5, baseH + 1.4, gearZ - (baseH + 1.4), {className: 'cl-dark'});

  A.extruded('gear.in', gearRingAt(DRIVE_GEAR, driveCenter[0], driveCenter[1], state.angles.input), gearZ, gearH, {
    concave: true,
    tone: 'hi',
  });
  A.extruded('gear.out', gearRingAt(DRIVEN_GEAR, drivenCenter[0], drivenCenter[1], state.angles.output), gearZ, gearH, {
    concave: true,
    tone: 'mid',
    // The driven gear is the working accent in both overview and contact lens.
    // Its teeth remain visible at phone size; the small index pin may be occluded.
    lit: true,
  });

  A.cyl('hub.in', driveCenter[0], driveCenter[1], 2.2, gearZ + gearH, 4.0, {className: 'cl-dark'});
  A.cyl('hub.out', drivenCenter[0], drivenCenter[1], 2.5, gearZ + gearH, 4.0, {className: 'cl-dark'});

  // Neutral, physical index pin retains a distinct silhouette and the same rotation.
  const [ix, iy] = state.indexPinTip;
  const {indexPinR,indexPinH,indexCapR}=cutawayConfig.dims;
  A.cyl('index.pin', ix, iy, indexPinR, gearZ + gearH, indexPinH, {className: 'cl-dark', bevel: 0.25});
  A.ball('index.cap', [ix, iy, gearZ + gearH + indexPinH], indexCapR, {className: 'cl-dark'});

  const inRad = (state.angles.input * Math.PI) / 180;
  A.cyl(
    'input.key',
    driveCenter[0] + 1.55 * Math.cos(inRad),
    driveCenter[1] + 1.55 * Math.sin(inRad),
    0.75,
    gearZ + gearH + 4.0,
    1.6,
    {className: 'cl-dark', bevel: 0.15},
  );

  const [, sy] = state.shroudOffset;
  A.slab('shroud.front', {x: 3.0, y: 24.4 + sy, w: 38.0, d: 2.8, r: 0.9}, baseH, wallH, {
    tone: 'hi',
    steps: 4,
    bevel: 0.45,
    bias: 8,
  });
  A.slab('shroud.window', {x: 10.5, y: 27.2 + sy, w: 23.0, d: 0.7, r: 0.4}, baseH + 4.2, 6.4, {
    className: 'cl-dark',
    steps: 4,
    bevel: 0.15,
    bias: 9,
  });
  for (const [idx, sx] of [6.0, 38.0].entries()) {
    A.cyl(`shroud.knob${idx}`, sx, 27.6 + sy, 0.9, baseH + 7.4, 1.0, {className: 'cl-dark', bias: 9});
  }

  const [, , lz] = state.lidOffset;
  A.slab('lid.plate', {x: 2.2, y: 2.2, w: 39.6, d: 23.6, r: 2.0}, lidZ + lz, lidH, {
    tone: 'hi',
    steps: 4,
    bevel: 0.5,
    bias: 16,
  });
  A.cyl('lid.collar.in', driveCenter[0], driveCenter[1], 3.0, lidZ + lidH + lz, 1.8, {className: 'cl-mid', bias: 17});
  A.cyl('lid.collar.out', drivenCenter[0], drivenCenter[1], 3.8, lidZ + lidH + lz, 2.2, {className: 'cl-mid', bias: 17});
  for (const [idx, [lx, ly]] of [
    [5.0, 5.0],
    [39.0, 5.0],
    [5.0, 23.0],
    [39.0, 23.0],
  ].entries()) {
    A.turned(
      `lid.bolt${idx}`,
      [
        [0, 1.1],
        [0.55, 1.1],
        [0.8, 0.8],
        [0.8, 0],
      ],
      G.frameAlong([lx, ly, lidZ + lidH + lz], [0, 0, 1]),
      {tone: 'mid', className: 'cl-dark', bias: 17},
    );
  }

  const extras = sectionExtras(P, state.cutOpen, state.lidOpen);
  return {
    assembly: A,
    projection: P,
    svg: A.svg({}, {extra: extras}),
    extras,
  };
}

function kitBounds(azimuth: number): Bounds {
  const k = cutawayConfig.unitsPerRoom;
  const P = roomProjection(k, azimuth);
  const corners = boxCorners(
    [WORLD_MIN[0] * k, WORLD_MIN[1] * k, 0],
    [WORLD_SIZE[0] * k, WORLD_SIZE[1] * k, WORLD_SIZE[2] * k],
  );
  const pts = corners.map((p) => iso(p, P));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs) - 18, Math.min(...ys) - 18, Math.max(...xs) + 18, Math.max(...ys) + 18];
}

function fixedCam(azimuth: number): Cam {
  return camFit(boxCorners(WORLD_MIN, WORLD_SIZE), {rect: safeRect(), fill: 0.9, azimuth});
}

/** Full frame layout: overview transform + DetailLens inset + screen-space anchor coordinates. */
export function cutawayFrameLayout(frame: number) {
  const state = cutawayState(frame);
  const k = cutawayConfig.unitsPerRoom;
  const P = roomProjection(k, state.azimuth);
  const bounds = kitBounds(state.azimuth);
  const meshPt = iso(cutawayConfig.anchors.meshContact, P) as Joint;
  const indexPt = iso(state.indexPinTip, P) as Joint;
  const groundPt = iso(cutawayConfig.anchors.groundOrigin, P) as Joint;
  const view = detailView(bounds, meshPt, meshPt, 52, state.lensOpen);
  const originX = (bounds[0] + bounds[2]) / 2;
  const originY = view.focus;
  const toScreen = ([kx, ky]: Joint): Joint => [
    view.x + view.scale * (kx - originX),
    view.y + view.scale * (ky - originY),
  ];
  const cam = fixedCam(state.azimuth);
  const m = cutawayConfig.anchors.meshContact;
  return {
    state,
    bounds,
    view,
    cam,
    meshScreen: toScreen(meshPt),
    indexScreen: toScreen(indexPt),
    groundScreen: toScreen(groundPt),
    camMeshScreen: screenOf(cam, [m[0] / k, m[1] / k, m[2] / k]),
  };
}

/** Verifies view-cut continuity across a discrete azimuth cut without losing mechanical phase or ground contact. */
export function assertViewCutContinuity(
  before: ReturnType<typeof cutawayFrameLayout>,
  after: ReturnType<typeof cutawayFrameLayout>,
) {
  if (before.state.azimuth === after.state.azimuth) {
    throw Error('View cut did not change azimuth');
  }
  const expectedDeltaTurns = 1 / (cutawayConfig.fps * 3);
  if (Math.abs(after.state.turns - before.state.turns - expectedDeltaTurns) > 1e-7) {
    throw Error('Mechanical phase jumped across view cut');
  }
  if (before.state.groundZ !== 0 || after.state.groundZ !== 0) {
    throw Error('Ground contact lost across view cut');
  }
  const rect = safeRect();
  for (const [label, pt] of [
    ['before.mesh', before.meshScreen],
    ['after.mesh', after.meshScreen],
    ['before.index', before.indexScreen],
    ['after.index', after.indexScreen],
  ] as const) {
    if (pt[0] < rect.x0 || pt[0] > rect.x1 || pt[1] < rect.y0 || pt[1] > rect.y1) {
      throw Error(`Anchor ${label} left safe rect across view cut`);
    }
  }
}

/** Verifies exact geometric reassembly: final seats and clearances match initial home seats. */
export function assertReassemblyMatch(start: CutawayState, end: CutawayState) {
  if (!start.seated || !end.seated) {
    throw Error('Cutaway study must begin and end fully assembled');
  }
  for (let i = 0; i < 3; i++) {
    if (Math.abs(start.lidOffset[i] - end.lidOffset[i]) > 1e-7) {
      throw Error('Lid did not return to home seat');
    }
    if (Math.abs(start.shroudOffset[i] - end.shroudOffset[i]) > 1e-7) {
      throw Error('Front shroud did not return to home seat');
    }
  }
}
