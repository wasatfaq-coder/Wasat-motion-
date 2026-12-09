import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import {AnatomyExplanation} from './AnatomyExplanation';
import {Kit} from '../lib/anatomy';
import * as K from '../vendor/anatomy/iso-kit';
import {accentKey,compileAnatomyAutoDraft,DRAFT_PROJECTION as P,orderedDraftParts,type AnatomyAutoDraft as Draft,type DraftPart,type Point,visibleKey} from '../lib/anatomy-auto-draft';

export type AnatomyAutoDraftProps={draft:Draft};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function Part({p,at,visible,accent}:{p:DraftPart;at:Point;visible:number;accent:number}){
 const [x,y,z]=at,[w,d,h]=p.size;
 const corner=p.shape==='round'?Math.min(w,d)/6:0;
 const outside=p.shape==='disc'?K.extrude(Array.from({length:40},(_,i)=>{
  const a=i*Math.PI/20;return [x+Math.cos(a)*w/2,y+Math.sin(a)*d/2] as K.Plane;
 }),z,h,P,{bevel:Math.min(h*.2,1.4)}):K.slabOf({x:x-w/2,y:y-d/2,w,d,r:corner},z,h,P,7,Math.min(h*.2,1.2));
 const markz=z+h+.08;
 const bolts=p.shape==='disc'?[[0,0] as const]:[[-.31,-.29],[-.31,.29],[.31,-.29],[.31,.29]] as const;
 const decorations=p.marks==='fasteners'?bolts.map(([a,b])=>{
   const o=K.iso([x+a*w,y+b*d,markz],P);
   const r=Math.min(w,d)*.065;
   const notch=K.pathOf([K.iso([x+a*w-r*.6,y+b*d,markz],P),K.iso([x+a*w+r*.6,y+b*d,markz],P)]);
   return `<circle class="iso-line" data-tone="mid" cx="${o[0]}" cy="${o[1]}" r="${r*P.scale}" fill="none"/>`+K.lineSvg(notch,{tone:'faint'});
  }).join(''):p.marks==='grooves'?[-.28,-.14,0,.14,.28].map(a=>K.lineSvg(K.pathOf([
   K.iso([x-w*.33,y+d*a,markz],P),K.iso([x+w*.33,y+d*a,markz],P),
  ]),{tone:'faint'})).join(''):'';
 return <g opacity={clamp(visible)}>
  <Kit svg={K.solidSvg(outside,{tone:'hi',crease:'mid',inner:decorations,flat:p.shape==='plate'})}/>
  {accent>0&&<Kit opacity={clamp(accent)} svg={K.solidSvg(outside,{lit:true,tone:'hi',crease:'mid',inner:decorations})}/>}
 </g>;
}
export function AnatomyAutoDraft({draft}:AnatomyAutoDraftProps){
 const model=useMemo(()=>compileAnatomyAutoDraft(draft),[draft]);
 const sample=model.score.sample(useCurrentFrame());
 const shape=orderedDraftParts(draft.parts,sample.state);
 return <AnatomyExplanation sample={sample} kicker="КАК ЭТО РАБОТАЕТ">
  {shape.map(({part,at})=><Part key={part.id} p={part} at={at} visible={sample.state[visibleKey(part.id)]} accent={sample.state[accentKey(part.id)]}/>)}
 </AnatomyExplanation>;
}
