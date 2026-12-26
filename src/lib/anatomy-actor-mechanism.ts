import {Assembly, G, type Point3} from './assembly';
import {boxCorners, camFit, safeRect, type Cam} from './camera';
import {crowd, type Figure} from './crowd';
import {strideLength} from './crowd-stride';
import type {P3} from './iso';
import {capsule} from './organic';
import {spring, SPRING_MECHANICAL} from './physics';
import {roomProjection} from './room-projection';
import {signalNetwork} from './anatomy-signal';

const TRUNK: readonly P3[] = [
  [20, -4, 0.8],
  [14, -4, 0.8],
];
const GATE_BRANCH: readonly P3[] = [
  [14, -4, 0.8],
  [14, 4, 0.8],
];
const LEVER_REACH_FRAME = 115;
const LEVER_COMMIT_FRAME = 195;
const SIGNAL = signalNetwork(TRUNK, [{id: 'gate', path: GATE_BRANCH, delay: 0}], LEVER_COMMIT_FRAME, 0.4);

export const actorMechanismConfig = {
  fps: 60,
  seconds: 10,
  frames: 600,
  unitsPerRoom: 10,
  gateBarrierY: 4,
  gateClearanceThreshold: 0.85,
  consolePos: [20, -4, 0] as Point3,
  leverPivot: [20, -4, 8.2] as Point3,
  leverReachFrame: LEVER_REACH_FRAME,
  leverCommitFrame: LEVER_COMMIT_FRAME,
  signal: SIGNAL,
} as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const stepAt = (progress: number, distance: number) =>
  progress > 0 && progress < 1 ? ((progress * distance) / strideLength) % 1 : undefined;

export type ActorMechanismState = {
  frame: number;
  seconds: number;
  chapter: 0 | 1 | 2 | 3;
  hero: Figure;
  peers: Figure[];
  leverProgress: number;
  leverKnob: Point3;
  heroHand: Point3 | null;
  handContactDistance: number;
  signal: ReturnType<typeof SIGNAL.at>;
  gateSignalArrival: number;
  gateOpen: number;
  gateBarZ: number;
  peersAllowedToCross: boolean;
};

/** Deterministic hero -> lever -> signal -> barrier gate -> crowd passage choreography. */
export function actorMechanismState(frame: number): ActorMechanismState {
  if (!Number.isInteger(frame) || frame < 0 || frame >= actorMechanismConfig.frames) {
    throw Error('Frame outside actor-mechanism study: ' + frame);
  }
  const {fps, leverReachFrame, leverCommitFrame, leverPivot, gateClearanceThreshold} = actorMechanismConfig;
  const seconds = frame / fps;
  const gateSignalArrival = SIGNAL.links[0].arrival;

  const approach = ease(frame / leverReachFrame);
  const heroY = -18 + 9.5 * approach;
  const heroStep = stepAt(approach, 9.5);

  const leverProgress =
    frame < leverReachFrame ? 0 : ease((frame - leverReachFrame) / (leverCommitFrame - leverReachFrame));

  const leverAngle = -0.35 + 1.05 * leverProgress;
  const leverLen = 3.2;
  const leverKnob: Point3 = [
    leverPivot[0],
    leverPivot[1] - Math.sin(leverAngle) * leverLen,
    leverPivot[2] + Math.cos(leverAngle) * leverLen,
  ];

  const touching = frame >= leverReachFrame && frame <= leverCommitFrame + 25;
  const heroHand: Point3 | null = touching ? [...leverKnob] : null;
  const handContactDistance = heroHand
    ? Math.hypot(heroHand[0] - leverKnob[0], heroHand[1] - leverKnob[1], heroHand[2] - leverKnob[2])
    : Infinity;

  const signal = SIGNAL.at(frame);
  const gateOpen =
    frame < gateSignalArrival ? 0 : clamp01(spring((frame - gateSignalArrival) / fps, SPRING_MECHANICAL));
  const gateBarZ = 7.6 + 13.4 * gateOpen;
  const peersAllowedToCross = gateOpen >= gateClearanceThreshold;

  let crossStart = gateSignalArrival;
  while (
    crossStart < actorMechanismConfig.frames &&
    clamp01(spring((crossStart - gateSignalArrival) / fps, SPRING_MECHANICAL)) < gateClearanceThreshold
  ) {
    crossStart++;
  }

  const peerXs = [-9, -1, 7];
  const peers: Figure[] = peerXs.map((px, i) => {
    const startF = crossStart + i * 24;
    const walk = frame < startF ? 0 : ease((frame - startF) / 165);
    const py = -12 + 34 * walk;
    const lookConsole = ease((frame - leverReachFrame) / 35) * (1 - ease((frame - gateSignalArrival) / 35));
    const yaw = Math.PI / 2 - 0.52 * lookConsole;
    return {
      at: [px, py, 0] as Point3,
      yaw,
      step: stepAt(walk, 34),
      dark: i === 1,
      floor: 0,
    };
  });

  const watchPeers = ease((frame - crossStart) / 45);
  const hero: Figure = {
    at: [20, heroY, 0],
    yaw: Math.PI / 2 + 0.85 * watchPeers,
    step: heroStep,
    lit: true,
    floor: 0,
  };

  const chapter: 0 | 1 | 2 | 3 =
    frame < leverReachFrame ? 0 : frame < gateSignalArrival ? 1 : !peersAllowedToCross ? 2 : 3;

  return {
    frame,
    seconds,
    chapter,
    hero,
    peers,
    leverProgress,
    leverKnob,
    heroHand,
    handContactDistance,
    signal,
    gateSignalArrival,
    gateOpen,
    gateBarZ,
    peersAllowedToCross,
  };
}

