import {useCurrentFrame} from 'remotion';
import {useId, type ReactNode} from 'react';
import {RouteStory} from '../AnatomyExplanationProductionSample';
import {AnatomyMemoryStreet} from '../../components/AnatomyMemoryStreet';
import {memoryWalkAt} from '../../lib/anatomy-memory-walk';
import {SvgLabel} from '../../components/SvgCopy';
import {COLORS as C} from '../../theme/tokens';
import {SHADE as S} from '../../theme/anatomy';
import {StudyFrame} from './StudyFrame';
import {timePose, type TimePose} from './TimeScore';

const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const edge={stroke:C.ink,strokeWidth:3.6,strokeLinejoin:'round',strokeLinecap:'round'} as const;
function Mark({x,y,size=36,children,color=C.ink as string}:{x:number;y:number;size?:number;children:ReactNode;color?:string}){
  return <SvgLabel purpose="object-marking" textAnchor="middle" x={x} y={y} fontSize={size}
    fontWeight="680" fill={color} stroke="none">{children}</SvgLabel>;
}
function Shade({x,y,r}:{x:number;y:number;r:number}){
  return <g stroke="none" fill={S.s0}>
    <ellipse cx={x} cy={y} rx={r} ry="24" opacity=".17"/>
    <ellipse cx={x} cy={y-3} rx={r*.86} ry="14" opacity=".24"/>
  </g>;
}

