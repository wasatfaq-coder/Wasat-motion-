import * as K from '../vendor/anatomy/iso-kit';
import * as LatheKit from '../vendor/anatomy/lathe.mjs';
import * as AuditKit from '../vendor/anatomy/audit.mjs';
import {handMark, palmSurface, shoeSurface} from './anatomy-hand-foot-shapes';
import {drapedSweep,drapeStations,type DrapedStation} from './anatomy-draped-sweep';
import {pedestrianPinna} from './anatomy-pinna';
import {add, cross, dot, DIM, FOOT, HandSkel, len, lerp3, mul, Side, Skel, sub, unit, V3} from './rig';

// Faceless mannequin in the house style (MASTER_PROMPT_FINAL §22): toned solids, no face; the role reads through
// clothing details and props. ~80 parts: hair, ears, neck, collar, shirt (chest and hips on a bending spine),
// buttons, pocket, belt and buckle, sleeves with cuffs, watch, hands with 3-segment fingers, trousers with cuffs,
// shoes with soles, heels, laces and a toe that bends at the ball; optional hat, tie, apron and a tool.
// Every part also records its true 3D shape (for the paint-order check in scripts/rig-check.mjs).

/* eslint-disable @typescript-eslint/no-explicit-any */
const G: any = LatheKit;
const A: any = AuditKit;

export type Outfit = {
  appearance?: 'pedestrian' | 'baker';
  hat?: 'none' | 'hardhat' | 'cap';
  tie?: boolean;
  apron?: boolean; // shop / lab / kitchen: a front panel
  tool?: 'none' | 'wrench' | 'pen' | 'tablet';
  accent?: 'none' | 'hat' | 'tie' | 'tool' | 'shirt' | 'watch'; // the ONE coral part (§22)
};
export const OUTFITS = {
  clerk: {tie: true, tool: 'pen', accent: 'tie'},
  worker: {hat: 'hardhat', tool: 'wrench', accent: 'hat'},
  lab: {apron: true, tool: 'tablet', accent: 'tool'},
  plain: {accent: 'none'},
} satisfies Record<string, Outfit>;
export const pedestrianHeadScale=.966;
export const pedestrianCrownHeight=Math.max(DIM.head*pedestrianHeadScale,DIM.head*.789+1.59);

export type DrawnItem = {at: V3; svg: string; shapes: unknown[]; name: string; seg: [V3, V3]; r: number; layer?: number; shoulderOrder?: {anchor:V3; chest:V3}};
type Cloth = 'skin' | 'shirt' | 'dark' | 'lit';
const cls = (c: Cloth): K.SolidStyle => (c === 'lit' ? {lit: true} : c === 'skin' ? {} : {className: c === 'dark' ? 'cl-dark' : 'cl-mid'});
type Put = (at: V3, svg: string, shapes?: unknown[], name?: string, seg?: [V3, V3], r?: number) => void;
type Solid = (paths: unknown, c: Cloth, extra?: K.SolidStyle) => string;
const Z: V3 = [0, 0, 1];
const SHOE = shoeSurface();
export const CHEST_SURFACE_PROFILE = [[0,6.22],[1.6,6.3,1],[7.6,6.6,1],[15.6,7.4,1],[19,6.6,1],[20.8,3.6]];

/** Sleeve root starts inside the clothed torso rather than exposing a separate shoulder ball.
 * The skeleton is unchanged; only the outer surface is attached at this stable socket. */
export const upperSleeveSocket=(s:Skel,side:Side):V3=>{
  const sh=s.shoulder[side],toChest=unit(sub(s.chest,sh));
  return add(add(sh,mul(toChest,2.4)),mul(s.axis,-.62));
};

/** One sleeve through the deltoid and elbow. The proximal tube turns out of a narrow
 *  buried attachment instead of putting a full-width, flat cap against the jacket. */
export function pedestrianSleeveStations(s:Skel,side:Side):DrapedStation[]{
  const sh=s.shoulder[side],el=s.elbow[side],wr=s.wrist[side];
  const down=unit(sub(el,sh)), outward=unit(sub(sh,s.chest));
  const end=add(wr,mul(unit(sub(wr,el)),-.84));
  const start=add(add(sh,mul(outward,-4.30)),mul(s.axis,-1.24));
  const inside=add(start,mul(outward,2.6));
  const upper=add(sh,mul(down,3.55));
  const turn=add(upper,mul(down,-2.1));
  const tValues=[0,.17,.34,.51,.68,.84];
  const blend=(a:V3,b:V3,c:V3,d:V3,t:number)=>
    lerp3(lerp3(lerp3(a,b,t),lerp3(b,c,t),t),lerp3(lerp3(b,c,t),lerp3(c,d,t),t),t);
  return [
    ...tValues.map((t):DrapedStation=>({
      point:blend(start,inside,turn,upper,t),
      radius:.82+1.96*t*t*(3-2*t),
      aspect:.92,
    })),
    ...drapeStations(upper,el,end,[2.78,2.38,1.88]).map(q=>({...q,aspect:.92})),
  ];
}

