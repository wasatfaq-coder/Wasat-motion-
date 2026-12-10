import {FrontalCaption} from '../components/SvgCopy';
import {useCurrentFrame,useVideoConfig} from 'remotion';
import {AnatomyStage} from '../lib/anatomy';
import {compileSceneActionCues} from '../lib/anatomy-cue-graph';
import {FORMAT} from '../theme/format';
import {COLORS as C} from '../theme/tokens';
import {compilePrediction,compileTransfers} from '../lib/anatomy-story-series';
import {PredictionOpening,TrackedHandoffs} from '../components/AnatomyStorySeries';

const opening=compilePrediction({
 subject:'beam',question:'Какая клетка вспыхнет?',varyId:'beam-position',
 fixed:{surface:'same-grid',points:'same-centers',scale:1},
 before:{value:-70,outcome:'слева'},after:{value:70,outcome:'справа'},
 visibleAt:0,askAt:.3,revealAt:1.35,holdUntil:2.55,
});
const combineFrame=156, combineSeconds=combineFrame/FORMAT.fps;
const timeline=compileSceneActionCues({fps:FORMAT.fps,scenes:[{
 id:'scene-demo',durationInFrames:7*FORMAT.fps,audio:'',
 beats:[{id:'combine',frame:combineFrame,status:'visual',word:''}],
}]},{
 sceneId:'scene-demo',anchors:[{id:'combine',kind:'visual'}],events:[
  {id:'water',position:{at:'combine',offset:.70},duration:1.70},
  {id:'land',position:{at:'combine',offset:1.05},duration:1.90},
  {id:'roof',position:{at:'combine',offset:1.44},duration:2.01},
 ],
},FORMAT.fps);
const tileWidth=316,tileHeight=146;
const centerY={roof:1166,land:1312,water:1458};
const strips=compileTransfers([
 {id:'water',receiver:'image-lower',payload:{id:'water',color:C.wallLeft},visibleFrom:combineSeconds,depart:timeline.water.start,arrive:timeline.water.end,holdUntil:7,
  source:{x:167,y:820,scale:.82,angle:0},via:[[327,930]],destination:{x:540,y:centerY.water,scale:1,angle:0}},
 {id:'land',receiver:'image-middle',payload:{id:'land',color:C.floor},visibleFrom:combineSeconds,depart:timeline.land.start,arrive:timeline.land.end,holdUntil:7,
  source:{x:540,y:820,scale:.82,angle:0},destination:{x:540,y:centerY.land,scale:1,angle:0}},
 {id:'roof',receiver:'image-upper',payload:{id:'roof',color:C.fillDark},visibleFrom:combineSeconds,depart:timeline.roof.start,arrive:timeline.roof.end,holdUntil:7,
  source:{x:911,y:820,scale:.82,angle:0},via:[[751,1008]],destination:{x:540,y:centerY.roof,scale:1,angle:0}},
]);
const lastArrival=Math.max(...strips.map(piece=>piece.arrive));

const TilePicture=({id}:{id:string})=>{
 if(id==='roof')return <>
  <circle cx="257" cy="48" r="26" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3"/>
  <path d="M75 124L158 58l83 66v22H75z" fill={C.inkSoft} stroke={C.ink} strokeWidth="4" strokeLinejoin="round"/>
  <path d="M109 121l49-43 50 43M158 58V38" fill="none" stroke={C.fillLight} strokeWidth="3"/>
  <path d="M158 39h35l-13 9h-22" fill={C.accent} stroke={C.ink} strokeWidth="2"/>
 </>;
 if(id==='land')return <>
  <path d="M0 114c51-26 77-13 110 0s73 20 111-5 72-23 95-9V146H0z" fill={C.fillDark}/>
  <path d="M75 0h166v19H75z" fill={C.inkSoft} stroke={C.ink} strokeWidth="4"/>
  <path d="M108 19h100v127H108z" fill={C.fillLight} stroke={C.ink} strokeWidth="4"/>
  <path d="M144 63h29v47h-29z" fill={C.inkSoft} stroke={C.ink} strokeWidth="3"/>
 </>;
 return <>
  <path d="M108 0h100v32H108z" fill={C.fillLight} stroke={C.ink} strokeWidth="4"/>
  <path d="M37 33h242l-30 30H66z" fill={C.inkSoft} stroke={C.ink} strokeWidth="4" strokeLinejoin="round"/>
  <path d="M71 83q20-9 40 0t40 0m18 23q20-9 40 0t40 0m-131 19q13-8 26-2t26-2" fill="none" stroke={C.inkSoft} strokeWidth="4" strokeLinecap="round"/>
 </>;
};
const tag=(x:number,y:number,words:string)=><FrontalCaption x={x} y={y} textAnchor="middle" fill={C.ink} fontSize="52" fontWeight="750">{words}</FrontalCaption>;

export const AnatomyStorySeriesSample=()=>{
 const t=useCurrentFrame()/useVideoConfig().fps;
 return <AnatomyStage>
  <svg viewBox="0 0 1080 1920" width="100%" height="100%" role="img" aria-label="Наглядное сравнение и перенос фрагментов">
   <rect width="1080" height="1920" fill={C.bg}/>
   <PredictionOpening plan={opening} seconds={t} drawQuestion={q=>tag(540,350,q)}
    drawCase={(value,_,label,outcome)=>{
     const x=label==='before'?279:802;
     const spot=x+value;
     return <g>
      <rect x={x-186} y="544" width="372" height="633" rx="18" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="4"/>
      <path d={`M${spot-11} 685l-49 290h120L${spot+11} 685z`} fill={C.fillDark} fillOpacity=".70"
        stroke={C.inkSoft} strokeWidth="3"/>
      <path d={`M${spot-30} 676l14-26h32l14 26z`} fill={C.inkSoft} stroke={C.ink} strokeWidth="3" strokeLinejoin="round"/>
      <path d={`M${spot-28} 676h56`} fill="none" stroke={C.fillLight} strokeWidth="4"/>
      {[-1,1].map((k)=><g key={k}>
        <rect x={x+k*68-63} y="975" width="126" height="103" rx="7" stroke={C.inkSoft} strokeWidth="3"
          fill={outcome&&Math.sign(value)===k?C.accent:C.fillMid}/>
        <circle cx={x+k*68} cy="1028" r="7" fill={C.ink}/>
      </g>)}
      {!!outcome&&tag(x,1280,outcome)}
     </g>;
    }}/>
   {t>=combineSeconds&&<>
    {tag(540,355,t<lastArrival?'У каждого фрагмента своё место':'Из частей получилась картинка')}
    {Object.values(centerY).map(y=><rect key={y} x={540-tileWidth/2} y={y-tileHeight/2}
       width={tileWidth} height={tileHeight} rx="6" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3" strokeDasharray="9 10"/>)}
    <TrackedHandoffs pieces={strips} seconds={t} draw={payload=><g transform={`translate(${-tileWidth/2} ${-tileHeight/2})`}>
      <path d={`M${tileWidth} 0l17-12v${tileHeight}l-17 12z`} fill={C.inkSoft} stroke={C.ink} strokeWidth="2"/>
      <rect width={tileWidth} height={tileHeight} fill={payload.color} stroke={C.inkSoft} strokeWidth="3"/>
      <TilePicture id={payload.id}/>
    </g>}/>
   </>}
  </svg>
 </AnatomyStage>;
};
export const ANATOMY_STORY_SERIES_SECONDS=7;
