import {useCurrentFrame,useVideoConfig} from 'remotion';
import {AnatomyStage} from '../lib/anatomy';
import {compileCueGraph} from '../lib/anatomy-cue-graph';
import {COLORS as C} from '../theme/tokens';
import {compilePrediction,compileTransfers} from '../lib/anatomy-story-series';
import {PredictionOpening,TrackedHandoffs} from '../components/AnatomyStorySeries';

const opening=compilePrediction({
 subject:'beam',question:'Какая клетка вспыхнет?',varyId:'beam-position',
 fixed:{surface:'same-grid',points:'same-centers',scale:1},
 before:{value:-70,outcome:'слева'},after:{value:70,outcome:'справа'},
 visibleAt:0,askAt:.3,revealAt:1.35,holdUntil:2.55,
});
const timeline=compileCueGraph([{id:'combine',seconds:2.6}], [
 {id:'water',position:{at:'combine',offset:.70},duration:1.70},
 {id:'land',position:{at:'combine',offset:1.05},duration:1.90},
 {id:'roof',position:{at:'combine',offset:1.44},duration:2.01},
],7);
const strips=compileTransfers([
 {id:'water',receiver:'image-lower',payload:{color:C.wallLeft,roads:'M0 65Q53 36 134 75T260 48'},visibleFrom:2.6,depart:timeline.water.start,arrive:timeline.water.end,holdUntil:7,
  source:{x:167,y:820,scale:.82,angle:0},via:[[327,930]],destination:{x:540,y:1484,scale:1,angle:0}},
 {id:'land',receiver:'image-middle',payload:{color:C.floor,roads:'M0 102L48 60 101 81 158 24 208 75 260 30'},visibleFrom:2.6,depart:timeline.land.start,arrive:timeline.land.end,holdUntil:7,
  source:{x:540,y:820,scale:.82,angle:0},destination:{x:540,y:1343,scale:1,angle:0}},
 {id:'roof',receiver:'image-upper',payload:{color:C.fillDark,roads:'M0 124L87 41 181 121H260'},visibleFrom:2.6,depart:timeline.roof.start,arrive:timeline.roof.end,holdUntil:7,
  source:{x:911,y:820,scale:.82,angle:0},via:[[751,1008]],destination:{x:540,y:1202,scale:1,angle:0}},
]);
const tag=(x:number,y:number,words:string)=><text x={x} y={y} textAnchor="middle" fill={C.ink} fontSize="52" fontWeight="750">{words}</text>;

export const AnatomyStorySeriesSample=()=>{
 const t=useCurrentFrame()/useVideoConfig().fps;
 return <AnatomyStage>
  <svg viewBox="0 0 1080 1920" width="100%" height="100%" role="img" aria-label="Наглядное сравнение и перенос фрагментов">
   <rect width="1080" height="1920" fill={C.bg}/>
   <PredictionOpening plan={opening} seconds={t} drawQuestion={q=>tag(540,350,q)}
    drawCase={(value,_,label,outcome)=>{
     const x=label==='before'?279:802;
     return <g>
      <rect x={x-186} y="544" width="372" height="633" rx="18" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="4"/>
      <path d={`M${x+value} 629l-93 344h186z`} fill={C.wallLeft} opacity=".42"/>
      {[-1,1].map((k)=><g key={k}>
        <rect x={x+k*68-63} y="975" width="126" height="103" rx="7" stroke={C.inkSoft} strokeWidth="3"
          fill={outcome&&Math.sign(value)===k?C.accent:C.fillMid}/>
        <circle cx={x+k*68} cy="1028" r="7" fill={C.ink}/>
      </g>)}
      {!!outcome&&tag(x,1280,outcome)}
     </g>;
    }}/>
   {t>=2.6&&<>
    {tag(540,355,t<5.55?'У каждого фрагмента своё место':'Из частей получилась картинка')}
    {[1202,1343,1484].map(y=><rect key={y} x="410" y={y-65} width="260" height="135" rx="8"
       fill={C.fillLight} stroke={C.inkSoft} strokeWidth="2" strokeDasharray="9 10"/>)}
    <TrackedHandoffs pieces={strips} seconds={t} draw={payload=><g transform="translate(-130 -65)">
      <path d="M0 130h260v14H0zM260 0l17-12v142l-17 14z" fill={C.inkSoft} stroke={C.ink} strokeWidth="2"/>
      <rect width="260" height="130" rx="9" fill={payload.color} stroke={C.inkSoft} strokeWidth="3"/>
      <path d={payload.roads} fill="none" stroke={C.fillLight} strokeWidth="9" strokeLinejoin="round"/>
    </g>}/>
   </>}
  </svg>
 </AnatomyStage>;
};
export const ANATOMY_STORY_SERIES_SECONDS=7;