/** Draws the character; `P` is the scene projection (anatomyProjection). Wrap in <g class="ns"> for close-ups.
 *  Returns the markup, the part count and the painter items (with recorded shapes). */
export const drawCharacter = (s: Skel, P: K.Projection, outfit: Outfit = {}) => {
  const baker=outfit.appearance==='baker';
  const dressed=baker||outfit.appearance==='pedestrian';
  const items: DrawnItem[] = [];
  let parts = 0;
  let sink: DrawnItem[] | null = null; // while grouping, parts go into one painter item
  const put: Put = (at, svg, shapes = [], name = 'part', seg = [at, at], r = 0) => {
    parts++;
    (sink ?? items).push({at, svg, shapes, name, seg, r});
  };
  /** Compound parts (a shoe, the torso with what is sewn on it, a hand) paint as one item: inside, in the order
   *  drawn (or by depth with `sort`), so a neighbour can't slip between a part and what is attached to it. */
  /** Mark the part just put to be drawn after the others of its group (a hat over the ears, a watch face). */
  const layerLast = (layer = 1) => {
    const list = sink ?? items;
    list[list.length - 1].layer = layer;
  };
  const group = (name: string, at: V3, draw: () => void, sort = false, seg: [V3, V3] = [at, at], r = 3) => {
    const inner: DrawnItem[] = [];
    sink = inner;
    draw();
    sink = null;
    if (sort) inner.sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || K.depthOf(a.at, P) - K.depthOf(b.at, P));
    items.push({at, svg: inner.map((i) => i.svg).join(''), shapes: inner.flatMap((i) => i.shapes), name, seg, r});
  };
  const lit = (part: Outfit['accent'], base: Cloth): Cloth => (outfit.accent === part ? 'lit' : base);
  const solid: Solid = (paths, c, extra = {}) => K.solidSvg(paths as K.SolidPaths, {tone: 'hi', ...cls(c), ...extra});
  const dressedLimb=(name:string,base:V3,bend:V3,end:V3,radii:readonly [number,number,number],cloth:Cloth,side:Side)=>{
    const sideAxis=mul(s.l,side==='L'?1:-1);
    const stations=drapeStations(base,bend,end,radii);
    const silhouette=drapedSweep(stations,P,sideAxis);
    const drawn=stations.map(q=>add(q.point,mul(sideAxis,q.radius*.97)));
    const stitch=K.depthOf(add(bend,sideAxis),P)>K.depthOf(bend,P)
      ?K.lineSvg(K.pathOf(drawn.map(x=>K.iso(x,P))),{tone:'faint'}):'';
    put(mul(add(base,end),.5),solid(silhouette,cloth,{tone:'mid',crease:'none',inner:stitch}),
      [A.tube([base,bend,end],radii)],name,[base,end],Math.max(...radii));
  };
  const turned = (name: string, at: V3, prof: number[][], F: any, c: Cloth) => {
    const ss = prof.map((q) => q[0]);
    const seg: [V3, V3] = [add(F.o, mul(F.a, Math.min(...ss))), add(F.o, mul(F.a, Math.max(...ss)))];
    put(at, solid(G.solidOf(prof, F, P), c), [A.solid(F, prof)], name, seg, Math.max(...prof.map((q) => q[1])));
  };
  /** tapered limb between two points with rounded ends */
  const limb = (name: string, a: V3, b: V3, r0: number, r1: number, c: Cloth, round = true) => {
    const L = len(sub(b, a));
    if (L < 1e-3) return;
    const F = G.frameAlong(a, unit(sub(b, a)));
    const prof = round
      ? [[0, r0 * 0.6], [r0 * 0.25, r0 * 0.92, 1], [r0 * 0.5, r0, 1], [L - r1 * 0.5, r1, 1], [L - r1 * 0.25, r1 * 0.92, 1], [L, r1 * 0.6]]
      : [[0, r0], [L, r1]];
    put(mul(add(a, b), 0.5), solid(G.solidOf(prof, F, P), c), [A.tube([a, b], [r0, r1])], name, [a, b], Math.max(r0, r1));
  };
  const ball = (name: string, c0: V3, r: number, c: Cloth, bias: V3 = [0, 0, 0]) => put(add(c0, bias), solid(G.sphereOf(c0, r, P), c), [A.ball(c0, r)], name, [add(c0, bias), add(c0, bias)], r);
  const disc = (name: string, o: V3, axis: V3, s0: number, s1: number, r: number, c: Cloth) => {
    const F = G.frameAlong(o, unit(axis));
    put(add(o, mul(unit(axis), (s0 + s1) / 2)), solid(G.disc(s0, s1, r, F, P), c), [A.disc(F, s0, s1, r)], name, [add(o, mul(unit(axis), s0)), add(o, mul(unit(axis), s1))], r);
  };
  const prism = (name: string, o: V3, a: V3, u: V3, v: V3, poly: number[][], s0: number, s1: number, c: Cloth, style?:K.SolidStyle) => {
    const F = G.frameOf(o, a, u, v);
    const cx = poly.reduce((t, p) => t + p[0], 0) / poly.length;
    const cy = poly.reduce((t, p) => t + p[1], 0) / poly.length;
    const centre = add(add(add(o, mul(u, cx)), mul(v, cy)), mul(a, (s0 + s1) / 2));
    const reach = Math.max(...poly.map((q) => Math.hypot(q[0] - cx, q[1] - cy)));
    put(centre, solid(G.prismOf(F, poly, s0, s1, P), c,style), [A.prism(F, poly, s0, s1)], name, [centre, centre], reach);
  };

  // ── legs and shoes (the toe bends at the ball, so it stays flat while the heel lifts)
  if(!baker) for (const side of ['L', 'R'] as Side[]) {
    const {hip, knee, ankle} = {hip: s.hip[side], knee: s.knee[side], ankle: s.ankle[side]};
    if(dressed){
      dressedLimb(`trouser-cloth${side}`,hip,knee,add(ankle,mul(unit(sub(knee,ankle)),1.6)),[3.72,3.15,2.58],'dark',side);
    }else{
      limb(`thigh${side}`, hip, knee, 3.7, 3.1, 'dark');
      ball(`knee${side}`, knee, 3.05, 'dark');
      limb(`shin${side}`, knee, add(ankle, mul(unit(sub(knee, ankle)), 1.6)), 3.0, 2.6, 'dark');
      disc(`cuff${side}`, ankle, sub(knee, ankle), 1.2, 2.6, 2.75, 'dark');
    }
    const {yaw, pitch, toe} = s.foot[side];
    const h: V3 = [Math.cos(yaw), Math.sin(yaw), 0];
    const lat: V3 = [-h[1], h[0], 0];
    const tilt = (p: number) => ({fw: add(mul(h, Math.cos(p)), mul(Z, Math.sin(p))), up: add(mul(h, -Math.sin(p)), mul(Z, Math.cos(p)))});
    const R = tilt(pitch);
    const T = tilt(pitch + toe);
    const heel = add(add(ankle, mul(R.up, -DIM.ankle)), mul(R.fw, -FOOT.heel));
    const ballPt = add(heel, mul(R.fw, FOOT.heel + FOOT.ball));
    const toeLen = SHOE.toe;
    const tipPt = add(ballPt, mul(T.fw, toeLen));
    group(`shoe${side}`, add(add(heel, mul(R.fw, 6)), mul(R.up, 2)), () => {
      prism('heel', heel, R.up, R.fw, lat, [[0,-1.7],[.55,-2.25],[2.5,-2.32],[2.5,2.32],[.55,2.25],[0,1.7]], 0, 1.42, 'dark');
      prism('sole', heel, R.up, R.fw, lat, SHOE.sole, .65, 1.67, 'shirt');
      prism('toe.sole', ballPt, T.up, T.fw, lat, SHOE.foreSole, 0, 1.67, 'shirt');
      prism('upper', heel, R.up, R.fw, lat, SHOE.upper, 1.63, 3.65, 'dark',dressed?{tone:'mid',crease:'faint'}:undefined);
      prism('ankle.counter', heel, R.up, R.fw, lat, [[.35,-1.55],[.76,-1.92],[2.9,-1.95],[3.8,-1.69],[3.8,1.69],[2.9,1.95],[.76,1.92],[.35,1.55]], 3.10, 4.12, 'dark');
      prism('toe.cap', ballPt, T.up, T.fw, lat, SHOE.toeCap, 1.62, 3.05, 'dark',dressed?{tone:'mid',crease:'faint'}:undefined);
      const surface = (x: number, y: number, z: number) => K.iso(add(add(add(heel, mul(R.fw, x)), mul(lat, y)), mul(R.up, z)), P);
      const thread = (points: number[][]) => K.lineSvg(points.map(([x,y,z],i) => `${i?'L':'M'}${surface(x,y,z).join(' ')}`).join(''), {tone: 'faint'});
      const rows = [4.6, 5.85, 7.1];
      const laces = rows.flatMap(x => [surface(x,-1.33,3.69),surface(x,1.33,3.69)]);
      const sewing = rows.map(x => thread([[x,-1.33,3.68],[x+.25,0,3.68],[x,1.33,3.68]])).join('');
      const toeStitch=dressed?K.lineSvg(K.pathOf(([[-.02,-1.48],[.42,-.82],[.53,0],[.42,.82],[-.02,1.48]])
        .map(([x,y])=>K.iso(add(add(add(ballPt,mul(T.fw,x)),mul(lat,y)),mul(T.up,3.065)),P))),{tone:'faint'}):'';
      put(add(add(heel,mul(R.fw,6)),mul(R.up,3.72)), sewing +toeStitch+
        thread([[1.1,-1.38,4.14],[2.5,-1.59,4.14],[3.36,-1.22,4.14]]) +
        thread([[1.1,1.38,4.14],[2.5,1.59,4.14],[3.36,1.22,4.14]]) +
        K.dotsSvg(laces,{size: .43, tone:'lo'}), [], 'shoe.sewing');
    }, false, [add(heel, mul(R.up, 2)), add(tipPt, mul(T.up, 2))], 2.6);
  }
  if(!baker) limb('seat', s.hip.L, s.hip.R, 4.8, 4.8, 'dark');

  // ── torso on a two-link spine: hips and belt along the pelvis axis, the chest along the chest axis
  const lowAx = s.axisLow;
  const ax = s.axis;
  const TL = G.frameAlong(add(s.pelvis, mul(lowAx, -1.5)), lowAx);
  const TU = G.frameAlong(s.waist, ax);
  const chestShell = dressed ? A.solid(TU,CHEST_SURFACE_PROFILE) : null;
  const lowAt = (h: number) => add(s.pelvis, mul(lowAx, h));
  const upAt = (h: number) => add(s.waist, mul(ax, h - DIM.waist)); // h measured from the pelvis, as before
  const perp = (v: V3, a: V3) => unit(sub(v, mul(a, v[0] * a[0] + v[1] * a[1] + v[2] * a[2])));
  const front = perp(s.f, ax);
  const frontLow = perp(s.f, lowAx);
  const sideL = cross(ax, front);
  group('torso', upAt(12), () => {
    // hips, belt, chest in that order: the chest's lower cap hides the belt's top face, so the belt reads as a band
    turned('hips', lowAt(1), [[0, 5.6], [2.2, 6.05]], TL, lit('shirt', 'shirt'));
    if(dressed){
      turned('jacket.hem',lowAt(.8),[[1.1,5.9],[2.3,6.15,1],[4.9,6.23]],TL,'shirt');
    }else{
      put(lowAt(1.8), solid(G.disc(2.2, 4.4, 6.3, TL, P), 'dark'), [A.disc(TL, 2.2, 4.4, 6.3)], 'belt');
    }
    turned('chest', upAt(14), CHEST_SURFACE_PROFILE, TU, lit('shirt', 'shirt'));
    if(dressed){
      put(upAt(24.6),solid(G.disc(20.08,21.55,3.1,TU,P),'shirt',{tone:'faint'}),[A.disc(TU,20.08,21.55,3.1)],'jacket.collar');
      if(dot(front,G.viewOf(P))>0){
        const line=(points:V3[])=>K.lineSvg(K.pathOf(points.map(q=>K.iso(q,P))),{tone:'faint'});
        const u=(h:number,x:number,depth:number)=>add(add(upAt(h),mul(sideL,x)),mul(front,depth));
        put(upAt(13),line([u(4,.18,6.27),u(10,.17,6.63),u(17,.14,7.11),u(21,.1,6.27)])+
          line([u(10,3.1,5.87),u(11.5,4.1,5.3)])+line([u(10,-3.1,5.87),u(11.5,-4.1,5.3)]),[],'jacket.topstitch');
      }
    }else{
      prism('buckle', add(lowAt(1.8), mul(frontLow, 6.2)), frontLow, lowAx, cross(lowAx, frontLow), [[-1.1, -1.4], [-1.1, 1.4], [1.1, 1.4], [1.1, -1.4]], 0, 0.7, 'skin');
      put(upAt(24.6), solid(G.disc(20, 21.8, 3.6, TU, P), 'shirt'), [A.disc(TU, 20, 21.8, 3.6)], 'collar');
      for (const hh of [9, 13.5, 18]) ball('button', add(upAt(hh), mul(front, hh < 15 ? 6.55 : 7.2)), 0.55, 'skin', mul(front, 0.4));
      prism('pocket', add(add(upAt(17.5), mul(front, 7.1)), mul(sideL, 3.2)), front, ax, sideL, [[-1.8, -1.6], [-1.8, 1.6], [1.6, 1.6], [1.6, -1.6]], 0, 0.5, 'shirt');
    }
    if (outfit.tie) prism('tie', add(upAt(15), mul(front, 7.2)), front, ax, sideL, [[-7, 0], [-6, -1.3], [7.5, -0.8], [8.6, 0], [7.5, 0.8], [-6, 1.3]], 0, 0.6, lit('tie', 'dark'));
    if (outfit.apron) prism('apron', add(upAt(10), mul(front, 7.4)), front, ax, sideL, [[-9, -5.8], [-9, 5.8], [9, 4.6], [9, -4.6]], 0, 0.5, 'shirt');
    limb('neck', s.neck, add(s.head, mul(s.headUp, -DIM.head * 0.6)), 2.0, 2.0, 'skin', false); // on top of the collar
  }, false, [s.pelvis, s.chest], 7.2);

  // The sleeve begins inside the chest, so the walking jacket's shoulder rank follows the
  // shoulder socket, not the wrist or a ray that lands on the opposite end when the arm swings.
  for (const side of ['L', 'R'] as Side[]) {
    const sh = s.shoulder[side];
    const el = s.elbow[side];
    const wr = s.wrist[side];
    const h = s.hand[side];
    const root=upperSleeveSocket(s,side);
    const held = side === 'R' && outfit.tool && outfit.tool !== 'none' ? outfit.tool : null;
    const cloth=lit('shirt','shirt');
    const up=unit(sub(el,root)), L=len(sub(el,root));
    if(!dressed&&L>1e-3){
      const shape=[[0,1.46],[L*.055,2.97,1],[L*.25,3.07,1],[L*.48,2.85,1],[L*.89,2.3,1],[L+.35,1.73]];
      const F=G.frameAlong(root,up);
      turned(`upper-sleeve${side}`,mul(add(sh,el),.5),shape,F,cloth);
    }
    const foreDirection=unit(sub(wr,el));
    const cuffAt = add(wr,mul(foreDirection,-1.9));
    const foreRoot=add(el,mul(foreDirection,-.91));
    if(dressed){
      const stations=pedestrianSleeveStations(s,side);
      const start=stations[0].point,waistEnd=stations[stations.length-1].point;
      const sleeve=drapedSweep(stations,P,unit(sub(sh,s.chest)),18,{
        buriedStart:true,
        proximalOcclusion:{rings:7,sdf:p=>A.sdf(chestShell,p)-.30},
      });
      put(mul(add(sh,el),.5),solid(sleeve,cloth,{tone:'mid',crease:'none'}),
        [A.tube(stations.map(q=>q.point),stations.map(q=>q.radius))],`jacket-sleeve${side}`,[start,waistEnd],2.78);
      // Only the walking silhouette uses this painter constraint. Crossing/reaching arms use the ray-based ranking.
      if(!baker) items[items.length-1].shoulderOrder={anchor:sh,chest:s.chest};
      limb(`wrist${side}`,waistEnd,wr,1.35,1.29,'skin',false);
    }else group(
      `forearm${side}`,
      mul(add(el,wr),.5),
      () => {
        limb(`fore${side}`, foreRoot, cuffAt, 2.35, 2.10, cloth);
        disc(`sleeve.cuff${side}`, cuffAt, foreDirection, -.44, .42, 2.17, cloth);
        limb(`wrist${side}`, cuffAt, wr, 1.53, 1.41, 'skin', false);
        if (side === 'L') {
          disc('watch.strap', wr, foreDirection, -1.3, -.3, 1.65, 'dark');
          if (K.depthOf(add(wr,mul(h.n,-1)),P)>K.depthOf(wr,P)){
            disc('watch.face', add(wr,mul(foreDirection,-.8)), mul(h.n,-1), 1.3, 1.9, 1.05, lit('watch','shirt'));
            layerLast();
          }
        }
      },
      true,
      [foreRoot,wr],
      2.6,
    );
    // the hand (and a held tool) is its own item: resting on a thigh or a table it may lie partly in front of
    // and partly behind what it touches, independently of the forearm
    group(
      `hand${side}`,
      add(wr, mul(h.fwd, 4)),
      () => {
        if(dressed&&!baker&&!held)drawPedestrianHand(h,P,put,solid);
        else drawHand(h, P, put, solid);
        if (held) drawTool(s.hand.R, P, held, put, solid, lit('tool', held === 'tablet' ? 'dark' : 'shirt'));
      },
      true,
      [wr, add(wr, mul(h.fwd, 8))],
      3,
    );
  }

  // ── head (no face), ears, hair; a hat over them (drawn last in the head group)
  group(
    'head',
    s.head,
    () => {
      ball('head', s.head, dressed?DIM.head*pedestrianHeadScale:DIM.head, 'skin');
      const earAx = unit(cross(s.headUp, s.headFwd));
      if(dressed){
        for(const side of [-1,1] as const){
          const e=pedestrianPinna(s.head,s.headUp,s.headFwd,side,s.pose.pinnaFlex??0);
          const frame=G.frameOf(e.center,e.normal,e.forward,e.up);
          const contour=e.contour.map(([x,y])=>[x,y]);
          const fold=(points:readonly (readonly [number,number])[])=>K.lineSvg(K.pathOf(points.map(([x,y])=>
            K.iso(add(add(add(e.center,mul(e.forward,x)),mul(e.up,y)),mul(e.normal,e.thickness/2+.012)),P))),{tone:'lo'});
          const near=dot(e.normal,G.viewOf(P))>.1;
          put(add(e.center,mul(e.normal,.3)),solid(G.prismOf(frame,contour,-e.thickness/2,e.thickness/2,P),'skin',
            {tone:'mid',crease:'none',className:'pinna-skin',inner:near?e.creases.map(fold).join(''):''}),
            [A.prism(frame,contour,-e.thickness/2,e.thickness/2)],'pedestrian.pinna');
        }
      }else for (const k of [1, -1]) ball('ear', add(add(s.head, mul(earAx, k * DIM.head * 0.97)), mul(s.headFwd, -0.4)), 1.15, 'skin');
      // hair: a cap over the crown and the back of the head; the face side stays skin
      ball('hair', add(add(s.head, mul(s.headUp, dressed?1.59:1.5)), mul(s.headFwd, dressed?-1.27:-1.4)), DIM.head * (dressed ? .789 : .86), 'dark', mul(s.headFwd, -0.05));
      if (outfit.hat === 'hardhat' || outfit.hat === 'cap') {
        const H = G.frameAlong(add(s.head, mul(s.headUp, 2.2)), s.headUp);
        const brim = outfit.hat === 'hardhat' ? 7.4 : 6.2;
        put(add(s.head, mul(s.headUp, 3)), solid(G.disc(0, 0.6, brim, H, P), lit('hat', 'shirt')), [A.disc(H, 0, 0.6, brim)], 'hat.brim', [add(s.head, mul(s.headUp, 2.2)), add(s.head, mul(s.headUp, 2.8))], brim);
        layerLast();
        turned('hat.dome', add(s.head, mul(s.headUp, 4.5)), [[0.6, 5.9], [2.6, 5.6, 1], [4.6, 4.3, 1], [5.8, 2.4, 1], [6.3, 0]], H, lit('hat', 'shirt'));
        layerLast(2);
      }
    },
    true,
    [add(s.head, mul(s.headUp, -DIM.head)), add(s.head, mul(s.headUp, DIM.head))],
    DIM.head + 0.5,
  );

  const sorted = paintOrder(items, P);
  return {svg: sorted.map((i) => i.svg).join(''), parts, items: sorted};
};

