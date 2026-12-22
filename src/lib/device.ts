import {COLORS, STROKE} from '../theme/tokens';
import * as K from '../vendor/anatomy/iso-kit';
import {Assembly, G, Point3} from './assembly';

// Screens and interfaces (MASTER_PROMPT_FINAL §24.3, §20.1: an interface is shown LITERALLY). A phone or a monitor is
// a solid with thickness and its real parts; the screen face carries the interface. Layout blocks of the interface
// (bars, buttons, a list) may be drawn ON the face with `faceMatrix`; text the viewer must read never sits on the
// slanted face: it goes on a frontal panel pinned to the screen corners (`screenCorners`, Frontal.tsx, §20.4).

export type ScreenRect = {o: Point3; u: Point3; v: Point3};

// Lay out parts in model units, then transform all physical coordinates once.
// A single requested dimension preserves proportions. With both dimensions,
// the shorter relative side sets the hardware scale and the panel can extend.
function deviceSpace(target: Assembly, origin: Point3, width: number | undefined, height: number | undefined, w0: number, h0: number) {
  const scale = Math.min(width === undefined ? Infinity : width / w0, height === undefined ? Infinity : height / h0);
  const k = width === undefined && height === undefined ? 1 : scale;
  const w = width === undefined ? w0 : width / k;
  const h = height === undefined ? h0 : height / k;
  if (![k, w, h].every(v => Number.isFinite(v) && v > 0) || !origin.every(Number.isFinite))
    throw Error('Invalid device dimensions or origin');
  const vector = ([a,b,c]: Point3): Point3 => [k*a,k*b,k*c];
  const point = (p: Point3): Point3 => G.add3(origin,vector(p));
  const screen = (s: ScreenRect): ScreenRect => ({o:point(s.o), u:vector(s.u), v:vector(s.v)});
  const model: Pick<Assembly,'slab'|'cyl'|'turned'|'pipe'> = {
    slab(name,p,z,t,c={}) {
      const [x,y] = point([p.x,p.y,z]);
      return target.slab(name,{x,y,w:k*p.w,d:k*p.d,r:k*p.r},origin[2]+k*z,k*t,{...c,bevel:k*(c.bevel??0.6)});
    },
    cyl(name,x,y,r,z,t,c={}) {
      return target.cyl(name,origin[0]+k*x,origin[1]+k*y,k*r,origin[2]+k*z,k*t,{...c,bevel:k*(c.bevel??0.4)});
    },
    turned(name,profile,F,c) {
      return target.turned(name,profile.map(([s,r,...rest])=>[k*s,k*r,...rest]),{...F,o:point(F.o)},c);
    },
    pipe(name,points,r,c={}) {
      return target.pipe(name,points.map(point),k*r,{...c,bend:k*(c.bend??0),maxLength:k*(c.maxLength??14)});
    },
  };
  return {model,w,h,screen,point,k};
}

/** A literal interface layout (a status bar, three list rows, a button) mapped onto a screen face, `w` × `h` px. Pass
 *  it through the `ui` option of phone / monitor, which draws it as the `over` of the screen part: drawn with the screen, it keeps the
 *  screen's place in the depth order. Glued after the picture it covered the housing; added as a loose extra the
 *  housing covered it (docs/root-causes.md). */
