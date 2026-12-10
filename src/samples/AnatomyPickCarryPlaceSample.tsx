import {FrontalCaption, SvgLabel} from '../components/SvgCopy';
import {useCurrentFrame,useVideoConfig} from 'remotion';
import * as K from '../vendor/anatomy/iso-kit';
import {AnatomyStage} from '../lib/anatomy';
import {AnatomyFacelessActor} from '../components/AnatomyFacelessActor';
import {createPickCarryPlace,PICK_CARRY_APPROACH} from '../lib/anatomy-pick-carry-place';
import {propPoint,FACELESS_PROFILES,profileSpace,type TwoHandState} from '../lib/anatomy-faceless-actions';
import type {V3} from '../lib/rig';
import {ANATOMY_GRIP_CASE} from './AnatomyFacelessGripSample';
import {COLORS as C} from '../theme/tokens';

export const ANATOMY_PICK_CARRY_SECONDS=PICK_CARRY_APPROACH.end;
const anchor=(y:number)=>({point:[0,y,0] as V3,forward:[1,0,0] as V3,palmNormal:[0,0,-1] as V3});
const floor:V3=[0,0,0];
export const pickupDemo=createPickCarryPlace({
  origin:floor,solid:ANATOMY_GRIP_CASE,grips:{L:anchor(8),R:anchor(-8)},
});
const face=(vertices:V3[],P:K.Projection)=>K.pathOf(vertices.map(p=>K.iso(p,P)),true);
const stroke=(vertices:V3[],P:K.Projection)=>K.pathOf(vertices.map(p=>K.iso(p,P)),false);
const plate=(x:number,X:number,y:number,Y:number,z:number,P:K.Projection)=>face([[x,y,z],[X,y,z],[X,Y,z],[x,Y,z]],P);
const title={
  idle:'Приготовиться к хвату',reach:'Подвести обе ладони',grip:'Замкнуть хват',lift:'Взять',
  carry:'Пройти два шага',place:'Поставить', 'set-down':'Вес на опоре',release:'Отпустить',open:'Руки свободны',
};
const captions='system-ui, Segoe UI, sans-serif';
const overview:K.Projection={origin:[238,1481],scale:11.05,azimuth:62,elevation:23};
const drawProps=(state:TwoHandState,P:K.Projection)=>{
  const trace=(pts:V3[],tint:string,width:number)=> <path d={stroke(pts.map(p=>propPoint(state.prop,p)),P)} fill="none" stroke={tint} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"/>;
  return {behind:<>
    {trace([[8.4,-9.6,-3.28],[21,-9.6,-3.28],[21,9.6,-3.28],[8.4,9.6,-3.28],[8.4,-9.6,-3.28]],C.inkSoft,2.4)}
    {[11,13,15,17,19].map(x=><g key={x}>{trace([[x,-6,-3.28],[x,6,-3.28]],C.inkSoft,2)}</g>)}
    {([[8.9,8.5,-3.28],[20.6,8.5,-3.28],[8.9,-8.5,-3.28],[20.6,-8.5,-3.28]] as V3[]).map((p,i)=>{
      const [x,y]=K.iso(propPoint(state.prop,p),P);return <circle cx={x} cy={y} r={3.5} key={i} fill={C.inkSoft} stroke={C.fillLight} strokeWidth={1}/>;
    })}
  </>};
};
function Bench({P}:{P:K.Projection}){
  const z=pickupDemo.restTop, x=22.8,X=57,y=-13.6,Y=13.6;
  return <g stroke={C.ink} strokeWidth="2.6" strokeLinejoin="round">
    {[25,52].map(x=><g key={x}>
      <path d={face([[x,Y-2,0],[x+2.6,Y-2,0],[x+2.6,Y-2,z],[x,Y-2,z]],P)} fill={C.plateDark}/>
      <path d={face([[x+2.6,y+2,0],[x+2.6,Y-2,0],[x+2.6,Y-2,z],[x+2.6,y+2,z]],P)} fill={C.fillDark}/>
    </g>)}
    <path d={face([[x,Y,z-2.2],[X,Y,z-2.2],[X,Y,z],[x,Y,z]],P)} fill={C.fillDark}/>
    <path d={face([[X,y,z-2.2],[X,Y,z-2.2],[X,Y,z],[X,y,z]],P)} fill={C.plateDark}/>
    <path d={plate(x,X,y,Y,z,P)} fill={C.wallLeft}/>
    {[24,40].map(a=><path key={a} d={plate(a,a+15.7,-11.3,11.3,z+.012,P)} fill="none" stroke={C.inkSoft} opacity=".7" strokeDasharray="7 6"/>)}
  </g>;
}
function Stage({close}:{close:boolean}){
  const frame=useCurrentFrame(),{fps}=useVideoConfig(),time=frame/fps;
  const sample=pickupDemo.sample(time),state=sample.action;
  const zoom:K.Projection={origin:[0,0],scale:17.8,azimuth:305,elevation:27};
  const [x,y]=K.iso([state.prop.position[0]-3,0,state.prop.position[2]-3],zoom);
  const P=close?{...zoom,origin:[555-x,1002-y] as [number,number]}:overview;
  const profile=profileSpace(FACELESS_PROFILES.tall,K.iso(floor,P));
  const clear=close?'Хват крупно · тот же кадр':'Общий план · вся опора в кадре';
  const ticks=[['Подвести',.55],['Взять',1.48],['Два шага',2.4],['Поставить',4.5],['Отпустить',5.55]] as const;
  return <AnatomyStage>
    <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img"
      aria-label={`Манекен: ${title[sample.phase]}. ${clear}`}>
      <defs><clipPath id="pick-carry-view"><rect x="34" y="338" width="1012" height="1284" rx="28"/></clipPath></defs>
      <rect width="1080" height="1920" fill={C.bg}/>
      <SvgLabel purpose="chapter-mark" x="74" y="119" fill={C.inkSoft} fontFamily={captions} fontWeight={650} fontSize={34}>{clear}</SvgLabel>
      <path d="M75 154H1005" stroke={C.inkSoft} strokeWidth="2"/>
      <FrontalCaption x="70" y="255" fill={C.ink} fontFamily={captions} fontWeight={760} fontSize={72}>{title[sample.phase]}</FrontalCaption>
      <g clipPath="url(#pick-carry-view)">
        <g transform={profile.transform}>
          <path d={plate(-10,62,-17,18,-.045,P)} fill={C.wallLeft} opacity=".58" stroke={C.inkSoft} strokeWidth="2"/>
          {Array.from({length:13},(_,i)=>-8+i*5.7).map(a=><path key={a} d={stroke([[a,-16,-.01],[a,17,-.01]],P)} fill="none" stroke={C.inkSoft} opacity=".19" strokeWidth="1.5"/>)}
          <Bench P={P}/>
          <AnatomyFacelessActor projection={P} pivot={floor} state={state} gripSolid={ANATOMY_GRIP_CASE}
            outfit={{hat:'hardhat',apron:false,accent:'hat'}} prop={drawProps}/>
        </g>
      </g>
      <path d="M74 1676H1005" stroke={C.inkSoft} strokeWidth="2" opacity=".65"/>
      {ticks.map(([label,mark],i)=><g key={label} transform={`translate(${88+i*185} 1757)`}>
        <circle cy="-40" r="7" fill={time>=mark?C.ink:C.inkSoft} opacity={time>=mark?1:.46}/>
        <SvgLabel purpose="ui-label" fill={time>=mark?C.ink:C.inkSoft} fontSize="27" fontFamily={captions} fontWeight={time>=mark?700:500}>{label}</SvgLabel>
      </g>)}
    </svg>
  </AnatomyStage>;
}
export const AnatomyPickCarryPlaceSample=()=> <Stage close={false}/>;
export const AnatomyPickCarryPlaceDetailSample=()=> <Stage close/>;