/** Palm shell and thumb base react to the same solved finger chains used by the true grip. */
export const drawHand = (h: HandSkel, P: K.Projection, put: Put, solid: Solid, c: Cloth = 'skin') => {
  const F = G.frameOf(h.wrist, h.n, h.fwd, h.side);
  const {contour, thumbSign, padStart, padEnd, flex} = palmSurface(h);
  const palmFace = dot(h.n, G.viewOf(P)) >= 0 ? 1 : -1;
  const trace = (points: number[][]) => K.lineSvg(points.map(([x,y],i) =>
    `${i?'L':'M'}${K.iso(handMark(h,x,y*thumbSign,palmFace*1.12),P).join(' ')}`).join(''),{tone:'faint'});
  const palmCreases = palmFace > 0
    ? trace([[.86,.75],[1.55,1.42],[3.06,1.18+flex*.45],[4.05,.55]]) + trace([[4.27,-1.83],[4.77,-.85],[4.64,.42]])
    : trace([[3.28,-.89],[4.28,-1.24],[5.31,-.85]]);
  put(handMark(h,3.3,0,0), solid(G.prismOf(F, contour,-1.10,1.11,P),c,{inner:palmCreases}),
    [A.prism(F,contour,-1.10,1.11)],'palm');
  const bend=unit(sub(padEnd,padStart)), length=len(sub(padEnd,padStart));
  const thumbFrame=G.frameAlong(padStart,bend);
  const thumbProfile=[[0,.66],[length*.23,1.03+flex*.24,1],[length*.58,1.18+flex*.13,1],[length,1.02],[length+.17,.78]];
  put(mul(add(padStart,padEnd),.5),solid(G.solidOf(thumbProfile,thumbFrame,P),c,{tone:'mid',crease:'none'}),
    [A.solid(thumbFrame,thumbProfile)],'thumb.pad');
  h.chain.forEach((pts, i) => {
    for (let j = 0; j < 3; j++) {
      const a = pts[j];
      const b = pts[j + 1];
      const r0 = h.radii[i] * (1 - j * 0.1);
      const r1 = h.radii[i] * (0.92 - j * 0.1);
      const L = len(sub(b, a));
      const Fj = G.frameAlong(a, unit(sub(b, a)));
      const prof = [[-r0 * 0.35, r0 * 0.7], [0, r0, 1], [L, r1, 1], [L + r1 * 0.45, r1 * 0.6]];
      put(mul(add(a, b), 0.5), solid(G.solidOf(prof, Fj, P), c), [A.tube([a, b], [r0, r1])], `finger${i}.${j}`);
    }
  });
};

