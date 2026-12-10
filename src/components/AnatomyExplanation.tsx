import {FrontalCaption, SvgLabel} from './SvgCopy';
import {useId,type ReactNode} from 'react';
import {AnatomyStage} from '../lib/anatomy';
import {COLORS as C} from '../theme/tokens';
import type {compileExplanationScore} from '../lib/anatomy-explanation-score';

type Sample=ReturnType<ReturnType<typeof compileExplanationScore>['sample']>;
export const EXPLANATION_FIELD=[64,439,924,1448] as const;
const fonts='Rubik, system-ui, sans-serif';

/** Text and result indicators remain fixed in screen space. Only the single
 * procedural SVG world is framed, never a bitmap or a different copy of the object. */
export function AnatomyExplanation({sample,kicker,children,instrument}:{
  sample:Sample;kicker:string;children:ReactNode;instrument?:ReactNode;
}){
 const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const {x,y,scale}=sample.view;
 const [left,top,right,bottom]=EXPLANATION_FIELD;
 return <AnatomyStage>
  <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img"
    aria-label={sample.caption.join(' ')} fontFamily={fonts}>
   <defs>
    <linearGradient id={uid+'fade'} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
      <stop stopColor="white" stopOpacity="0"/><stop offset=".055" stopColor="white"/>
      <stop offset=".945" stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/>
    </linearGradient>
    <mask id={uid+'field'} maskUnits="userSpaceOnUse" x="0" y="0" width="1080" height="1920">
      <rect x={left} y={top} width={right-left} height={bottom-top} fill={'url(#'+uid+'fade)'}/>
    </mask>
   </defs>
   <rect width="1080" height="1920" fill={C.bg}/>
   <path d="M66 268h45" stroke={C.accent} strokeWidth="5" strokeLinecap="round"/>
   <SvgLabel purpose="chapter-mark" x="128" y="279" fontWeight="650" fontSize="27" letterSpacing="2.1" fill={C.inkSoft}>{kicker}</SvgLabel>
   <FrontalCaption x="63" y="365" fontWeight="750" fontSize="65" fill={C.ink}>{sample.caption[0]}</FrontalCaption>
   {sample.caption[1]&&<FrontalCaption x="66" y="416" fontSize="31" fontWeight="520" fill={C.inkSoft}>{sample.caption[1]}</FrontalCaption>}
   <g mask={'url(#'+uid+'field)'}><g transform={'translate('+x+' '+y+') scale('+scale+')'}>{children}</g></g>
   {instrument}
  </svg>
 </AnatomyStage>;
}
