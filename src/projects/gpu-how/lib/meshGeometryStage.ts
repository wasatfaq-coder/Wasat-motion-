import {COLORS} from '../../../theme/tokens';
import {morphContour, type Point2} from '../../../lib/anatomy-switch';
import {evaluateChoreography} from '../../../lib/anatomy-choreography';
import {roomProjection} from '../../../lib/room-projection';
import {iso} from '../../../vendor/anatomy/iso-kit';

/**
 * Pure isometric 3D mesh assembly stage for gpu-how Scene 03 (540 frames @ 60 FPS):
 * Vertices (points) -> Wireframe Edges -> Shaded Triangular Faces via morphContour.
 * Zero React/DOM dependencies; deterministic per frame and unit-testable.
 */

export const MESH_STAGE_CONFIG = {
  frames: 540,
  fps: 60,
  unitsPerRoom: 4.0,
  azimuth: 45,
  origin: [562, 1060] as const,
} as const;

export interface MeshVertex {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export const MESH_VERTICES: readonly MeshVertex[] = [
  {id: 'v0', label: 'V0', x: -17, y: 10, z: 2.0},
  {id: 'v1', label: 'V1', x: -5, y: 13, z: 1.8},
  {id: 'v2', label: 'V2', x: 14, y: 9, z: 2.5},
  {id: 'v3', label: 'V3', x: -14, y: -8, z: 3.2},
  {id: 'v4', label: 'V4', x: 0, y: 0, z: 21.5},
  {id: 'v5', label: 'V5', x: 14, y: -9, z: 6.0},
];

export const MESH_EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [0, 3],
  [1, 4],
  [2, 5],
  [3, 4],
  [4, 5],
  [0, 4],
  [2, 4],
];

export interface MeshFace {
  id: string;
  indices: readonly [number, number, number];
  fill: string;
  hero?: boolean;
}

export const MESH_FACES: readonly MeshFace[] = [
  {id: 'f0', indices: [0, 3, 4], fill: COLORS.fillDark},
  {id: 'f1', indices: [0, 4, 1], fill: COLORS.fillMid, hero: true},
  {id: 'f2', indices: [1, 4, 2], fill: COLORS.bg},
  {id: 'f3', indices: [2, 4, 5], fill: COLORS.inkSoft},
];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export interface ProjectedFace {
  id: string;
  points: Point2[];
  d: string;
  fill: string;
  hero: boolean;
  areaPx: number;
  centroid: Point2;
}

export interface MeshStageState {
  frame: number;
  vertexLift: number[];
  edgeProgress: number;
  faceMorph: number;
  heroHighlight: number;
  normalSweep: number;
  vertexCount: number;
  edgeCount: number;
  faceCount: number;
  projectedVertices: Point2[];
  projectedBaseVertices: Point2[];
  projectedEdges: Array<{from: Point2; to: Point2; drawn: number}>;
  projectedFaces: ProjectedFace[];
  normalBase: Point2;
  normalTip: Point2;
  plinthPoly: Point2[];
}

function toScreen(pt3: [number, number, number]): Point2 {
  const P = roomProjection(MESH_STAGE_CONFIG.unitsPerRoom, MESH_STAGE_CONFIG.azimuth);
  const [kx, ky] = iso(pt3, P);
  return [MESH_STAGE_CONFIG.origin[0] + kx, MESH_STAGE_CONFIG.origin[1] + ky];
}

function polyPath(pts: readonly Point2[]): string {
  return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z';
}

function triangleArea(pts: readonly Point2[]): number {
  const [a, b, c] = pts;
  return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
}

