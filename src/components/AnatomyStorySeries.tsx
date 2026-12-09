import type {ReactNode} from 'react';
import {compilePrediction,compileTransfers,predictionAt,transfersAt,VisualPayload} from '../lib/anatomy-story-series';

type CompiledPiece<T extends VisualPayload>=ReturnType<typeof compileTransfers<T>>[number];
type Travel<T extends VisualPayload>=ReturnType<typeof transfersAt<T>>[number];

/** The same SVG drawer is called once per piece, before, during and after the handoff.
 * Never replace the received part with an illustration or use crossfade to hide a swap. */
export function TrackedHandoffs<T extends VisualPayload>({pieces,seconds,draw}:{
 pieces:readonly CompiledPiece<T>[];seconds:number;draw:(payload:T,track:Travel<T>)=>ReactNode;
}){
 return <>{transfersAt(pieces,seconds).map(t=>{
  const p=t.position;
  return <g key={t.id} data-continuity-id={t.id} data-receiver={t.receiver} data-handoff={t.phase}
    transform={`translate(${p.x} ${p.y}) rotate(${p.angle}) scale(${p.scale})`}>
      {draw(t.payload,t)}
  </g>;
 })}</>;
}

/** Draw both cases with the same renderer/controls. The answer is unavailable until its cue.
 * The caller authors the visual action; showing the callback is not evidence that it is readable. */
export function PredictionOpening<T extends VisualPayload>({plan,seconds,drawCase,drawQuestion}:{
 plan:ReturnType<typeof compilePrediction<T>>;seconds:number;
 drawCase:(value:T,fixed:typeof plan.fixed,label:'before'|'after',outcome:string|null)=>ReactNode;
 drawQuestion?:(q:string)=>ReactNode;
}){
 const s=predictionAt(plan,seconds);
 if(s.phase==='hidden')return null;
 return <g data-opening={s.phase}>
   {drawCase(s.before,s.fixed,'before',s.outcomes?.[0]??null)}
   {drawCase(s.after,s.fixed,'after',s.outcomes?.[1]??null)}
   {s.showQuestion&&drawQuestion?.(plan.question)}
 </g>;
}
