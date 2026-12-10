import {SvgLabel} from '../components/SvgCopy';
import {Kit} from '../lib/anatomy';
import {K, type Point3} from '../lib/assembly';
import {COLORS as C} from '../theme/tokens';
import {FE_MATERIAL_CSS} from '../theme/fe-materials';
import {DIE, VRAM, PROJ, foundersAssembly, coverPart, platedPad, pcbPadFace} from '../samples/gpu-fe/Founders.parts';
import {fit, facetPose} from '../samples/gpu-event/GpuEventVisual';
import {LP} from '../samples/gpu-event/GpuBench.parts';
import {focus, track, tilt, lightAt} from '../samples/gpu-event/GpuEventStory';
import {tint} from '../samples/gpu-feature/FrameWorld';
import type {ExplorerModel} from './Explorer';

const card = foundersAssembly();
const pads = pcbPadFace();
const cover = (p: number) => card.svg({cover:p*.87},{hide:n=>!coverPart(n)});
const moved = (p: number) => card.svg({cooler:p*.64},{hide:n=>coverPart(n)||platedPad(n)});
const bare = card.svg({},{hide:n=>coverPart(n)||platedPad(n)||/founders\.(?:vapor|thermal|sink|fan-)/.test(n)});
const bounds: Point3[] = [[-4,0,0],[175,0,0],[-4,79,0],[175,79,0],[0,0,30],[175,79,30]];
const posed = fit(PROJ,bounds,[326,231],[431,200]);
const onBoard = fit(PROJ,bounds,[318,252],[475,260]);

type P = [number,number];

function Plate({label, children}: {label: string; children: React.ReactNode}) {
  return <svg viewBox="0 0 640 390" role="img" aria-label={label}>{children}</svg>;
}
function Label({at, to, copy}: {at: P; to: P; copy: string}) {
  return <g fontSize="23" fontWeight="680" fill={C.ink}>
    <path d={K.pathOf([at,[to[0],to[1]+13]])} fill="none" stroke={C.inkSoft} strokeWidth="2"/>
    <circle cx={at[0]} cy={at[1]} r="6" fill={C.accent} stroke={C.fillLight} strokeWidth="2"/>
    <SvgLabel purpose="callout" x={to[0]} y={to[1]} textAnchor="middle">{copy}</SvgLabel>
  </g>;
}
function Case({open}: {open: boolean}) {
  return <Plate label={open ? 'Кожух и радиатор подняты, открыт кристалл и видна видеопамять' : 'Видеокарта с установленным кожухом'}>
    <ellipse cx="327" cy="320" rx="211" ry="15" fill={C.fillDark}/>
    <g data-cover={open?'raised':'seated'}>
      <Kit transform={posed.tr} svg={moved(open?1:0)}/>
      <Kit transform={posed.tr} svg={cover(open?1:0)}/>
      <Kit transform={posed.tr} svg={pads}/>
    </g>
    {open && <>
      <Label at={posed.f(DIE)} to={[177,344]} copy="Кристалл GPU"/>
      <Label at={posed.f(VRAM)} to={[455,344]} copy="Видеопамять"/>
    </>}
  </Plate>;
}
const route = ([[58,77,5.4],[67,66,5.45],[66,57,6.6],DIE] as Point3[]).map(onBoard.f);
const routeDistance = route.slice(1).map(([x,y],i)=>Math.hypot(x-route[i][0],y-route[i][1]));
const total = routeDistance.reduce((sum,d)=>sum+d,0);
function along(progress: number): P {
  let rem = progress*total;
  for (const [i,len] of routeDistance.entries()) {
    if (rem <= len) {
      const t = rem/len;
      return [route[i][0]+(route[i+1][0]-route[i][0])*t,route[i][1]+(route[i+1][1]-route[i][1])*t];
    }
    rem -= len;
  }
  return route[route.length-1];
}
function Path({progress}: {progress: number}) {
  const pulse = along(progress);
  const phase = progress === 0 ? 'Путь начинается у PCIe' : progress === 1 ? 'Отмечен кристалл GPU' : 'Условный пакет движется к кристаллу';
  return <Plate label={phase}>
    <SvgLabel purpose="ui-label" x="32" y="46" fontSize="23" fontWeight="680" fill={C.inkSoft}>PCIe → кристалл</SvgLabel>
    <Kit transform={onBoard.tr} svg={bare}/>
    <Kit transform={onBoard.tr} svg={pads}/>
    <path d={K.pathOf(route)} fill="none" stroke={C.fillLight} strokeWidth="9" strokeLinejoin="round"/>
    <path d={K.pathOf(route)} fill="none" stroke={C.inkSoft} strokeWidth="3" strokeDasharray="4 5"/>
    <Label at={route[0]} to={[123,351]} copy="PCIe"/>
    <Label at={route[route.length-1]} to={[476,339]} copy="Кристалл GPU"/>
    <circle data-signal="" cx={pulse[0]} cy={pulse[1]} r={progress===1?10:7} fill={C.accent} stroke={C.fillLight} strokeWidth="2"/>
  </Plate>;
}