/** A walking hand is a skin shell on the same wrist, not five separately
 * outlined robot fingers. This profile is only for characters without props. */
export const pedestrianHandScale=.69;
export function pedestrianHandGeometry(h:HandSkel):HandSkel{
  const fit=(p:V3)=>add(h.wrist,mul(sub(p,h.wrist),pedestrianHandScale));
  return {...h,knuckle:h.knuckle.map(fit),chain:h.chain.map(digit=>digit.map(fit)),radii:h.radii.map(r=>r*pedestrianHandScale)};
}
function drawPedestrianHand(h:HandSkel,P:K.Projection,put:Put,solid:Solid){
  const q=pedestrianHandGeometry(h);
  const F=G.frameOf(q.wrist,q.n,q.fwd,q.side);
  const {contour,padStart,padEnd}=palmSurface(h);
  const profile=contour.map(([x,y])=>[x*pedestrianHandScale,y*pedestrianHandScale]);
  const pad=(p:V3)=>add(q.wrist,mul(sub(p,q.wrist),pedestrianHandScale));
  put(handMark(q,2.27,0,0),solid(G.prismOf(F,profile,-.72,.74,P),'skin',{tone:'mid',crease:'none'}),
    [A.prism(F,profile,-.72,.74)],'pedestrian.palm');
  const start=pad(padStart),end=pad(padEnd),thumb=G.frameAlong(start,unit(sub(end,start)));
  const l=len(sub(end,start)),padProfile=[[0,.43],[l*.23,.65,1],[l*.62,.75,1],[l,.56]];
  put(mul(add(start,end),.5),solid(G.solidOf(padProfile,thumb,P),'skin',{tone:'faint',crease:'none'}),[A.solid(thumb,padProfile)],'pedestrian.thumb-pad');
  for(const [i,digit] of q.chain.entries()){
    const r=q.radii[i];
    const spans:DrapedStation[]=digit.map((point,j)=>({point,radius:r*[1,.94,.82,.39][j]}));
    put(digit[1],solid(drapedSweep(spans,P,q.side,8),'skin',{tone:'mid',crease:'none'}),
      [A.tube(digit,spans.map(p=>p.radius))],`pedestrian.finger${i}`,[digit[0],digit[3]],r);
  }
}

