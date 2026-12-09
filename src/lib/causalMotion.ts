// One authored visual identity across local cuts. Pure frame/time functions; never create a second
// look-alike asset at the cut, or use a timer to mark a result before the result is in the image.
export type Point2=readonly [number,number];
export type CausalCue={trigger:number;payoff:number;readUntil:number};

export const causalProgress=(t:number,a:number,b:number)=>{
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)throw new Error('causal motion needs a positive time range');
  const q=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return q*q*(3-2*q);
};

export function visiblePayoff(t:number,cue:CausalCue){
  if(cue.readUntil<=cue.payoff)throw new Error('visible result needs a hold after the payoff');
  const q=causalProgress(t,cue.trigger,cue.payoff);
  return {progress:q,phase:t<cue.trigger?'before':t<cue.payoff?'change':t<=cue.readUntil?'result':'end'} as const;
}

export function carryContour(source:ReadonlyArray<Point2>,target:ReadonlyArray<Point2>,q:number):Point2[]{
  if(source.length<3||source.length!==target.length)throw new Error('match the same contour and vertex order');
  if(!Number.isFinite(q)||q<0||q>1)throw new Error('contour progress must be 0…1');
  return source.map(([x,y],i)=>[x+(target[i][0]-x)*q,y+(target[i][1]-y)*q]);
}