const optics = fit(LP,[[-77,-32,34],[97,60,78],[-77,60,74],[97,-32,36]],[167,172],[268,174]);
function Light({step}: {step: number}) {
  // Nine fixed samples from the same world patch as the animated original.
  const t = 27.28 + (31.05-27.28)*step/6;
  const lit = lightAt(t);
  const facet = facetPose(tilt(t)).top.map(optics.f);
  return <Plate label="Угол грани слева и те же девять пикселей справа">
    <SvgLabel purpose="ui-label" x="45" y="68" fontSize="23" fontWeight="680" fill={C.ink}>Грань и свет</SvgLabel>
    <SvgLabel purpose="ui-label" x="386" y="68" fontSize="23" fontWeight="680" fill={C.ink}>Те же пиксели</SvgLabel>
    <path d="M37 110l115 55m-98-44 98 55m-116-44 116 55" stroke={C.inkSoft} strokeWidth="2.5" strokeDasharray="5 6" fill="none"/>
    <path d={K.pathOf(facet,true)} fill={tint(C.inkSoft,track[4].color,lit)} stroke={C.ink} strokeWidth="3"/>
    <path d="M287 186h58m-15-10 15 10-15 10" stroke={C.inkSoft} strokeWidth="3" fill="none"/>
    {track.map(c=><rect data-world-cell={c.i} key={c.i} x={397+(c.col-focus.col)*58} y={109+(c.row-focus.row)*58}
      rx="3" width="56" height="56" fill={tint(C.inkSoft,c.color,lit)} stroke={C.inkSoft} strokeWidth="1.5"/>)}
  </Plate>;
}
export function gpuExplorer(): ExplorerModel {
  return {
    title:'Как работает видеокарта?',
    introduction:'Начни с любого раздела: открой кожух, проследи за данными или поверни грань к свету.',
    modelCss:FE_MATERIAL_CSS,
    parts:[
      {
        id:'cover',title:'Кожух',question:'Что скрыто под кожухом?',prompt:'Подними кожух и радиатор, затем верни их на место.',
        kind:'choices',
        stops:[
          {label:'Закрыть',preview:<Case open={false}/>,caption:'Кожух и радиатор закрывают плату.'},
          {label:'Открыть',preview:<Case open/>,caption:'Стали видны кристалл GPU и микросхемы видеопамяти.'},
        ],
        limit:'Это разбор модели, а не инструкция по разборке устройства.',
      },
      {
        id:'data',title:'Данные',question:'Откуда в GPU приходят данные?',prompt:'Отправь пакет и проследи за ним до кристалла.',
        kind:'demonstration',action:'Отправить данные',
        stops:[0,.21,.43,.65,.82,1].map(progress=>({
          preview:<Path progress={progress}/>,caption:progress===0?'Начальная точка: контакты PCIe.':progress===1?
            'Пакет дошёл до кристалла GPU.':'Пакет движется по условному пути к кристаллу.',
        })),
        limit:'Линия объясняет передачу, а не показывает фактические дорожки печатной платы.',
      },
      {
        id:'light',title:'Свет',question:'Почему пиксели меняют оттенок?',prompt:'Поверни грань к свету и следи за теми же девятью пикселями.',
        kind:'range',action:'Поворот грани',
        stops:Array.from({length:7},(_,step)=>({
          preview:<Light step={step}/>,caption:step===0?'Грань отвернута от света. Пиксели темнее.':
            'Грань повернулась к свету. Оттенки меняются, координаты остаются прежними.',
        })),
        limit:'Здесь меняется освещение виртуальной грани, не яркость монитора.',
      },
    ],
  };
}