// One shutter and one tray. The opening is clipped to the jambs even while
// winding up. The tray comes through the open hatch, never through the door.
function Window({open,serve}:{open:number;serve:number}){
  const id='hatch'+useId().replace(/[^a-zA-Z0-9]/g,'');
  return <g {...edge}>
    <defs><clipPath id={id}><rect x="17" y="34" width="157" height="103"/></clipPath></defs>
    <path d="M6 17H185V149H6Z" fill={S.s2}/>
    <rect x="17" y="34" width="157" height="103" fill={C.plateDark}/>
    <g clipPath={`url(#${id})`}>
      <path d="M19 93H171M20 53H173" stroke={S.s1}/>
      <g transform={`translate(0 ${-102*open})`}>
        <rect x="14" y="30" width="164" height="107" fill={S.s3}/>
        {range(7).map(i=><path key={i} d={`M18 ${46+13*i}h156`} stroke={S.s0} strokeWidth="2.5"/>)}
        <path d="M75 112h41v9H75z" fill={S.lo}/>
      </g>
    </g>
    <path d="M5 8H185l5 23H0Z" fill={S.top}/>
    {range(5).map(i=><path key={i} d={`M${8+i*37} 10v19`} stroke={S.s1}/>)}
    <rect x="0" y="136" width="190" height="15" rx="3" fill={S.s1}/>
    {serve>0&&<g opacity={Math.min(1,serve*5)} transform={`translate(95 ${101+33*serve}) scale(${.65+.35*serve})`}>
      <path d="M-67 -15H67L82 0L77 10H-77L-82 0Z" fill={S.lo}/>
      {[-43,0,43].map(x=><g key={x} transform={`translate(${x} -7)`}>
        <path d="M-19 4Q-24 -9 -12 -36Q-5 -54 8 -48Q24 -43 18 -4L14 4Z" fill={S.s1}/>
        <path d="M-9 -30l14 -4M-11 -18l16 -5" stroke={S.top} strokeWidth="5"/>
      </g>)}
      <path d="M-77 0H77"/>
    </g>}
  </g>;
}
function Film({p}:{p:TimePose}){
  return <StudyFrame title={p.local<3.6?'Что осталось в памяти?':'Похожие дни сливаются?'} label="ДВЕ ПРОГУЛКИ"
    note={p.local<3.6?'На обеих лентах по шесть секунд.':'В памяти рутина порой кажется короче.'}>
    {p.strips.map((slide,i)=><g key={i} transform={`translate(${86+(1-slide)*(i?28:-20)} ${568+i*417})`} opacity={i?slide:1}>
      <Shade x={394} y={307} r={380}/>
      <rect x="0" y="0" width="790" height="300" fill={C.plateDark} rx="14" {...edge}/>
      {[13,266].map(y=>range(21).map(j=><rect key={y+j} x={17+36.7*j} y={y} width="21" height="18" rx="4" fill={C.bg}/>))}
      {range(3).map(j=>{
        const focus=i===1&&j===1;
        return <g key={j} transform={`translate(${16+256*j+(i===0?(1-j)*219*p.stack:0)} 44)`}>
          <rect width="244" height="210" rx="6" fill={S.top} stroke={focus&&p.mark>.2?C.accent:C.ink} strokeWidth="7"/>
          <g transform="translate(26 23)"><Window open={focus?p.hatch:0} serve={focus?p.tray:0}/></g>
        </g>;
      })}
      <Mark x={395} y={365} size={38}>{i===0?'Первая прогулка · 6 с':'Вторая прогулка · 6 с'}</Mark>
      {i===1&&<path d="M298 222Q384 242 479 218" stroke={C.accent} strokeWidth="9" strokeLinecap="round" fill="none"
        pathLength="1" strokeDasharray="1" strokeDashoffset={1-p.mark}/>}
    </g>)}
  </StudyFrame>;
}
function Rings({n,width}:{n:number;width:number}){
  return <g {...edge}>{range(n).map(i=><g key={i} transform={`translate(${(i+.5)*width/n} 0)`}>
    <ellipse cy="28" rx="11" ry="9" fill={C.ink}/>
    <path d="M0 26V-8Q-4 -28 -15 -10V4" stroke={C.ink} strokeWidth="11" fill="none"/>
    <path d="M0 25V-8Q-4 -28 -15 -10" stroke={S.s2} strokeWidth="5" fill="none"/>
  </g>)}</g>;
}
function Calendar({p}:{p:TimePose}){
  // The leaf rotates about the binding, so the bottom edge follows the fold.
  const height=Math.cos(Math.PI*p.turn);
  return <StudyFrame title={p.local<2.8?'А с возрастом?':'Один год, разный возраст'} label="ВОЗРАСТ И ВРЕМЯ"
    note={p.local<2.8?'Годы правда летят быстрее?':'Как быстро он прошёл для каждого?'}>
    <g transform={`translate(205 ${747+90*(1-p.calendar)})`} {...edge}>
      <Shade x={287} y={485} r={289}/>
      {[22,11,0].map(y=><rect key={y} y={y} width="556" height="452" rx="19" fill={y?S.s2:S.top}/>)}
      <path d="M0 93H556" stroke={S.s0}/>
      <Mark x={278} y={72} size={35}>ДЕКАБРЬ</Mark>
      <Mark x={278} y={356} size={268}>31</Mark>
      {height>.01&&<g transform={`scale(1 ${height})`}>
        <rect width="556" height="452" rx="18" fill={S.top}/>
        <Mark x={278} y={72} size={35}>ЯНВАРЬ</Mark>
        <path d="M0 93H556" stroke={S.s0}/>
        <Mark x={278} y={356} size={268}>1</Mark>
      </g>}
      {height<0&&<path d={`M0 0L20 ${158*height}H536L556 0Z`} fill={S.s2} opacity={1-Math.pow(p.turn,7)}/>}
      <Rings n={8} width={556}/>
    </g>
    {p.compare.map((v,i)=><g key={i} opacity={v} transform={`translate(${i?691:272} ${1362+(1-v)*48})`}>
      <path d={`M0 -43v-60l${i?-55:55} -76`} fill="none" {...edge}/>
      <circle cx={i?-55:55} cy="-179" r="10" fill={C.accent}/>
      <Mark x={0} y={0} size={48}>{i?'80 лет':'16 лет'}</Mark>
    </g>)}
    <path d="M377 1347H587" stroke={C.accent} strokeWidth="6" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1-p.ageLine}/>
    <g opacity={Math.min(1,p.ageLine*4)}><Mark x={482} y={1441} size={37} color={C.inkSoft}>Возраст участников</Mark></g>
  </StudyFrame>;
}
function Survey({p}:{p:TimePose}){
  const long=p.surveyPeriod==='decade';
  return <StudyFrame title={long?'Для старших чуть быстрее':'Опросили 1 865 человек'} label="КАК ПРОШЛО ВРЕМЯ"
    note={long?'Так им вспоминались последние 10 лет.':'Оценки прошлого года почти совпали.'}>
    <g transform="translate(95 693)">
      <path d="M0 0H770" stroke={S.s1} strokeWidth="7" strokeLinecap="round"/>
      <path d="M0 0H770" stroke={C.accent} strokeWidth="8" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1-Math.min(1,p.local/2)}/>
      {[0,770].map((x,i)=><g key={i}>
        <circle cx={x} r="14" fill={i===0||p.local>=2?C.accent:S.top} {...edge}/>
        <Mark x={x+(i?-60:60)} y={-45} size={45}>{i?'80 лет':'16 лет'}</Mark>
      </g>)}
      <Mark x={385} y={-51} size={34} color={C.inkSoft}>Возраст</Mark>
    </g>
    {p.years.map((a,i)=>{
      const x=98+(i%5)*157, y=808+Math.floor(i/5)*236;
      return <g key={i} transform={`translate(${x} ${y+44*(1-a)})`} opacity={a}>
        <g {...edge}>
          <rect y="10" width="136" height="174" rx="9" fill={S.s1}/>
          <rect width="136" height="174" rx="9" fill={S.top}/>
          <path d="M0 48H136" stroke={S.s1}/>
          <Rings n={3} width={136}/>
        </g>
        <Mark x={68} y={143} size={78}>{i+1}</Mark>
      </g>;
    })}
    {!long&&<g transform={`translate(411 ${874+66*Math.min(1,p.local/2)})`}>
      <rect width="144" height="176" rx="12" fill={S.top} {...edge}/>
      <Rings n={3} width={144}/><Mark x={72} y={121} size={77}>1</Mark>
      <Mark x={72} y={280} size={45}>Прошлый год</Mark>
    </g>}
    <path d="M100 1295v30H861v-30" fill="none" stroke={C.accent} strokeWidth="7" strokeLinecap="round"
      pathLength="1" strokeDasharray="1" strokeDashoffset={1-p.span}/>
    <g opacity={Math.min(1,p.span*3)}><Mark x={480} y={1411} size={45}>Последние десять лет</Mark></g>
  </StudyFrame>;
}
function Clock({p,x}:{p:TimePose;x:number}){
  return <g transform={`translate(${x} 785)`} {...edge}>
    <Shade x={0} y={202} r={161}/>
    <circle cy="11" r="177" fill={S.s0}/>
    <circle r="177" fill={S.s3}/>
    <circle r="150" fill={S.top}/>
    {range(60).map(i=><path key={i} transform={`rotate(${i*6})`} d={i%5?'M0 -139v6':'M0 -139v16'} strokeWidth={i%5?2.3:5}/>)}
    <path transform={`rotate(${-60+p.hourAngle})`} d="M-9 12L-7 -74L0 -90L7 -74L9 12Z" fill={C.ink}/>
    <path transform={`rotate(${p.minuteAngle})`} d="M0 22V-116" stroke={C.accent} strokeWidth="10"/>
    <circle r="12" fill={S.top}/>
  </g>;
}
function Rush({p}:{p:TimePose}){
  return <StudyFrame title={p.local<3?'Когда дел слишком много':'В спешке время летит?'}
    note={p.local<3?'На часах прошло поровну.':'Так бывает в любом возрасте.'}
    label="ОЩУЩЕНИЕ ВРЕМЕНИ">
    {p.local>=3&&<Mark x={481} y={1450} size={39}>День может пролететь незаметно.</Mark>}
    <Clock x={270} p={p}/><Clock x={693} p={p}/>
    {[270,693].map((x,i)=><g key={x} transform={`translate(${x-175} 1044)`}>
      <g {...edge}>
        <rect y="12" width="350" height="336" rx="14" fill={S.s1}/>
        <rect width="350" height="336" rx="14" fill={S.top}/>
        <Rings n={6} width={350}/>
        {range(4).map(j=><path key={j} d={`M18 ${115+68*j}h314`} stroke={S.s1} strokeWidth="2"/>)}
      </g>
      {p.jobs.map((amount,j)=>{
        if(i===0&&j!==0)return null;
        return <g key={j} opacity={amount} transform={`translate(${24+28*(1-amount)} ${78+68*j})`}>
          <rect x="0" y="-16" width="32" height="32" rx="5" fill={S.s3} {...edge}/>
          <path d="M5 -1L14 10L32 -15" fill="none" stroke={C.accent} strokeWidth="7" strokeLinecap="round"
            pathLength="1" strokeDasharray="1" strokeDashoffset={1-amount}/>
          <Mark x={176} y={13} size={37}>{['Встреча','Письма','Звонок','Отчёт'][j]}</Mark>
        </g>;
      })}
    </g>)}
  </StudyFrame>;
}
function Diary({p}:{p:TimePose}){
  const clip='memory'+useId().replace(/[^a-zA-Z0-9]/g,'');
  const state=memoryWalkAt(604+Math.round(p.photo*92));
  return <StudyFrame title="Что запомнилось сегодня?" note="Вспомни одну деталь своего дня." label="ВЕЧЕРОМ">
    <g transform={`translate(134 ${595+48*(1-p.open)})`}>
      <Shade x={352} y={807} r={372}/>
      <g {...edge}>
        <rect x="-24" y="5" width="733" height="797" rx="25" fill={C.inkSoft}/>
        {[16,8,0].map(y=><rect key={y} x="10" y={y} width="678" height="756" rx="12" fill={y?S.s2:S.top}/>)}
        <path d="M70 0V755" stroke={S.s1}/>
        {range(12).map(i=><g key={i} transform={`translate(0 ${43+60*i})`}>
          <circle cx="40" r="10" fill={C.ink}/>
          <path d="M39 0H-16Q-42 0 -29 14" stroke={C.ink} fill="none" strokeWidth="14"/>
          <path d="M39 -1H-16Q-42 0 -29 14" stroke={S.s1} fill="none" strokeWidth="7"/>
        </g>)}
        {[605,673,730].map(y=><path key={y} d={`M105 ${y}H645`} stroke={S.s1} strokeWidth="2.4"/>)}
      </g>
      <g transform={`translate(102 ${42+(1-p.photo)*65}) rotate(${-2+6*(1-p.photo)} 266 266)`} opacity={p.photo}>
        <rect x="7" y="9" width="544" height="516" rx="6" fill={S.s1}/>
        <rect width="544" height="516" rx="6" fill={C.fillLight} {...edge}/>
        <defs><clipPath id={clip}><rect x="18" y="18" width="508" height="470"/></clipPath></defs>
        <g clipPath={`url(#${clip})`}>
          <g transform="translate(273 255) scale(3.55) translate(-349 -474)">
            <AnatomyMemoryStreet state={state}/>
          </g>
        </g>
        <rect x="18" y="18" width="508" height="470" fill="none" {...edge}/>
      </g>
      <g transform={`translate(531 ${-191*(1-p.ribbon)})`} opacity={p.ribbon} {...edge}>
        <path d="M0 0Q41 -16 83 0V184L42 149L0 184Z" fill={C.accent}/>
        <path d="M10 15V155L42 128L73 155V15" stroke={S.litShade} strokeDasharray="7 7" fill="none"/>
      </g>
      <g opacity={p.ribbon}>
        <Mark x={360} y={661} size={46}>Тёплый хлеб</Mark>
        <path d="M205 684Q304 674 523 686" fill="none" stroke={C.accent} strokeWidth="7" strokeLinecap="round"
          pathLength="1" strokeDasharray="1" strokeDashoffset={1-p.underline}/>
      </g>
    </g>
  </StudyFrame>;
}
export function TimeStudy(){
  const frame=useCurrentFrame();
  const p=timePose(frame);
  if(!p.scene)return <RouteStory frame={frame} opening={frame<210?['Почему годы летят?','Начнём с двух коротких прогулок.']:undefined}/>;
  const Scene=[Film,Calendar,Survey,Rush,Diary][p.scene-1];
  return <Scene p={p}/>;
}