export function actorMechanismCamera(azimuth = 45): Cam {
  const bounds = boxCorners([-1.8, -2.2, 0], [4.4, 4.8, 2.5]);
  return camFit(bounds, {rect: safeRect(), fill: 0.92, azimuth});
}

/** Builds the complete 3D isometric scene (console, lever, conduit, gate, hero, and waiting/crossing peers). */
export function buildActorMechanismAssembly(state: ActorMechanismState, azimuth = 45) {
  const {unitsPerRoom, gateBarrierY, leverPivot} = actorMechanismConfig;
  const P = roomProjection(unitsPerRoom, azimuth);
  const A = new Assembly('actor_mech', P, {role: 'mechanism'});

  A.slab('curb.left', {x: -16.5, y: -18, w: 2.5, d: 40, r: 0.6}, 0, 1.4, {ground: true, className: 'cl-mid', steps: 4});
  A.slab('curb.right', {x: 14.0, y: -18, w: 2.5, d: 40, r: 0.6}, 0, 1.4, {ground: true, className: 'cl-mid', steps: 4});

  A.slab('conduit.x', {x: 14.0, y: -4.8, w: 6.5, d: 1.6, r: 0.3}, 0, 0.8, {ground: true, className: 'cl-dark', steps: 4});
  A.slab('conduit.y', {x: 13.2, y: -4.8, w: 1.6, d: 9.2, r: 0.3}, 0, 0.8, {ground: true, className: 'cl-dark', steps: 4});

  A.slab('console.base', {x: 17.4, y: -6.4, w: 5.2, d: 4.8, r: 0.9}, 0, 1.8, {
    ground: true,
    shadow: 'part',
    className: 'cl-dark',
    steps: 4,
  });
  A.slab('console.body', {x: 18.0, y: -5.8, w: 4.0, d: 3.6, r: 0.7}, 1.8, 6.4, {className: 'cl-mid', steps: 4});
  A.cyl('lever.pivot', leverPivot[0], leverPivot[1], 1.0, leverPivot[2] - 0.6, 1.0, {className: 'cl-dark'});
  capsule(A, 'lever.shaft', leverPivot, state.leverKnob, 0.42, {className: 'cl-dark'});
  A.ball('lever.knob', state.leverKnob, 0.92, {
    tone: state.leverProgress >= 0.99 ? 'hi' : 'mid',
    className: 'cl-dark',
  });

  A.slab('gate.post.l', {x: -15.6, y: gateBarrierY - 1.6, w: 3.2, d: 3.2, r: 0.6}, 0, 22.0, {
    ground: true,
    shadow: 'part',
    className: 'cl-dark',
    steps: 4,
  });
  A.slab('gate.post.r', {x: 12.4, y: gateBarrierY - 1.6, w: 3.2, d: 3.2, r: 0.6}, 0, 22.0, {
    ground: true,
    shadow: 'part',
    className: 'cl-dark',
    steps: 4,
  });
  A.slab('gate.bar', {x: -12.4, y: gateBarrierY - 0.8, w: 24.8, d: 1.6, r: 0.4}, state.gateBarZ, 2.0, {
    tone: state.peersAllowedToCross ? 'hi' : 'mid',
    steps: 4,
  });
  A.cyl('gate.beacon', 14.0, gateBarrierY, 1.4, 22.0, 2.0, {
    tone: state.peersAllowedToCross ? 'hi' : 'lo',
    className: state.peersAllowedToCross ? undefined : 'cl-dark',
  });

  const pulse = state.signal.trunk ?? state.signal.branches[0].point;
  if (pulse) {
    A.ball('signal.pulse', [pulse[0], pulse[1], 1.5], 1.05, {tone: 'hi', className: 'cl-dark'});
  }

  if (state.heroHand) {
    const shoulder: Point3 = [state.hero.at[0] + 1.8, state.hero.at[1] + 0.6, 12.4];
    capsule(A, 'hero.reach', shoulder, state.heroHand, 0.55, {tone: 'hi', lit: true});
  }

  crowd(A, [...state.peers, state.hero], {lit: 3});

  A.turned(
    'gate.motor',
    [
      [0, 1.8],
      [2.2, 1.8],
      [2.6, 1.2],
      [2.6, 0],
    ],
    G.frameAlong([14.0, gateBarrierY - 1.6, 10.0], [0, -1, 0]),
    {className: 'cl-mid'},
  );

  return {assembly: A, projection: P, svg: A.svg()};
}