export function meshStageState(frameInput: number): MeshStageState {
  const frame = Math.max(0, Math.min(MESH_STAGE_CONFIG.frames - 1, frameInput));

  const vertexLift = MESH_VERTICES.map((_, i) => {
    const ch = evaluateChoreography(frame, 12 + i * 10, 72, {
      fps: MESH_STAGE_CONFIG.fps,
      anticipationFrames: 8,
      anticipationShare: 0.04,
      mainFrames: 52,
    });
    return clamp01(ch.main);
  });

  const edgeCh = evaluateChoreography(frame, 96, 128, {
    fps: MESH_STAGE_CONFIG.fps,
    anticipationFrames: 6,
    anticipationShare: 0.02,
    mainFrames: 110,
  });
  const edgeProgress = clamp01(edgeCh.main);

  const faceCh = evaluateChoreography(frame, 200, 145, {
    fps: MESH_STAGE_CONFIG.fps,
    anticipationFrames: 8,
    anticipationShare: 0.03,
    mainFrames: 120,
  });
  const faceMorph = clamp01(faceCh.main);

  const heroCh = evaluateChoreography(frame, 325, 110, {
    fps: MESH_STAGE_CONFIG.fps,
    anticipationFrames: 6,
    anticipationShare: 0.02,
    mainFrames: 80,
  });
  const heroHighlight = clamp01(heroCh.main);

  const normalSweep = clamp01((frame - 280) / 230);

  const projectedBaseVertices = MESH_VERTICES.map((v) => toScreen([v.x, v.y, 0.2]));
  const projectedVertices = MESH_VERTICES.map((v, i) => toScreen([v.x, v.y, 0.2 + v.z * vertexLift[i]]));

  const projectedEdges = MESH_EDGES.map(([a, b], i) => {
    const segStart = i / MESH_EDGES.length;
    const segSpan = 1 / MESH_EDGES.length;
    const drawn = clamp01((edgeProgress - segStart * 0.72) / (segSpan * 1.9));
    return {from: projectedVertices[a], to: projectedVertices[b], drawn};
  });

  const projectedFaces: ProjectedFace[] = MESH_FACES.map((f) => {
    const baseTri: Point2[] = f.indices.map((idx) => projectedBaseVertices[idx]);
    const liftedTri: Point2[] = f.indices.map((idx) => {
      const v = MESH_VERTICES[idx];
      return toScreen([v.x, v.y, 0.2 + v.z]);
    });
    const morphed = morphContour(baseTri, liftedTri, faceMorph);
    const centroid: Point2 = [
      (morphed[0][0] + morphed[1][0] + morphed[2][0]) / 3,
      (morphed[0][1] + morphed[1][1] + morphed[2][1]) / 3,
    ];
    return {
      id: f.id,
      points: morphed,
      d: polyPath(morphed),
      fill: f.fill,
      hero: Boolean(f.hero),
      areaPx: triangleArea(morphed),
      centroid,
    };
  });

  const heroFace = projectedFaces.find((f) => f.hero) ?? projectedFaces[0];
  const sweepAngle = -0.35 + normalSweep * 0.75;
  const normalBase = heroFace.centroid;
  const normalTip: Point2 = [
    normalBase[0] + Math.sin(sweepAngle) * 76,
    normalBase[1] - 118 - Math.cos(sweepAngle) * 20,
  ];

  const plinthPoly: Point2[] = [
    toScreen([-20, -13, 0]),
    toScreen([18, -13, 0]),
    toScreen([18, 15, 0]),
    toScreen([-20, 15, 0]),
  ];

  const vertexCount = vertexLift.filter((l) => l > 0.2).length;
  const edgeCount = projectedEdges.filter((e) => e.drawn > 0.5).length;
  const faceCount = faceMorph > 0.15 ? Math.min(4, Math.ceil(faceMorph * 4)) : 0;

  return {
    frame,
    vertexLift,
    edgeProgress,
    faceMorph,
    heroHighlight,
    normalSweep,
    vertexCount,
    edgeCount,
    faceCount,
    projectedVertices,
    projectedBaseVertices,
    projectedEdges,
    projectedFaces,
    normalBase,
    normalTip,
    plinthPoly,
  };
}

export function assertMeshGeometryStage() {
  const start = meshStageState(0);
  const mid = meshStageState(240);
  const end = meshStageState(450);

  if (start.faceMorph !== 0) throw new Error('Expected flat base before face morph begins');
  if (mid.edgeProgress <= 0.5) throw new Error('Expected wireframe edges mostly built by frame 240');
  if (end.faceMorph < 0.99 || end.faceCount !== 4 || end.vertexCount !== 6 || end.edgeCount !== 9) {
    throw new Error(
      `Mesh assembly incomplete at frame 450: v=${end.vertexCount}, e=${end.edgeCount}, f=${end.faceCount}`,
    );
  }
  for (const f of end.projectedFaces) {
    if (!Number.isFinite(f.areaPx) || f.areaPx < 400) {
      throw new Error(`Degenerate projected triangle face ${f.id}: area=${f.areaPx}`);
    }
  }
  return {start, mid, end};
}