export const screenUi = (P: K.Projection, s: ScreenRect, w = 360, h = 760) => {
  const m = faceMatrix(P, s.o, s.u, s.v, w, h);
  // The screen plane may be severely foreshortened. Keep actual filled surfaces
  // inside the bezel, instead of relying on subpixel outlines for the controls.
  const box = (x: number, y: number, bw: number, bh: number, r: number, fill: string) =>
    `<rect x="${w*x}" y="${h*y}" width="${w*bw}" height="${h*bh}" rx="${r}" fill="${fill}"/>`;
  const rows = [0, 1, 2].map((i) => {
    const y = 0.16 + i * 0.17;
    return box(0.08, y, 0.84, 0.13, w * 0.04, COLORS.fillLight)
      + box(0.13, y+0.034, 0.126, 0.062, w * 0.025, COLORS.inkSoft)
      + box(0.32, y+0.036, 0.48-i*0.065, 0.024, w * 0.01, COLORS.ink)
      + box(0.32, y+0.078, 0.29, 0.016, w * 0.008, COLORS.inkSoft);
  }).join('');
  return `<g stroke="none"><g transform="${m}">${box(0.09,0.07,0.44,0.032,w*0.02,COLORS.ink)}${rows}${box(0.22,0.764,0.56,0.1,h*0.05,COLORS.ink)}${box(0.36,0.8,0.28,0.025,w*0.02,COLORS.fillLight)}</g></g>`;
};

/** Illustrative chart, in the same local coordinates as its physical display. */
export const screenChart = (P: K.Projection, s: ScreenRect, values: readonly number[]) => {
  if (!values.length || values.some((v) => !Number.isFinite(v) || v < 0 || v > 1))
    throw Error('Expected normalized screen bars');
  const m = faceMatrix(P, s.o, s.u, s.v, 760, 420);
  const step = 620 / values.length;
  const bars = values.map((v, i) =>
    `<rect x="${70+(i+0.19)*step}" y="${358-v*256}" width="${step*0.62}" height="${v*256}" rx="5" fill="${COLORS.fillLight}"/>`).join('');
  return `<g stroke="none"><g transform="${m}"><rect x="50" y="34" width="317" height="22" rx="8" fill="${COLORS.fillLight}"/><rect x="596" y="34" width="103" height="22" rx="8" fill="${COLORS.fillLight}"/>${bars}<path d="M56 358L704 358" stroke="${COLORS.ink}" stroke-width="${STROKE.main}"/></g></g>`;
};

/** SVG matrix that maps 2D interface pixels (u right, v down; `w` × `h` px) onto a 3D rectangle with corner `o`, right
 *  edge `u` and down edge `v` (kit vectors). Wrap the interface markup in <g transform={faceMatrix(...)}>. */
export const faceMatrix = (P: K.Projection, o: Point3, u: Point3, v: Point3, w: number, h: number) => {
  const [ox, oy] = K.iso(o, P);
  const [ux, uy] = K.iso(G.add3(o, u) as Point3, P);
  const [vx, vy] = K.iso(G.add3(o, v) as Point3, P);
  return `matrix(${((ux - ox) / w).toFixed(5)},${((uy - oy) / w).toFixed(5)},${((vx - ox) / h).toFixed(5)},${((vy - oy) / h).toFixed(5)},${ox.toFixed(3)},${oy.toFixed(3)})`;
};

/** A smartphone lying on a surface at z (screen up), long side along +y: body, back plate, frame band, glass, screen,
 *  earpiece and speaker grilles, front camera, side buttons, port and mics.
 *  Returns the screen rectangle (o, u, v) for faceMatrix / screenCorners. */
