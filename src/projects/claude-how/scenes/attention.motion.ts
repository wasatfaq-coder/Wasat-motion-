import type {MotionSpec} from '../../../lib/motion';
import {buildAttentionBridge, SCENE05_DURATION_FRAMES} from '../scene05Attention.parts';

function fitTransform(bounds: [number, number, number, number], targetW = 940, targetH = 680, cy = 960) {
  const [minX, minY, maxX, maxY] = bounds;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const s = Math.min(targetW / bw, targetH / bh, 1.32);
  const cx = (minX + maxX) / 2;
  const mY = (minY + maxY) / 2;
  const tx = 540 - cx * s;
  const ty = cy - mY * s;
  return {
    transform: `translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(4)})`,
    toScreen: ([px, py]: [number, number]): [number, number] => [px * s + tx, py * s + ty],
  };
}

export function projectAttention(frame: number) {
  const build = buildAttentionBridge(frame);
  return {build, fit: fitTransform(build.bounds)};
}

export const MOTION: MotionSpec[] = [{
  id: 'scene-05', fps: 60, frames: SCENE05_DURATION_FRAMES, loop: false,
  pose(frame) {
    const {build,fit} = projectAttention(frame);
    const [x,y] = fit.toScreen(build.anchorsScreen.queryBadge);
    const plates = build.anchorsScreen.towersTop.map((point,i) => {
      const [cx,cy] = fit.toScreen(point);
      const baseline=cy-(i%2===0?48:18);
      return {name:'weight-'+i,x:cx-38,y:baseline-32,w:76,h:38,opacity:1};
    });
    plates.push({name:'query',x:x-66,y:y-78,w:132,h:46,opacity:1});
    return {assembly: build.assembly, unit: 10, cam: {focus:[0,0], zoom:1},
      rect: {x0:54,x1:1026,y0:366,y1:1500}, plates, keep:[], arrows:[], extra:[]};
  },
}];
