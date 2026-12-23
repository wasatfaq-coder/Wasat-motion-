import {anatomyProjection} from './anatomy';
import {compileExplanationScore,type Box,type View,type Witness} from './anatomy-explanation-score';
import {linePath,solve,stand,walkPlan,walkTo,type V3} from './rig';
import {pedestrianCrownHeight} from './character';
import {iso,type Projection} from '../vendor/anatomy/iso-kit';

export const STREET_PROJECTION:Projection={...anatomyProjection(54),origin:[283,467]};
export const STREET_FIELD=[64,439,924,1448] as const;
// Measure the actual standing rig before choosing environment dimensions.
export const STREET_ADULT_HEIGHT=solve(stand([0,0,0])).head[2]+pedestrianCrownHeight;
export const STREET_METER=STREET_ADULT_HEIGHT/1.75;
const meters=(v:number)=>v*STREET_METER;
export const STREET_DIMENSIONS={
 doorHeight:meters(2.08),doorWidth:meters(.90),benchSeat:meters(.45),benchBack:meters(.86),
 benchDepth:meters(.46),benchWidth:meters(1.60),bakeryHeight:meters(3.22),
 dwellingHeight:meters(3.46),neighborHeight:meters(3.08)
} as const;
export const COUNTER={x:93,y:-7,z:39,hingeZ:64} as const;
export const BAKERY_SIGN={x:68,y:-5,z:77,w:52,h:10,depth:1.15} as const;
export const STREET_FRONT_Y=-4.4;
export const WALK_DURATION=6;
export const WALK_FIRST_START=.45;
export const WALK_SECOND_START=7.04;
const RECALL_FIRST=840, RECALL_LENGTH=92;
const options={path:linePath([-16,27,0]),distance:166,accel:.44,stride:15,lift:3.35,smoothMotion:true};
const plannedDistance=walkPlan(options).end;
export const WALK_PLAN={...options,speed:plannedDistance/(WALK_DURATION-options.accel)};
const cap=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const x=cap(v);return x*x*x*(10+x*(-15+6*x));};
const witness=(part:string,corners:V3[],pad=0):Witness=>{
 const points=corners.map(p=>iso(p,STREET_PROJECTION)),x=points.map(p=>p[0]),y=points.map(p=>p[1]);
 return {part,box:[Math.min(...x)-pad,Math.min(...y)-pad,Math.max(...x)+pad,Math.max(...y)+pad]};
};
const walk=witness('pedestrian',[[-23,4,0],[-23,27,74],[162,4,0],[162,28,74]],6);
const window=witness('hatch',[[63,-10,38],[122,-6,65],[122,21,64],[63,21,48]],6);
const bread=witness('bread-tray',[[75,-4,36],[110,-6,50],[110,12,43],[75,12,51]],9);
export const STREET_BREAD=bread;
const wide:View={field:[165,282,573,625],visible:[walk,window,bread]};
const close:View={field:[274,410,439,539],visible:[window,bread]};
export const routeScore=compileExplanationScore({fps:60,viewport:STREET_FIELD,resultHold:.29,initial:{walk:0,hatch:0,tray:0,recall:0},beats:[
 {id:'ordinary-walk',until:6.75,caption:['Та же улица','Привычная прогулка.'],view:wide,visibleResult:['pedestrian'],
  changes:[{channel:'walk',to:1,timing:{start:WALK_FIRST_START,end:WALK_FIRST_START+WALK_DURATION},ease:'linear'}]},
 {id:'bakery-reopens',until:9.35,caption:['Второй раз','С той же точки, в том же темпе.'],view:wide,visibleResult:['hatch'],
  handoff:{kind:'cut',answerTo:'ordinary-walk'},changes:[{channel:'hatch',to:1,timing:{start:7.48,end:8.73}}]},
 {id:'bread-and-glance',until:13.5,caption:['Он замечает хлеб','Пекарь выдвигает поднос с хлебом.'],view:close,visibleResult:['bread-tray'],
  handoff:{kind:'follow',part:'hatch',seconds:.65},changes:[{channel:'tray',to:1,timing:{start:10.08,end:11.60}}]},
 {id:'remembered-incident',until:17.1,caption:['Две прогулки по 6 секунд','Какую легче вспомнить в деталях?'],view:close,visibleResult:['bread-tray'],
  handoff:{kind:'cut',answerTo:'bread-and-glance'},changes:[{channel:'recall',to:1,timing:{start:RECALL_FIRST/60,end:(RECALL_FIRST+RECALL_LENGTH)/60},ease:'linear'}]},
]});
export const streetBounds={wide:wide.field as Box,close:close.field as Box};
export function memoryWalkAt(frame:number){
 const scored=routeScore.sample(frame);
 // Re-stage the very same past event, using the same mesh, camera, path and time.
 const livedFrame=scored.beat==='remembered-incident'?604+Math.max(0,Math.min(RECALL_LENGTH,frame-RECALL_FIRST)):frame;
 const lived=routeScore.sample(livedFrame);
 const first=lived.beat==='ordinary-walk';
 const travel=Math.max(0,Math.min(WALK_DURATION+.34,lived.at-(first?WALK_FIRST_START:WALK_SECOND_START)));
 const glance=first?0:smooth((lived.state.tray-.11)/.35)*(1-smooth((lived.at-11.82)/.62));
 const g=walkTo(travel,WALK_PLAN);
 return {scored,livedFrame,first,hatch:lived.state.hatch,tray:lived.state.tray,look:glance,
  walker:{...g,twist:g.twist-glance*.11,headYaw:g.headYaw-glance*.72,headPitch:g.headPitch+glance*.065,
   pinnaFlex:glance*(1-glance)*.06},fini:travel>=WALK_DURATION};
}

/** Compare elapsed time in the two walks. Replaying a memory never resets a clock. */
export function walkClocks(seconds:number):[number,number] {
 const elapsed=(start:number)=>Math.min(WALK_DURATION,Math.max(0,seconds-start));
 return [elapsed(WALK_FIRST_START),elapsed(WALK_SECOND_START)];
}
