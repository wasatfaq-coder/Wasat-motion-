import {COLORS} from '../../theme/tokens';
import {QUIET_CELLS,FOCUS,patchCell,inside,MOUNTAIN} from '../gpu-feature/FrameWorld';

export const EVENT_SECONDS=51;
export type Segment='hook'|'board'|'case'|'geometry'|'light'|'parallel'|'buffer'|'next';
export const SEGMENTS:ReadonlyArray<{id:Segment;at:number;label:string}>=[
  {id:'hook',at:0,label:'ОДИН КАДР'},
  {id:'board',at:4.2,label:'КОМАНДА'},
  {id:'case',at:9.1,label:'ВНУТРИ ВИДЕОКАРТЫ'},
  {id:'geometry',at:16.5,label:'ФОРМА → ПИКСЕЛИ'},
  {id:'light',at:26,label:'ЦВЕТ → СВЕТ'},
  {id:'parallel',at:34.1,label:'МНОГО ПИКСЕЛЕЙ СРАЗУ'},
  {id:'buffer',at:40.6,label:'БУФЕР → ЭКРАН'},
  {id:'next',at:47.7,label:'СЛЕДУЮЩИЙ КАДР'},
];
export const CUES:ReadonlyArray<{at:number;words:string[];focus:number;event:string}>= [
  {at:0,words:['Кто выбрал','цвет этих пикселей?'],focus:1,event:'кадр распадается на ячейки'},
  {at:2.4,words:['Проследим','один участок'],focus:1,event:'ячейки сходятся в один выделенный участок'},
  {at:4.2,words:['Процессор','даёт команду'],focus:0,event:'сигнал выходит из процессора на плату'},
  {at:6.9,words:['Команда дошла','до слота PCIe'],focus:1,event:'контакты принимают сигнал'},
  {at:9.1,words:['Откроем','видеокарту'],focus:1,event:'кожух поднимается, открывая теплоотвод'},
  {at:11.4,words:['Под радиатором','графический чип'],focus:1,event:'разрез показывает кристалл под охладителем'},
  {at:13.9,words:['Из памяти:','форма и текстура'],focus:0,event:'два разных пакета доходят до кристалла по очереди'},
  {at:16.5,words:['Форма горы —','из треугольников'],focus:1,event:'из сцены остаётся одна грань'},
  {at:20.0,words:['Грань накрывает','часть сетки'],focus:0,event:'треугольник занимает своё место на сетке'},
  {at:23.0,words:['Вот какие клетки','нужно закрасить'],focus:0,event:'центр каждой крытой клетки фиксирует её выбор'},
  {at:26.0,words:['Одна и та же грань,','разный свет'],focus:1,event:'виртуальная грань поворачивается к свету'},
  {at:30.3,words:['Чип вычисляет','новый оттенок'],focus:1,event:'тон грани и ячеек меняется от одной величины'},
  {at:34.1,words:['Соседние участки','считаются вместе'],focus:0,event:'по нескольким участкам происходят изменения одновременно'},
  {at:37.5,words:['Наш участок','уже готов'],focus:0,event:'следующие ячейки получают свои оттенки'},
  {at:40.6,words:['Цвета записаны','в буфер кадра'],focus:1,event:'готовые ячейки заполняют прямоугольный кадр'},
  {at:44.0,words:['Экран показывает','тот же кадр'],focus:0,event:'раскрывается корпус дисплея с тем же кадром'},
  {at:47.7,words:['Камера сдвинулась —','нужен новый кадр'],focus:1,event:'меняется изображение в том же окне'},
  {at:49.4,words:['Выбрать клетки.','Посчитать цвет.','Собрать кадр.'],focus:1,event:'финал отвечает на исходный вопрос'},
];
export const clamp01=(x:number)=>Math.max(0,Math.min(1,x));
export const mix=(a:number,b:number,q:number)=>a+(b-a)*q;
export const tween=(t:number,a:number,b:number)=>{
  const p=clamp01((t-a)/(b-a));return p*p*(3-2*p);
};
export const focus=FOCUS[0];
export const face=MOUNTAIN[3];
export const track=QUIET_CELLS.filter(c=>patchCell(c.col,c.row,focus));
export const STAGE_GRID=QUIET_CELLS.filter(c=>c.col>=10&&c.col<28&&c.row>=3&&c.row<16);
export const isCovered=(x:number,y:number)=>inside(x,y,face.p);
export const viewAt=(t:number)=> [...SEGMENTS].reverse().find(s=>s.at<=t)??SEGMENTS[0];
export const cueAt=(t:number)=> [...CUES].reverse().find(s=>s.at<=t)??CUES[0];
export const tilt=(t:number)=>mix(-.58,.42,tween(t,27.28,31.05));
const lambert=(a:number)=>Math.max(0,.82*Math.sin(a)+.572*Math.cos(a));
export const lightAt=(t:number)=>clamp01(lambert(tilt(t))/.86);
export const targetColor=track[4]?.color??COLORS.fillDark;