const drawTool = (h: HandSkel, P: K.Projection, tool: NonNullable<Outfit['tool']>, put: Put, solid: Solid, c: Cloth) => {
  // the grip axis runs across the palm through the curled fingers (HAND_POSES.hold); the part inside the fist is not
  // drawn, the two ends that stick out are separate parts so each sorts against the fingers by its own depth
  const grip = add(add(h.wrist, mul(h.fwd, 7.2)), mul(h.n, 1.5));
  const along = h.side;
  const HIDE = 3.4; // half the width of the fist
  const rod = (name: string, s0: number, s1: number, r: number, tip = 0) => {
    const F = G.frameAlong(add(grip, mul(along, s0)), along);
    const L = s1 - s0;
    const prof = tip > 0 ? [[0, r], [L - tip, r], [L, r * 0.25]] : tip < 0 ? [[0, r * 0.25], [-tip, r], [L, r]] : [[0, r], [L, r]];
    put(add(grip, mul(along, (s0 + s1) / 2)), solid(G.solidOf(prof, F, P), c), [A.solid(F, prof)], name);
  };
  if (tool === 'pen') {
    rod('pen.cap', -7, -HIDE, 0.75, -1.4);
    rod('pen.tip', HIDE, 7.5, 0.75, 1.6);
  } else if (tool === 'wrench') {
    const F = G.frameOf(grip, h.n, along, h.fwd);
    const plate = (name: string, x0: number, x1: number, w0: number, w1: number) => {
      const poly = [[x0, -w0], [x0, w0], [x1, w1], [x1, -w1]];
      put(add(grip, mul(along, (x0 + x1) / 2)), solid(G.prismOf(F, poly, -0.45, 0.45, P), c), [A.prism(F, poly, -0.45, 0.45)], name);
    };
    plate('wrench.tail', -6, -HIDE, 0.8, 0.85);
    plate('wrench.handle', HIDE, 10.5, 0.85, 0.95);
    plate('wrench.jaw', 10.5, 13.6, 2.6, 2.4);
  } else if (tool === 'tablet') {
    const F = G.frameOf(add(grip, mul(h.fwd, -2)), h.n, h.fwd, along);
    const poly = [[-6, -4.5], [-6, 4.5], [7, 4.5], [7, -4.5]];
    put(grip, solid(G.prismOf(F, poly, 0, 0.9, P), c), [A.prism(F, poly, 0, 0.9)], 'tablet');
  }
};

