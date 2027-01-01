import {SAFE} from '../../../theme/layout';
import {COLORS} from '../../../theme/tokens';
import type {MotionSpec} from '../../../lib/motion';
import {buildAttentionBridge, SCENE05_DURATION_FRAMES} from '../scene05Attention.parts';

export const safeFrame = {x0: SAFE.left, x1: 1080 - SAFE.right, y0: SAFE.top, y1: 1920 - SAFE.bottom};
export const centerX = (safeFrame.x0 + safeFrame.x1) / 2;
export const captionY = [1360, 1432];
export const attentionCopy = [
  {from: 0, lines: ['Слово «глаза»', 'ищет связи']},
  {from: 96, lines: ['Выше столбик —', 'сильнее связь']},
  {from: 192, lines: ['Главные связи', '«кот» и «закрывает»']},
];
export const weightY = (y: number, i: number) => y - (i % 2 === 0 ? 56 : 24);
export const wordY = (y: number, i: number) => y + 53 + (i % 2) * 40;
export const numberStyle = {fontSize: 34, fill: COLORS.ink};

function fitTransform(bounds: [number, number, number, number], targetW = 804, targetH = 650, cy = 834) {
  const [minX, minY, maxX, maxY] = bounds;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const s = Math.min(targetW / bw, targetH / bh, 1.32);
  const cx = (minX + maxX) / 2;
  const mY = (minY + maxY) / 2;
  const tx = centerX - cx * s;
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
      const baseline=weightY(cy,i);
      return {name:'weight-'+i,x:cx-42,y:baseline-36,w:84,h:42,opacity:1};
    });
    const bottom = fit.toScreen([0,build.anchorsScreen.plinthBottomY])[1];
    build.anchorsScreen.towersBase.forEach((point,i)=>{
      const w = [158,90,160,126,36][i];
      plates.push({name:'word-'+i,x:fit.toScreen(point)[0]-w/2,y:wordY(bottom,i)-33,w,h:42,opacity:1});
    });
    plates.push({name:'heading',x:72,y:257,w:828,h:172,opacity:1});
    plates.push({name:'caption',x:centerX-403,y:captionY[0]-66,w:806,h:captionY[1]-captionY[0]+86,opacity:1});
    plates.push({name:'query',x:x-66,y:y-78,w:132,h:46,opacity:1});
    return {assembly: build.assembly, unit: 10, cam: {focus:[0,0], zoom:1},
      rect: safeFrame, plates, keep:[], arrows:[], extra:[]};
  },
}];