export const phone = (target: Assembly, origin: Point3, o: {w?: number; d?: number; lit?: 'screen' | 'button'; ui?: (screen: ScreenRect) => string} = {}) => {
  const {model:A,w,h:d,screen} = deviceSpace(target,origin,o.w,o.d,14,29);
  const x = 0, y = 0, z = 0;
  const T = 1.6;
  A.slab('phone.back', {x: x + 0.3, y: y + 0.3, w: w - 0.6, d: d - 0.6, r: 2.2}, z, 0.4, {tone: 'mid', ground: true, bevel: 0.2, shadow: 'hero'});
  A.slab('phone', {x, y, w, d, r: 2.4}, z + 0.4, T - 0.6, {tone: 'mid', bevel: 0.3});
  A.slab('phone.glass', {x: x + 0.2, y: y + 0.2, w: w - 0.4, d: d - 0.4, r: 2.2}, z + T - 0.2, 0.2, {tone: 'lo', bevel: 0.05});
  const sx = x + 0.9;
  const sy = y + 1.6;
  const sw = w - 1.8;
  const sd = d - 3.2;
  const rect = screen({o: [sx, sy, z + T + 0.06], u: [sw, 0, 0], v: [0, sd, 0]});
  A.slab('phone.screen', {x: sx, y: sy, w: sw, d: sd, r: 1.6}, z + T, 0.06, {tone: 'hi', bevel: 0, lit: o.lit === 'screen', over: o.ui ? o.ui(rect) : ''});
  // earpiece slot and front camera in the top bezel
  A.slab('phone.earpiece', {x: x + w / 2 - 2, y: y + 0.6, w: 4, d: 0.5, r: 0.25}, z + T, 0.06, {tone: 'lo', bevel: 0});
  A.cyl('phone.frontcam', x + w / 2 + 3, y + 0.85, 0.3, z + T, 0.06, {tone: 'lo', bevel: 0});
  // side buttons: power on +x, two volume keys on −x
  A.slab('phone.power', {x: x + w, y: y + 8, w: 0.35, d: 3.4, r: 0.15}, z + 0.6, 0.6, {tone: 'mid', bevel: 0.05, lit: o.lit === 'button'});
  for (const [i, by] of [6, 10].entries()) A.slab(`phone.volume${i}`, {x: x - 0.35, y: y + by, w: 0.35, d: 2.6, r: 0.15}, z + 0.6, 0.6, {tone: 'mid', bevel: 0.05});
  A.slab('phone.mute', {x: x - 0.35, y: y + 3.6, w: 0.35, d: 1.2, r: 0.15}, z + 0.6, 0.6, {tone: 'mid', bevel: 0.05});
  // bottom edge: port, speaker holes, mic holes (seated in the frame band)
  A.slab('phone.port', {x: x + w / 2 - 1.2, y: y + d - 0.1, w: 2.4, d: 0.15, r: 0.3}, z + 0.65, 0.5, {tone: 'lo', bevel: 0});
  // holes only on the straight part of the edge (beyond the corner radius they would float off the rounded frame)
  for (let i = 0; i < 6; i++) A.slab(`phone.speaker${i}`, {x: x + w / 2 + 1.6 + i * 0.55, y: y + d - 0.1, w: 0.35, d: 0.15, r: 0.15}, z + 0.75, 0.35, {tone: 'lo', bevel: 0});
  for (let i = 0; i < 6; i++) A.slab(`phone.mic${i}`, {x: x + w / 2 - 4.8 + i * 0.55, y: y + d - 0.1, w: 0.35, d: 0.15, r: 0.15}, z + 0.75, 0.35, {tone: 'lo', bevel: 0});
  for (const [i, sx] of [x + w / 2 - 2, x + w / 2 + 1.6].entries()) A.cyl(`phone.screw${i}`, sx, y + d + 0.02, 0.2, z + 0.85, 0.05, {tone: 'mid', bevel: 0});
  // SIM tray with its eject hole on the −x side, proximity and light sensors by the earpiece
  A.slab('phone.sim', {x: x - 0.12, y: y + 15, w: 0.12, d: 4.2, r: 0.1}, z + 0.65, 0.5, {tone: 'mid', bevel: 0});
  A.cyl('phone.simhole', x - 0.13, y + 15.6, 0.12, z + 0.8, 0.05, {tone: 'lo', bevel: 0});
  A.cyl('phone.proximity', x + w / 2 - 3.2, y + 0.85, 0.2, z + T, 0.05, {tone: 'lo', bevel: 0});
  A.cyl('phone.light', x + w / 2 - 3.9, y + 0.85, 0.2, z + T, 0.05, {tone: 'lo', bevel: 0});
  // antenna breaks in the frame band
  for (const [i, by] of [2.4, d - 2.4].entries()) A.slab(`phone.band${i}`, {x: x + w, y: y + by, w: 0.12, d: 0.4, r: 0}, z + 0.4, T - 0.6, {tone: 'lo', bevel: 0});
  // camera module on the back is under the phone (screen up): its bump is shown by a raised ring round the back plate edge
  A.slab('phone.bumper', {x: x - 0.1, y: y - 0.1, w: w + 0.2, d: d + 0.2, r: 2.5}, z + 0.4, 0.15, {tone: 'lo', bevel: 0});
  // a status bar and a home bar as raised hairlines on the screen (the interface lives in faceMatrix)
  A.slab('phone.homebar', {x: x + w / 2 - 2.6, y: y + d - 2.4, w: 5.2, d: 0.35, r: 0.17}, z + T + 0.06, 0.04, {tone: 'lo', bevel: 0});
  for (let i = 0; i < 3; i++) A.cyl(`phone.status${i}`, x + w - 2.4 + i * 0.6, y + 2.2, 0.18, z + T + 0.06, 0.04, {tone: 'lo', bevel: 0});
  return rect;
};