// ───────────────────────────── paint order ─────────────────────────────

const iso2 = (p: V3, P: K.Projection) => K.iso(p, P) as [number, number];
/** Closest points of two 2D segments: parameters s on ab and t on cd. */
const closest2 = (a: number[], b: number[], c: number[], d: number[]) => {
  const d1 = [b[0] - a[0], b[1] - a[1]];
  const d2 = [d[0] - c[0], d[1] - c[1]];
  const r = [a[0] - c[0], a[1] - c[1]];
  const A11 = d1[0] * d1[0] + d1[1] * d1[1];
  const A22 = d2[0] * d2[0] + d2[1] * d2[1];
  const f = d2[0] * r[0] + d2[1] * r[1];
  const cl = (x: number) => Math.max(0, Math.min(1, x));
  let s = 0;
  let t = 0;
  if (A11 < 1e-9 && A22 < 1e-9) return {s, t, dist: Math.hypot(r[0], r[1])};
  if (A11 < 1e-9) t = cl(f / A22);
  else {
    const c1 = d1[0] * r[0] + d1[1] * r[1];
    if (A22 < 1e-9) s = cl(-c1 / A11);
    else {
      const b12 = d1[0] * d2[0] + d1[1] * d2[1];
      const den = A11 * A22 - b12 * b12;
      s = den > 1e-9 ? cl((b12 * f - c1 * A22) / den) : 0;
      t = (b12 * s + f) / A22;
      if (t < 0) {
        t = 0;
        s = cl(-c1 / A11);
      } else if (t > 1) {
        t = 1;
        s = cl((b12 - c1) / A11);
      }
    }
  }
  const p = [a[0] + d1[0] * s - (c[0] + d2[0] * t), a[1] + d1[1] * s - (c[1] + d2[1] * t)];
  return {s, t, dist: Math.hypot(p[0], p[1])};
};

