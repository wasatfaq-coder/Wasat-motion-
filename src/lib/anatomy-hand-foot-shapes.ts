import {add, DIM, dot, FOOT, lerp3, mul, sub, type HandSkel, type V3} from './rig';

/** The skinned outline follows the solved hand, not an independent animation of the contact points. */
export function palmSurface(h: HandSkel) {
  const thumbSign = Math.sign(dot(sub(h.knuckle[0], h.wrist), h.side)) || 1;
  const [base, joint] = h.chain[0];
  const flex = Math.min(1, Math.max(0, dot(sub(joint, base), h.n) / 2.4));
  const padStart = add(add(h.wrist, mul(h.fwd, .38)), mul(h.side, thumbSign * 1.16));
  const padEnd = lerp3(base, joint, .24);
  const a = thumbSign, f = flex;
  const contour = [[-.12, -a*1.15], [-.12,a*1.16], [.28,a*1.75],
    [1.73,a*(2.98-.26*f)], [3.15,a*(3.25-.18*f)], [4.9,a*3.13], [6.50,a*2.85],
    [6.78,a*1.44], [6.78,-a*1.52], [6.16,-a*2.85], [4.17,-a*3.08], [1.54,-a*2.44], [.40,-a*1.76]];
  return {contour, flex, thumbSign, padStart, padEnd};
}

/** Sculpt the shoe in two local planes sharing the ball joint. No visible toe extends past the rig tip. */
export function shoeSurface() {
  const b = FOOT.heel + FOOT.ball;
  const toe = FOOT.tip - FOOT.ball;
  return {ball: b, toe, ankle: DIM.ankle,
    sole: [[0,-1.7],[.52,-2.36],[5.8,-2.55],[8.1,-2.9],[b,-2.9],[b,2.9],[8.1,2.9],[5.8,2.5],[.55,2.34],[0,1.7]],
    foreSole: [[0,-2.9],[0,2.9],[toe*.56,2.72],[toe*.87,1.65],[toe,.64],[toe,-.64],[toe*.87,-1.65],[toe*.56,-2.72]],
    upper: [[.18,-1.56],[.74,-2.12],[3.3,-1.95],[5.55,-2.39],[7.35,-2.60],[b,-2.52],[b,2.52],[7.35,2.60],[5.55,2.39],[3.2,1.94],[.74,2.12],[.18,1.56]],
    toeCap: [[0,-2.48],[0,2.48],[toe*.55,2.35],[toe*.81,1.54],[toe*.94,.62],[toe*.94,-.62],[toe*.81,-1.54],[toe*.55,-2.35]],
  };
}

export const handMark = (h: HandSkel, along: number, across: number, normal: number): V3 =>
  add(add(add(h.wrist, mul(h.fwd, along)), mul(h.side, across)), mul(h.n, normal));
