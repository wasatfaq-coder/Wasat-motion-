import {QUIET_CELLS,DX,DY,FOCUS,inside,MOUNTAIN,patchCell,patchCenter,panTransform} from './FrameWorld';
import {cue,clamp} from './FrameArt';

export const MUTE_SECONDS=49;
export const SINGLE=FOCUS[0];
export const PIXELS=QUIET_CELLS.filter(c=>patchCell(c.col,c.row,SINGLE));
const [x,y]=patchCenter(SINGLE);
export const TARGET={x:SINGLE.col*DX,y:SINGLE.row*DY,w:SINGLE.n*DX,h:SINGLE.n*DY,cx:x,cy:y};
export const TRIANGLE=MOUNTAIN[3];
export const MUTE_BEATS=[
 {id:'hook',at:0,tag:'КАК ВИДЕОКАРТА РИСУЕТ КАДР',title:'Откуда цвет у горы?',detail:'Проследим один участок'},
 {id:'command',at:4,tag:'ОТКУДА БЕРЁТСЯ ЗАДАЧА',title:'Процессор даёт команду',detail:'Видеокарте нужно нарисовать сцену'},
 {id:'memory',at:9.1,tag:'ЧТО НУЖНО ДЛЯ РИСУНКА',title:'Чип читает видеопамять',detail:'Форма горы и рисунок её поверхности'},
 {id:'select',at:14.5,tag:'ШАГ 1 / ПИКСЕЛИ',title:'Треугольник накрывает клетки',detail:'В рамке — клетки, которые нужно закрасить'},
 {id:'shade',at:21,tag:'ШАГ 2 / ЦВЕТ',title:'Свет меняет их цвет',detail:'Чип рассчитывает яркость тех же клеток'},
 {id:'parallel',at:27.8,tag:'ШАГ 2 / ЦВЕТ',title:'Чип считает много пикселей сразу',detail:'Наш участок готов. Рядом обрабатываются другие'},
 {id:'buffer',at:33.4,tag:'ШАГ 3 / КАДР',title:'Цвета собираются в кадр',detail:'Пиксели встают на свои места в буфере'},
 {id:'output',at:40,tag:'РЕЗУЛЬТАТ / ЭКРАН',title:'Готовый кадр на экране',detail:'Те же пиксели из буфера идут на экран'},
 {id:'next',at:46,tag:'СЛЕДУЮЩИЙ КАДР',title:'Камера смещается',detail:'Цвета пикселей рассчитываются заново'},
] as const;
export type MuteBeat=(typeof MUTE_BEATS)[number];

const mix=(a:number,b:number,q:number)=>a+(b-a)*q;
export const viewState=(seconds:number)=>{
  const t=clamp(seconds/MUTE_SECONDS)*MUTE_SECONDS;
  const full=.934;
  const reveal=cue(t,1.10,3.54);
  const close=cue(t,14.55,17.92);
  const out=cue(t,34.2,38.85);
  const teaching=t>=14.5&&t<40;
  const zoom=teaching?mix(mix(full,3.47,close),full,out):t<4?mix(full,1.17,reveal):full;
  const flex=teaching?close*(1-out): t<4?reveal*.45:0;
  const fx=mix(500,TARGET.cx,flex);
  const fy=mix(320,TARGET.cy,flex);
  const pan=cue(t,46.2,48.2);
  return {x:540-zoom*fx,y:995-zoom*fy,zoom,pan,teaching};
};
export const patchProjection=(t:number)=>{
  const v=viewState(t),pan=panTransform(v.pan);
  return {x:v.x+v.zoom*(pan.x+TARGET.x*pan.s),y:v.y+v.zoom*(pan.y+TARGET.y*pan.s),
    w:v.zoom*TARGET.w*pan.s,h:v.zoom*TARGET.h*pan.s};
};

export const rasterCell=(col:number,row:number)=>inside((col+.5)*DX,(row+.5)*DY,TRIANGLE.p);
export const isOurCell=(col:number,row:number)=>patchCell(col,row,SINGLE);