/** Paint order for a character: every pair of parts that overlaps on screen is ordered by the depth of their axes at
 *  the place where they overlap (not by their centres, which fails for a hand beside a thigh or a forearm across
 *  the chest); then a topological sort, nearest-centre-last among free parts; a cycle falls back to centre depth. */
export const paintOrder = (items: DrawnItem[], P: K.Projection) => {
  const n = items.length;
  const k = (P.scale ?? 1) * 1.2247; // screen units per kit unit (see anatomyProjection)
  const scr = items.map((i) => [iso2(i.seg[0], P), iso2(i.seg[1], P)]);
  const depth = (p: V3) => K.depthOf(p, P);
  const key = items.map((i) => depth(i.at));
  const cam = A.cameraBasis(P);
  const V: V3 = cam.V;
  const bounds = items.map((it) => {
    if (!it.shapes.length) return null;
    const bs = it.shapes.map((sh) => A.boundsOf(sh));
    return {min: [0, 1, 2].map((a) => Math.min(...bs.map((b: any) => b.min[a]))), max: [0, 1, 2].map((a) => Math.max(...bs.map((b: any) => b.max[a])))};
  });
  /** Distance along V (towards the viewer) of the first surface of item `idx` on the view ray through p0. */
  const hitDepth = (idx: number, p0: V3): number | null => {
    const b = bounds[idx];
    if (!b) return null;
    // the ray p0 + V·t against the item's box
    let t0 = -Infinity;
    let t1 = Infinity;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(V[a]) < 1e-9) {
        if (p0[a] < b.min[a] || p0[a] > b.max[a]) return null;
        continue;
      }
      const ta = (b.min[a] - p0[a]) / V[a];
      const tb = (b.max[a] - p0[a]) / V[a];
      t0 = Math.max(t0, Math.min(ta, tb));
      t1 = Math.min(t1, Math.max(ta, tb));
    }
    if (t0 > t1) return null;
    const inside = (t: number) => items[idx].shapes.some((sh) => A.sdf(sh, add(p0, mul(V, t))) <= 0);
    const step = 0.5;
    for (let t = t1; t >= t0; t -= step)
      if (inside(t)) {
        let lo = t;
        let hi = Math.min(t1, t + step);
        for (let k2 = 0; k2 < 6; k2++) {
          const mid = (lo + hi) / 2;
          if (inside(mid)) lo = mid;
          else hi = mid;
        }
        return lo + dot3(p0, V);
      }
    return null;
  };
  const after: number[][] = items.map(() => []); // after[a] = parts that must be drawn after a
  const indeg = new Array(n).fill(0);
  const requiredBefore: number[][] = items.map(() => []);
  const torsoIdx=items.findIndex(q=>q.name==='torso');
  const link=(back:number,front:number)=>{after[back].push(front);indeg[front]++;};
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      // Narrow, physical precedence only between each attached walking sleeve and the chest.
      // A moving wrist can alter shape overlap, but cannot send a near shoulder behind its own torso.
      const sleeve= i===torsoIdx ? j : j===torsoIdx ? i : -1;
      const attachment=sleeve<0 ? undefined : items[sleeve].shoulderOrder;
      if(attachment){
        const sideDepth=depth(attachment.anchor)-depth(attachment.chest);
        if(Math.abs(sideDepth)>.55){
          const [back,front]=sideDepth>0?[torsoIdx,sleeve]:[sleeve,torsoIdx];
          requiredBefore[front].push(back);
          link(back,front);
          continue;
        }
      }
      const c = closest2(scr[i][0], scr[i][1], scr[j][0], scr[j][1]);
      if (c.dist > (items[i].r + items[j].r) * k) continue; // no overlap on screen
      // which one is in front where they overlap: cast view rays through a few screen points between the two axes
      // and compare where each part's TRUE recorded shape is first hit (falls back to axis depth if no ray hits both)
      const pi = lerp3v(items[i].seg[0], items[i].seg[1], c.s);
      const pj = lerp3v(items[j].seg[0], items[j].seg[1], c.t);
      let vote = 0;
      for (const w of [0.5, 0.25, 0.75, 0, 1]) {
        const p0 = lerp3v(pi, pj, w);
        const hi = hitDepth(i, p0);
        const hj = hitDepth(j, p0);
        if (hi !== null && hj !== null) vote += hi - hj;
      }
      const di = vote !== 0 ? vote : depth(pi);
      const dj = vote !== 0 ? 0 : depth(pj);
      if (Math.abs(di - dj) < 1e-6) continue;
      const [back, front] = di < dj ? [i, j] : [j, i];
      link(back,front);
    }
  const out: DrawnItem[] = [];
  const done = new Array(n).fill(false);
  for (let step = 0; step < n; step++) {
    let pick = -1;
    for (let i = 0; i < n; i++) if (!done[i] && indeg[i] === 0 && (pick < 0 || key[i] < key[pick])) pick = i;
    // Ordering cycles can break soft overlap estimates, never an anatomical attachment constraint.
    if (pick < 0) for (let i = 0; i < n; i++) if (!done[i] && requiredBefore[i].every(j=>done[j]) && (pick < 0 || key[i] < key[pick])) pick = i;
    done[pick] = true;
    out.push(items[pick]);
    for (const f of after[pick]) indeg[f]--;
  }
  return out;
};
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lerp3v = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
