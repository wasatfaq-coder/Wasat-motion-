import {SvgLabel} from '../components/SvgCopy';
import {useCurrentFrame} from 'remotion';
import {AnatomyExplanation,EXPLANATION_FIELD} from '../components/AnatomyExplanation';
import {AnatomyGearbox} from '../components/AnatomyGearbox';
import {AnatomyMemoryStreet} from '../components/AnatomyMemoryStreet';
import {memoryWalkAt,routeScore,walkClocks,WALK_DURATION} from '../lib/anatomy-memory-walk';
export {routeScore} from '../lib/anatomy-memory-walk';
import {compileExplanationScore,type Witness,type View} from '../lib/anatomy-explanation-score';
import {COLORS as C} from '../theme/tokens';

const wheel:Witness={part:'input',box:[209,370,292,465]};
const contact:Witness={part:'contact',box:[306,422,379,507]};
const big:Witness={part:'output',box:[407,469,568,653]};
const guard:Witness={part:'guard',box:[86,307,359,486]};
const outputResult:Witness={part:'output-marker',box:[284,461,421,552]};
const bench:View={field:[-97,218,909,832],visible:[wheel,contact,big,guard]};
const mesh:View={field:[257,364,458,634],visible:[contact]};
const wholePair:View={field:[-50,256,867,805],visible:[wheel,contact,big,outputResult]};
export const gearScore=compileExplanationScore({
 fps:60,viewport:EXPLANATION_FIELD,initial:{cover:0,turn:0},beats:[
  {id:'same-drive',until:3.3,caption:['Один привод, две скорости','Почему большое колесо крутится медленнее?'],view:bench,
    visibleResult:['input','output'],changes:[{channel:'cover',to:1,timing:{start:.48,end:2.08}}]},
  {id:'teeth-engage',until:7.25,caption:['Зуб толкает зуб','Зубья передают усилие соседнему колесу.'],view:mesh,
    visibleResult:['contact'],handoff:{kind:'follow',part:'contact',seconds:.8},
    changes:[{channel:'turn',to:.125,timing:{start:4.19,end:6.62}}]},
  {id:'count-the-turns',until:14,caption:['Оборот против половины','За один оборот проходит 18 зубьев из 36.'],view:wholePair,
    visibleResult:['input','output-marker'],handoff:{kind:'follow',part:'contact',seconds:.95},
    changes:[{channel:'turn',to:1.125,timing:{start:8.45,end:12.75},ease:'linear'}]},
 ],
});

export const ANATOMY_EXPLANATION_FRAMES=gearScore.totalFrames+routeScore.totalFrames;

const label='Rubik,system-ui,sans-serif';
function Instruments({names,values,amounts}:{names:[string,string];values:[string,string];amounts:[number,number]}){
 return <g fontFamily={label} fill={C.ink}>
  <rect x="57" y="1336" width="874" height="106" fill={C.bg}/>
  <path d="M66 1424H924" stroke={C.inkSoft} strokeWidth="1.5" opacity=".66"/>
  {[0,1].map(i=><g key={i} transform={'translate('+(66+i*426)+' 1371)'}>
   <SvgLabel purpose="chart-label" fontSize="27" fontWeight="550" fill={C.inkSoft}>{names[i]}</SvgLabel>
   <SvgLabel purpose="chart-value" x="390" y="33" fontSize="36" fontWeight="750" textAnchor="end">{values[i]}</SvgLabel>
   <path d="M0 49H390" stroke={C.fillDark} strokeWidth="7" strokeLinecap="round"/>
   {amounts[i]>0&&<path d={'M0 49H'+390*amounts[i]} stroke={i===0?C.accent:C.inkSoft} strokeWidth="7" strokeLinecap="round"/>}
  </g>)}
 </g>;
}
function GearStory({frame}:{frame:number}){
 const sample=gearScore.sample(frame);
 const turn=sample.state.turn;
 const displayed=Math.max(0,turn-.125);
 return <AnatomyExplanation sample={sample} kicker="ПЕРЕДАЧА ДВИЖЕНИЯ"
  instrument={sample.beat==='count-the-turns'&&sample.at>=8.22?<Instruments names={['Малое колесо','Большое колесо']}
    values={displayed>.999?['1 оборот','½ оборота']:[`${Math.floor(displayed*360)}°`,`${Math.floor(displayed*180)}°`]}
    amounts={[displayed,displayed/2]}/>:undefined}>
  <AnatomyGearbox open={sample.state.cover} turns={turn} close={Math.max(0,Math.min(1,(sample.view.scale-1.6)/1.9))}/>
 </AnatomyExplanation>;
}
export function RouteStory({frame,opening}:{frame:number;opening?:readonly [string,string]}){
 const state=memoryWalkAt(frame);
 const [first,second]=walkClocks(state.scored.at);
 const seconds=(s:number)=>s.toFixed(1).replace('.',',')+' с';
 return <AnatomyExplanation sample={opening?{...state.scored,caption:opening}:state.scored} kicker={state.scored.beat==='remembered-incident'?'ВОСПОМИНАНИЕ':'ОДНА УЛИЦА'}
  instrument={<Instruments names={['Первая прогулка','Вторая прогулка']}
   values={[seconds(first),seconds(second)]} amounts={[first/WALK_DURATION,second/WALK_DURATION]}/>}>
  <AnatomyMemoryStreet state={state}/>
 </AnatomyExplanation>;
}
export function AnatomyMemoryStreetSample(){return <RouteStory frame={useCurrentFrame()}/>;}
export function AnatomyExplanationProductionSample(){
 const frame=useCurrentFrame();
 return frame<gearScore.totalFrames?<GearStory frame={frame}/>:<RouteStory frame={frame-gearScore.totalFrames}/>;
}