/** Verifies physical contact, causal gate opening, ground plane contact, and zero barrier clipping. */
export function assertActorMechanismContract(states: readonly ActorMechanismState[]) {
  if (!states.length) throw Error('Empty actor-mechanism trace');
  let sawContact = false;
  let sawGateOpen = false;
  let sawPeerCrossed = false;
  for (const s of states) {
    if (s.hero.at[2] !== 0 || s.peers.some((p) => p.at[2] !== 0)) {
      throw Error(`Figure left ground plane at frame ${s.frame}`);
    }
    if (s.frame < actorMechanismConfig.leverReachFrame && s.leverProgress > 0) {
      throw Error(`Lever moved before hero reached console at frame ${s.frame}`);
    }
    if (s.leverProgress > 0 && s.leverProgress < 1) {
      if (s.handContactDistance > 0.1) {
        throw Error(`Hand lost contact with lever knob at frame ${s.frame}: dist=${s.handContactDistance}`);
      }
      sawContact = true;
    }
    if (s.frame < s.gateSignalArrival && s.gateOpen > 0) {
      throw Error(`Gate opened before signal arrived at frame ${s.frame}`);
    }
    if (!s.peersAllowedToCross) {
      for (const peer of s.peers) {
        if (peer.at[1] > 0) {
          throw Error(`Peer clipped toward closed barrier at frame ${s.frame}: y=${peer.at[1]}`);
        }
      }
    } else {
      sawGateOpen = true;
      if (s.peers.some((p) => p.at[1] > actorMechanismConfig.gateBarrierY + 4)) sawPeerCrossed = true;
    }
  }
  if (!sawContact) throw Error('Hero never made verified contact with lever');
  if (!sawGateOpen) throw Error('Gate never reached clearance threshold');
  if (!sawPeerCrossed) throw Error('Peers never crossed after gate opened');
}
