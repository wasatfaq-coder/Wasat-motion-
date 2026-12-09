/** Domain-independent, deterministic state for SVG handoffs and opening experiments.
 * Times are composition seconds; pass frame/fps from Remotion at the boundary. */
export type VisualPayload=null|boolean|number|string|readonly VisualPayload[]|{readonly [k:string]:VisualPayload};
export type Pose2D={readonly x:number;readonly y:number;readonly scale:number;readonly angle:number};
type Fields<V>={readonly [k:string]:V};
const finite=(x:number)=>Number.isFinite(x);
const key=(x:string)=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const expected=(ok:boolean,msg:string)=>{if(!ok)throw new Error(msg);};
const smooth=(x:number)=>{const a=clamp(x);return a*a*(3-2*a);};
const mix=(a:number,b:number,q:number)=>a+(b-a)*q;

/** Stable and reversible, not a hash. Limited to authored JSON, never pixels/URLs as media. */
export function visualSignature(payload:VisualPayload):string{
 if(payload===null||typeof payload==='string'||typeof payload==='boolean')return JSON.stringify(payload);
 if(typeof payload==='number'){
  expected(finite(payload),'visual data must be finite');
  return JSON.stringify(payload);
 }
 if(Array.isArray(payload))return '['+payload.map(visualSignature).join(',')+']';
 expected(payload!==undefined&&typeof payload==='object'&&(Object.getPrototypeOf(payload)===Object.prototype||Object.getPrototypeOf(payload)===null),
  'a visual payload must be plain JSON');
 const fields=payload as Fields<VisualPayload>;
 return '{'+Object.keys(fields).sort().map(k=>JSON.stringify(k)+':'+visualSignature(fields[k])).join(',')+'}';
}

function freezeCopy<T extends VisualPayload>(v:T):T{
 const copy=JSON.parse(visualSignature(v)) as T;
 const freeze=(x:VisualPayload):void=>{
  if(x&&typeof x==='object'){ for(const leaf of Object.values(x))freeze(leaf);Object.freeze(x); }
 };
 freeze(copy);return copy;
}
function pose(x:Pose2D){
 expected([x.x,x.y,x.scale,x.angle].every(finite)&&x.scale>0,'output and input anchors need finite coordinates, rotation and positive scale');
 return Object.freeze({...x});
}
type RailPoint=readonly [number,number];

export type TransferPiece<T extends VisualPayload>={
 id:string; receiver:string; payload:T; source:Pose2D; destination:Pose2D;
 visibleFrom:number; depart:number; arrive:number; holdUntil:number;
 via?:readonly RailPoint[];
};
type Compiled<T extends VisualPayload>=Readonly<Omit<TransferPiece<T>,'via'>&{signature:string;via:readonly RailPoint[]}>;
export function compileTransfers<T extends VisualPayload>(pieces:readonly TransferPiece<T>[]):readonly Compiled<T>[]{
 expected(pieces.length>0,'define at least one piece to hand off');
 const ids=new Set<string>(),slots=new Set<string>();
 return Object.freeze(pieces.map(p=>{
  expected(key(p.id)&&!ids.has(p.id),'piece needs a unique stable id');
  expected(key(p.receiver)&&!slots.has(p.receiver),'each piece needs its own receiver slot');
  expected([p.visibleFrom,p.depart,p.arrive,p.holdUntil].every(finite)&&0<=p.visibleFrom&&p.visibleFrom<=p.depart&&p.depart<p.arrive&&p.arrive<p.holdUntil,
   'expected visibleFrom ≤ depart < arrive < holdUntil');
  const source=pose(p.source),destination=pose(p.destination),payload=freezeCopy(p.payload);
  const via=Object.freeze((p.via??[]).map(([x,y])=>{expected(finite(x)&&finite(y),'invalid intermediate anchor');return Object.freeze([x,y] as const);}));
  ids.add(p.id);slots.add(p.receiver);
  return Object.freeze({...p,source,destination,payload,via,signature:visualSignature(payload)});
 }));
}
const rail=(a:Pose2D,b:Pose2D,via:readonly RailPoint[],q:number)=>{
 const points:readonly RailPoint[]=[[a.x,a.y],...via,[b.x,b.y]];
 const distances=points.slice(1).map(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1]));
 let d=q*distances.reduce((x,y)=>x+y,0),i=0;
 while(i<distances.length-1&&d>distances[i])d-=distances[i++];
 const p=points[i],n=points[i+1],r=distances[i]?d/distances[i]:0;
 return {x:mix(p[0],n[0],r),y:mix(p[1],n[1],r),scale:mix(a.scale,b.scale,q),angle:mix(a.angle,b.angle,q)};
};
export function transfersAt<T extends VisualPayload>(pieces:readonly Compiled<T>[],seconds:number){
 expected(finite(seconds),'time must be finite');
 return pieces.flatMap(p=>{
  if(seconds<p.visibleFrom||seconds>p.holdUntil)return [];
  const q=smooth((seconds-p.depart)/(p.arrive-p.depart));
  const phase=seconds<p.depart?'source':seconds<p.arrive?'moving':'received';
  const position=q===0?p.source:q===1?p.destination:rail(p.source,p.destination,p.via,q);
  return [{id:p.id,receiver:p.receiver,payload:p.payload,signature:p.signature,phase,position}] as const;
 });
}

type Experiment<T extends VisualPayload>={
 subject:string;question:string;varyId:string;
 fixed:Fields<VisualPayload>;
 before:{value:T;outcome:string};after:{value:T;outcome:string};
 visibleAt:number;askAt:number;revealAt:number;holdUntil:number;
};
const canonical=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function compilePrediction<T extends VisualPayload>(p:Experiment<T>){
 expected(key(p.subject)&&key(p.varyId)&&canonical(p.question).length>0,'opening needs a subject, variable and actual viewer question');
 expected(Object.keys(p.fixed).length>0&&!Object.prototype.hasOwnProperty.call(p.fixed,p.varyId),'explicitly name controls that stay fixed; do not put the changed parameter here');
 expected(visualSignature(p.before.value)!==visualSignature(p.after.value),'opening must change exactly one declared variable');
 expected(canonical(p.before.outcome)!==canonical(p.after.outcome)&&!!canonical(p.before.outcome)&&!!canonical(p.after.outcome),'shown outcomes must differ');
 expected([p.visibleAt,p.askAt,p.revealAt,p.holdUntil].every(finite)&&0<=p.visibleAt&&p.visibleAt<=p.askAt&&p.askAt<p.revealAt&&p.revealAt<p.holdUntil,'show case → ask → reveal → hold');
 return Object.freeze({...p,fixed:freezeCopy(p.fixed),
  before:Object.freeze({...p.before,value:freezeCopy(p.before.value)}),
  after:Object.freeze({...p.after,value:freezeCopy(p.after.value)})});
}
export function predictionAt<T extends VisualPayload>(p:ReturnType<typeof compilePrediction<T>>,seconds:number){
 expected(finite(seconds),'time must be finite');
 const visible=seconds>=p.visibleAt&&seconds<=p.holdUntil;
 const phase=!visible?'hidden':seconds<p.askAt?'observe':seconds<p.revealAt?'predict':'compare';
 return {phase,revealed:phase==='compare',showQuestion:phase==='predict'||phase==='compare',
  fixed:p.fixed,before:p.before.value,after:p.after.value,
  outcomes:phase==='compare'?[p.before.outcome,p.after.outcome] as const:null};
}
