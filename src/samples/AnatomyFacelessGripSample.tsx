import {FrontalCaption, SvgLabel} from '../components/SvgCopy';
import {useCurrentFrame} from 'remotion';
import * as K from '../vendor/anatomy/iso-kit';
import type {GripSolid,GripBar} from '../lib/anatomy-grip-solid';
import {stand,V3} from '../lib/rig';
import {AnatomyStage} from '../lib/anatomy';
import {AnatomyFacelessActor} from '../components/AnatomyFacelessActor';
import {FACELESS_PROFILES,twoHandAction,propPoint,TwoHandState,PropFrame} from '../lib/anatomy-faceless-actions';
import {COLORS as C} from '../theme/tokens';

type P=[number,number];
const grip=(y:number)=>({point:[0,y,0] as V3,forward:[1,0,0] as V3,palmNormal:[0,0,-1] as V3});
const at=(position:V3,yaw=0)=>({position,yaw});
const pivot:V3=[0,0,0];
export const handleSampleSpec={
 initial:at([17.1,0,48.5]),grips:{L:grip(8),R:grip(-8)},
 reachAt:.3,contactAt:1,reactAt:1.15,
 keys:[{time:2,to:at([17.1,0,52.4]),beat:'lift' as const},{time:3,to:at([17.1,0,52.4],.08),beat:'rotate' as const}],
};
// The hands approach from above; interpolating from loose arms below the case cuts through its brackets.
export const handleSampleAction=twoHandAction(handleSampleSpec,()=>({
 ...stand(pivot),handL:[12,8,55],handR:[12,-8,55],
 aimL:{dir:[1,0,0],k:1},aimR:{dir:[1,0,0],k:1},
}));
const scene=handleSampleAction.sample(2.42);
const handle=(side:'L'|'R',y:number):GripBar=>({id:`handle-${side}`,a:[0,y-1.6,-1.15],b:[0,y+1.6,-1.15],radius:1.15,support:{box:`foot-${side}`,point:[-.72,y,-2.015]}});
export const ANATOMY_GRIP_CASE:GripSolid={
 body:'case',handles:{L:handle('L',8),R:handle('R',-8)},
 boxes:[
  {id:'case',min:[7.1,-11.2,-11.9],max:[22.3,11.2,-3.8]},
  {id:'rim',min:[6.94,-11.42,-4.75],max:[22.35,11.42,-3.31]},
  {id:'foot-L',min:[-1.35,7.2,-6.8],max:[-.65,8.8,-1.99]},
  {id:'foot-R',min:[-1.35,-8.8,-6.8],max:[-.65,-7.2,-1.99]},
  {id:'runner-L',min:[-1.35,7.2,-7.2],max:[8,8.8,-6.6]},
  {id:'runner-R',min:[-1.35,-8.8,-7.2],max:[8,-7.2,-6.6]},
 ],
};
const path=(a:readonly P[],closed=false)=>K.pathOf(a.map(p=>[p[0],p[1]]),closed);
const caption="system-ui, Segoe UI, sans-serif";
function world(frame:PropFrame,P:K.Projection,p:V3):P {return K.iso(propPoint(frame,p),P) as P;}
function container(state:TwoHandState,P:K.Projection){
 const frame=state.prop,point=(p:V3)=>world(frame,P,p),trace=(pts:V3[],ink:string=C.inkSoft,w=2)=> <path d={path(pts.map(point))} fill="none" stroke={ink} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"/>;
 return {behind:<>
   {trace([[8.1,-9.6,-3.30],[21.2,-9.6,-3.30],[21.2,9.6,-3.30],[8.1,9.6,-3.30],[8.1,-9.6,-3.30]],C.inkSoft,2)}
   {[11,13,15,17,19].map(x=><g key={x}>{trace([[x,-6,-3.30],[x,6,-3.30]],C.inkSoft,1.8)}</g>)}
   {([[8.65,8.35,-3.30],[20.7,8.35,-3.30],[8.65,-8.35,-3.30],[20.7,-8.35,-3.30]] as V3[]).map((v,i)=>{
      const [x,y]=point(v);return <circle key={i} cx={x} cy={y} r="3.3" fill={C.inkSoft} stroke={C.fillLight} strokeWidth="1.2"/>;
   })}
 </>};
}
const full:K.Projection={origin:[433,1495],scale:11.35,azimuth:52,elevation:25};
const detail:K.Projection={origin:[811,1817],scale:15.6,azimuth:310,elevation:27};
function Illustration({P,close}:{P:K.Projection;close:boolean}){
 const x=useCurrentFrame();
 const p=(a:V3)=>K.iso(a,P) as P;
 const poly=path([[-14,-24,-.55],[27,-24,-.55],[27,23,-.55],[-14,23,-.55]].map(a=>p(a as V3)),true);
 return <AnatomyStage>
   <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img"
    aria-label={close?'Другой ракурс плеча и хвата':'Общий вид манекена с двумя ручками'}>
    <defs>
      <pattern id={'grip-page-'+x} width="46" height="46" patternUnits="userSpaceOnUse"><circle cx="23" cy="24" r="1.1" fill={C.inkSoft} opacity=".15"/></pattern>
      <clipPath id={'grip-close-'+x}><rect x="57" y="350" width="966" height="1345" rx="33"/></clipPath>
    </defs>
    <rect width="1080" height="1920" fill={C.bg}/>
    <rect x="57" y="350" width="966" height="1345" rx="33" fill={`url(#grip-page-${x})`}/>
    <SvgLabel purpose="chapter-mark" x="74" y="120" fill={C.inkSoft} fontFamily={caption} fontWeight="690" fontSize="33" letterSpacing="2.3">{close?'02 / ДРУГОЙ РАКУРС':'01 / ОБЩИЙ ПЛАН'}</SvgLabel>
    <path d="M75 155H1007" stroke={C.inkSoft} strokeWidth="2" opacity=".58"/>
    <FrontalCaption x="74" y="238" fill={C.ink} fontFamily={caption} fontWeight="775" fontSize="64">{close?'Плечо и предплечье':'Хват за две ручки'}</FrontalCaption>
    <FrontalCaption x="78" y="299" fill={C.inkSoft} fontFamily={caption} fontWeight="550" fontSize="34">{close?'Тот же манекен и та же поза':'Предмет не проходит сквозь пальцы'}</FrontalCaption>
    <g clipPath={`url(#grip-close-${x})`}>
      {!close&&<path d={poly} fill={C.wallLeft} stroke={C.inkSoft} strokeWidth="2" opacity=".56"/>}
      <AnatomyFacelessActor projection={P} pivot={pivot} profile={FACELESS_PROFILES.regular} state={scene} gripSolid={ANATOMY_GRIP_CASE}
      outfit={{hat:'hardhat',apron:false,accent:'hat'}} prop={container}/>
    </g>
    <path d="M75 1724H1007" stroke={C.inkSoft} strokeWidth="2" opacity=".45"/>
    <FrontalCaption x="76" y="1792" fill={C.ink} fontFamily={caption} fontWeight="650" fontSize="34">{close?'Поворот показывает, как рукав выходит из плеча.':'Ручки закреплены на корпусе отдельными скобами.'}</FrontalCaption>
   </svg>
 </AnatomyStage>;
}
export const AnatomyFacelessGripSample=()=>useCurrentFrame()===0?<Illustration P={full} close={false}/>:<Illustration P={detail} close/>;