/** A desktop monitor on a stand, screen facing +y (towards the viewer's left-front): foot, column, hinge, housing,
 *  bezel, screen, buttons, vents and ports on the back, a cable. Returns the screen rectangle. */
export const monitor = (target: Assembly, origin: Point3, o: {w?: number; h?: number; lit?: 'screen' | 'power'; ui?: (screen: ScreenRect) => string} = {}) => {
  const {model:A,w,h,screen,point,k} = deviceSpace(target,origin,o.w,o.h,54,32);
  const x = 0, y = 0, z = 0;
  const cx = x + w / 2;
  const pivot = z + 10 + h / 2;
  // Surface marks belong to the part that carries them. Back-face culling
  // keeps recesses off the front of the display in an oblique projection.
  const rear = K.depthOf([0, -1, 0], target.P) > 1e-6;
  const backFace = (at: Point3, width: number, height: number, body: string) => {
    if (!rear) return '';
    const m = faceMatrix(target.P, point(at), [k*width, 0, 0], [0, 0, -k*height], width, height);
    return `<g stroke="none"><g transform="${m}">${body}</g></g>`;
  };
  const axisY = y - 5.45;
  const axis = G.frameAlong([cx, axisY, pivot], [1, 0, 0]);
  A.slab('monitor.foot', {x: cx - 11, y: y - 8, w: 22, d: 14, r: 3}, z, 1.4, {tone: 'mid', ground: true, bevel: 0.5, shadow: 'hero'});
  for (const [i, fx] of [cx - 9, cx + 9].entries()) A.cyl(`monitor.pad${i}`, fx, y - 2, 1, z + 1.4, 0.2, {tone: 'lo', bevel: 0});
  A.slab('monitor.collar', {x:cx-3.6,y:y-6.3,w:7.2,d:3.8,r:0.9},z+1.4,0.8,
    {tone:'mid',bevel:0.22,ground:false,halo:true,shadow:'part'});
  A.slab('monitor.column', {x: cx - 2.5, y: y - 6, w: 5, d: 2.4, r: 0.8}, z + 2.2, pivot - 1.38 - (z + 2.2), {tone: 'hi', bevel: 0.4});
  A.slab('monitor.clip', {x: cx - 1.4, y: y - 6.6, w: 2.8, d: 0.6, r: 0.3}, z + 6, 2, {tone: 'lo', bevel: 0.1});
  // Spindle in three sections. Two short journals run between the central
  // barrel on the column and the two bearing blocks on the VESA plate.
  A.turned('monitor.hinge', [[-2.55,1.19],[-2.36,1.38],[2.36,1.38],[2.55,1.19]], axis, {tone:'hi'});
  for (const sign of [-1, 1]) {
    const suffix = sign < 0 ? 'left' : 'right';
    const outer = G.frameAlong([cx, axisY, pivot], [sign, 0, 0]);
    A.turned('monitor.journal.' + suffix, [[2.55,0.93],[2.97,0.93]], outer, {tone:'hi'});
    A.slab('monitor.bracket.' + suffix, {x:cx+sign*3.59-0.62,y:y-4.05,w:1.24,d:0.45,r:0.1},
      pivot-2.05,4.1,{tone:'mid',bevel:0.08});
    A.turned('monitor.bearing.' + suffix, [[2.97,1.28],[3.09,1.4],[4.09,1.4],[4.21,1.28]], outer, {tone:'hi'});
    const cap = faceMatrix(target.P, point([cx+sign*4.55,axisY,pivot]), [0,k,0],[0,0,k],1,1);
    const socket = K.depthOf([sign,0,0],target.P)>1e-6
      ? `<g data-axle="${suffix}" stroke="none"><g transform="${cap}"><circle r="0.76" fill="${COLORS.inkSoft}"/><circle r="0.61" fill="${COLORS.fillMid}"/><path d="M-.39 0L-.195 -.338L.195 -.338L.39 0L.195 .338L-.195 .338Z" fill="${COLORS.ink}"/></g></g>`
      : '';
    A.turned('monitor.cap.' + suffix, [[4.21,1.05],[4.4,1.05],[4.55,0.91]], outer, {tone:'hi',over:socket});
  }
  const bz = z + 10;
  A.slab('monitor.housing', {x: x + 1, y: y - 3.4, w: w - 2, d: 3, r: 1.6}, bz + 1, h - 2, {tone: 'mid', bevel: 0.6});
  A.slab('monitor.bezel', {x, y: y - 0.4, w, d: 0.9, r: 1}, bz, h, {tone: 'lo', bevel: 0.3});
  const rect = screen({o: [x + 1.2, y + 0.56, bz + 2.6 + h - 3.8], u: [w - 2.4, 0, 0], v: [0, 0, -(h - 3.8)]});
  A.slab('monitor.screen', {x: x + 1.2, y: y + 0.5, w: w - 2.4, d: 0.06, r: 0.4}, bz + 2.6, h - 3.8, {tone: 'hi', bevel: 0, lit: o.lit === 'screen', over: o.ui ? o.ui(rect) : ''});
  // Front-facing inset and the power lamp stay attached to the chin in every projection.
  const inset = faceMatrix(target.P,point([x+1,y+0.56,bz+2.2]),[k*(w-2),0,0],[0,0,-1.6*k],w-2,1.6);
  const control = `<g transform="${inset}" stroke="none"><rect x="1" y="0.22" width="${w-4}" height="0.22" fill="${COLORS.inkSoft}"/><rect x="${w-8}" y="0.73" width="3.3" height="0.52" rx="0.25" fill="${COLORS.ink}"/><rect x="${w-7.7}" y="0.84" width="1.85" height="0.26" rx="0.13" fill="${COLORS.fillLight}"/></g>`;
  A.slab('monitor.chin', {x: x + 1, y: y + 0.5, w: w - 2, d: 0.06, r: 0.2}, bz + 0.6, 1.6, {tone: 'mid', bevel: 0, over:control});
  // power and menu buttons under the chin, a status light
  for (let i = 0; i < 4; i++) A.cyl(`monitor.button${i}`, x + w - 4 - i * 2.4, y + 0.1, 0.5, bz - 0.3, 0.3, {tone: 'mid', bevel: 0.05, lit: o.lit === 'power' && i === 0});
  A.cyl('monitor.led', x + w - 14, y + 0.2, 0.25, bz - 0.2, 0.2, {tone: 'hi', bevel: 0});
  // A row of louvres and four illustrative sockets. The light lower lip and
  // inset dark cavity are projected onto the actual rear face of each rim.
  for (let i = 0; i < 16; i++) {
    const left = x + (w - 37.2) / 2 + i * 2.4;
    // Subpixel contact with the housing may escape the overlap sampler.
    // Sort the entire coplanar row at its centre in a rear view.
    const bias = rear ? K.depthOf([k * (cx - left - 0.6), 0, 0], target.P) : 0;
    const vent = backFace([left,y-3.52,bz+h-2.6],1.2,3.4,
      `<rect data-louvre="${i}" x=".18" y=".14" width=".84" height="3.1" rx=".36" fill="${COLORS.inkSoft}"/><rect x=".28" y=".18" width=".64" height="2.64" rx=".28" fill="${COLORS.ink}"/>`);
    A.slab(`monitor.vent${i}`, {x:left,y:y-3.52,w:1.2,d:0.12,r:0.1}, bz+h-6,3.4,{tone:'lo',bevel:0,bias,over:vent});
  }
  for (let i = 0; i < 4; i++) {
    const left = x+9.6+i*3.6;
    const opening = i < 2
      ? `<path d="M.23 .22H2.57V.88L2.19 1.24H.61L.23 .88Z" fill="${COLORS.ink}"/>`
      : `<rect x=".22" y=".22" width="2.36" height="1.02" rx=".16" fill="${COLORS.ink}"/>`;
    const port = backFace([left,y-3.69,bz+5.5],2.8,1.5,
      `<g data-receptacle="${i}">${opening}<rect x=".56" y=".52" width="1.68" height=".27" rx=".07" fill="${COLORS.fillMid}"/></g>`);
    A.slab(`monitor.port${i}`, {x:left,y:y-3.69,w:2.8,d:0.29,r:0.15},bz+4,1.5,{tone:'mid',bevel:0.07,over:port});
  }
  A.slab('monitor.vesa', {x: cx - 5, y: y - 3.6, w: 10, d: 0.2, r: 0.4}, bz + h / 2 - 5, 10, {tone: 'mid', bevel: 0.05});
  for (const [i, [vx, vz]] of [
    [cx - 3.5, bz + h / 2 - 3.5],
    [cx + 3.5, bz + h / 2 - 3.5],
    [cx - 3.5, bz + h / 2 + 3.5],
    [cx + 3.5, bz + h / 2 + 3.5],
  ].entries()) {
    const socket = backFace([vx,y-4.02,vz],1,1,
      `<circle r=".46" fill="${COLORS.inkSoft}"/><path data-drive="${i}" d="M-.11 -.36H.11V-.11H.36V.11H.11V.36H-.11V.11H-.36V-.11H-.11Z" fill="${COLORS.fillLight}"/>`);
    A.turned(`monitor.screw${i}`, [[0,0.8],[0.12,0.8],[0.12,0.66],[0.32,0.66],[0.42,0.55]],
      G.frameAlong([vx,y-3.6,vz],[0,-1,0]), {tone:'hi', over:socket});
  }
  // the power cable from the back, down behind the column through its clip, out over the foot to the floor
  // it ends in a socket on the back of the foot: a cable led off to an undrawn floor ended in the air beside the
  // monitor (gate rounds 1–2 of the showcase)
  A.slab('monitor.socket', {x: cx - 1.4, y: y - 7.9, w: 2.8, d: 1.6, r: 0.4}, z + 1.4, 1, {tone: 'lo', bevel: 0.15, meta: {owner: 'monitor.foot'}});
  A.pipe('monitor.cable', [[cx + 4.5, y - 3.4, bz + 5], [cx + 4.5, y - 7.1, bz + 5], [cx, y - 7.1, bz - 2], [cx, y - 7.1, z + 2.4]], 0.5, {bend: 2.2, limp: true, maxLength: 5, meta: {touch: ['monitor.clip', 'monitor.foot']}});
  // short chunks: a long chunk beside the column is in front of it at one end and behind at the other (no paint order)

  return rect;
};

/** Screen corners as kit points (top-left, top-right, bottom-right, bottom-left) for pinning a frontal panel. */
export const screenCorners = (s: {o: Point3; u: Point3; v: Point3}): Point3[] => [s.o, G.add3(s.o, s.u), G.add3(G.add3(s.o, s.u), s.v), G.add3(s.o, s.v)] as Point3[];
