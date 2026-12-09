import {compileExplanationScore,type Box,type ExplanationBeat} from './anatomy-explanation-score';
import {anatomyProjection} from './anatomy';
import {depthOf,iso,type Projection} from '../vendor/anatomy/iso-kit';

export type Point=readonly [number,number,number];
export type DraftPart={
  id:string; purpose:string; shape:'box'|'round'|'disc'|'plate';
  at:Point; size:Point; initiallyVisible?:boolean;
  marks?:'none'|'fasteners'|'grooves';
  restsOn?:string;
};
export type DraftChange={part:string;kind:'move'|'show'|'cutaway'|'mark';to?:Point};
export type DraftStep={
  id:string; focus:string; question:string; action:string; result:string; heading:string; caption?:string;
  answerTo?:string; handoff?:string; seconds:number; sources:string[]; changes:DraftChange[];
};
export type AnatomyAutoDraft={
  version:1; title:string; maker:string; audience:string; finalAnswer:string; limitSeconds:number;
  sources:{id:string;url:string;locator:string}[]; parts:DraftPart[]; steps:DraftStep[];
};

export const DRAFT_PROJECTION:Projection={...anatomyProjection(50),origin:[0,0]};
const VIEWPORT:Box=[64,439,1016,1490];
const FPS=60;
const key=(s:unknown):s is string=>typeof s==='string'&&/^[a-z][a-z0-9-]{0,39}$/.test(s);
const text=(s:unknown,n=2):s is string=>typeof s==='string'&&s.trim().length>=n;
const canon=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const sameText=(x:string,y:string)=>canon(x)===canon(y);
const v3=(s:unknown):s is Point=>Array.isArray(s)&&s.length===3&&s.every(n=>Number.isFinite(n)&&Math.abs(n)<=2400);
const https=(s:unknown)=>{try{return typeof s==='string'&&new URL(s).protocol==='https:';}catch{return false;}};
const check=(ok:unknown,why:string)=>{if(!ok)throw new Error('Anatomy draft: '+why);};
const field=(bs:Box[],padding:number):Box=>[
  Math.min(...bs.map(b=>b[0]))-padding,Math.min(...bs.map(b=>b[1]))-padding,
  Math.max(...bs.map(b=>b[2]))+padding,Math.max(...bs.map(b=>b[3]))+padding,
];
function projectedBox(part:DraftPart,at:Point):Box{
  const [w,d,h]=part.size,[x,y,z]=at;
  const points=[x-w/2,x+w/2].flatMap(a=>[y-d/2,y+d/2].flatMap(b=>[z,z+h]
    .map(c=>iso([a,b,c],DRAFT_PROJECTION))));
  return [Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),
    Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
}
const vkeys=(id:string)=>['x','y','z'].map(axis=>id+'-position-'+axis);
export const visibleKey=(id:string)=>id+'-visible';
export const accentKey=(id:string)=>id+'-accent';
export function draftPosition(p:DraftPart,s:Record<string,number>):Point{
  const k=vkeys(p.id);
  return [s[k[0]],s[k[1]],s[k[2]]];
}

/** Support surfaces must stay behind the thing resting on them, even
 * when a moving solid's center crosses the projected depth of that surface. */
export function orderedDraftParts(parts:DraftPart[],state:Record<string,number>){
 const rows=parts.map(part=>{
  const at=draftPosition(part,state);
  return {part,at,depth:depthOf([at[0],at[1],at[2]+part.size[2]/2],DRAFT_PROJECTION)};
 }).sort((a,b)=>a.depth-b.depth||a.part.id.localeCompare(b.part.id));
 const ordered:typeof rows=[],seen=new Set<string>();
 while(rows.length){
  const i=rows.findIndex(r=>!r.part.restsOn||seen.has(r.part.restsOn));
  if(i<0)throw new Error('Anatomy draft: cyclic or missing support surface');
  const [row]=rows.splice(i,1);ordered.push(row);seen.add(row.part.id);
 }
 return ordered;
}

/** Deterministic draft compiler. Semantic facts are produced/reviewed by separate roles, not invented by this program. */
export function compileAnatomyAutoDraft(d:AnatomyAutoDraft){
  check(d?.version===1&&text(d.title)&&text(d.maker)&&text(d.audience)&&text(d.finalAnswer,10),'title, maker, audience and answer are required');
  check(Number.isFinite(d.limitSeconds)&&d.limitSeconds>=4&&d.limitSeconds<=180,'set the already agreed Short duration ceiling');
  check(Array.isArray(d.sources)&&d.sources.length>0&&d.sources.length<=50,'record checked source links and exact locators');
  const sourceIds=new Set<string>();
  for(const s of d.sources){
    check(key(s?.id)&&!sourceIds.has(s.id)&&https(s.url)&&text(s.locator,4),'sources must be distinct named HTTPS references with a locator');
    sourceIds.add(s.id);
  }
  check(Array.isArray(d.parts)&&d.parts.length>=2&&d.parts.length<=55,'use 2–55 independently specified SVG parts');
  const parts=new Map<string,DraftPart>(),where=new Map<string,Point>(),shown=new Map<string,number>();
  const initial:Record<string,number>={};
  for(const p of d.parts){
    check(key(p?.id)&&!parts.has(p.id)&&text(p.purpose,7)&&['box','round','disc','plate'].includes(p.shape)&&v3(p.at)&&v3(p.size)&&
      p.size.every(n=>n>=.2&&n<=420)&&(!p.marks||['none','fasteners','grooves'].includes(p.marks)),
      'every part needs unique identity, role, true dimensions and known SVG geometry');
    check(p.shape!=='disc'||Math.abs(p.size[0]-p.size[1])<=.01,'a disc must have the same width and depth');
    check(p.shape!=='plate'||p.size[2]<=.6,'a flat plate is only for intrinsically flat surfaces');
    parts.set(p.id,p);where.set(p.id,p.at);shown.set(p.id,p.initiallyVisible===false?0:1);
    vkeys(p.id).forEach((k,i)=>initial[k]=p.at[i]);
    initial[visibleKey(p.id)]=shown.get(p.id)!;initial[accentKey(p.id)]=0;
  }
  for(const p of d.parts)if(p.restsOn){
    const s=parts.get(p.restsOn);
    check(s&&s.id!==p.id&&Math.abs(s.at[2]+s.size[2]-p.at[2])<.8,p.id+' must actually start on its declared support surface');
  }
  orderedDraftParts(d.parts,initial);
  check(Array.isArray(d.steps)&&d.steps.length>=2&&d.steps.length<=32,'story must contain 2–32 linked causal steps');
  let atFrame=0,prev:DraftStep|undefined;
  const seen=new Set<string>(),marked=new Set<string>(),beats:ExplanationBeat[]=[];
  const brief:{id:string;part:string;from:number;through:number;question:string;action:string;result:string}[]=[];
  for(const t of d.steps){
    const widthInFrames=Math.round(t?.seconds*FPS);
    check(key(t?.id)&&!seen.has(t.id)&&parts.has(t.focus)&&text(t.heading)&&text(t.question,8)&&text(t.action,8)&&text(t.result,8)&&
      !sameText(t.action,t.result)&&Number.isFinite(t.seconds)&&widthInFrames>=150&&widthInFrames<=1200,
      'each step needs timed, separate question / action / visible result and a focus part');
    check(Array.isArray(t.sources)&&t.sources.length>0&&t.sources.every(id=>sourceIds.has(id)),t.id+' needs checked source IDs');
    check(!prev?!t.answerTo:t.answerTo===prev.id&&(t.focus===prev.focus||text(t.handoff,12)),t.id+' must answer the previous step and identify any handoff');
    check(Array.isArray(t.changes)&&t.changes.length>0&&t.changes.length<=8,t.id+' needs observable action');
    const begin=atFrame/FPS,until=(atFrame+widthInFrames)/FPS;
    const timing={start:begin+Math.max(.35,t.seconds*.13),end:begin+t.seconds*.70};
    const active=new Set<string>();
    const moves:ExplanationBeat['changes'][number][]=[];
    const before=new Map(where),used=new Set<string>();
    let changedFocus=false,nonDecorative=false;
    for(const ch of t.changes){
      check(ch&&parts.has(ch.part)&&['move','show','cutaway','mark'].includes(ch.kind)&&!used.has(ch.part+'-'+ch.kind),t.id+' has invalid or duplicate action');
      active.add(ch.part);used.add(ch.part+'-'+ch.kind);
      if(ch.part===t.focus&&ch.kind!=='mark')changedFocus=true;
      if(ch.kind==='move'){
        const start=where.get(ch.part)!;
        check(v3(ch.to)&&ch.to.some((n,i)=>Math.abs(n-start[i])>=1.2),t.id+' must move the named part visibly');
        const dest=ch.to!, part=parts.get(ch.part)!;
        if(part.restsOn){
          const support=parts.get(part.restsOn)!,s=where.get(part.restsOn)!;
          check(Math.abs(s[2]+support.size[2]-dest[2])<.8&&[0,1].every(i=>Math.abs(dest[i]-s[i])+part.size[i]/2<=support.size[i]/2+.5),
            t.id+' moves a supported part off its surface; model a real lift or different support');
        }
        vkeys(ch.part).forEach((k,i)=>{if(start[i]!==dest[i])moves.push({channel:k,to:dest[i],timing});});
        where.set(ch.part,dest);nonDecorative=true;
      }else if(ch.kind==='mark'){
        check(!marked.has(ch.part),t.id+' cannot repeat an unchanged highlight');marked.add(ch.part);
        moves.push({channel:accentKey(ch.part),to:1,timing});
      }else{
        const target=ch.kind==='cutaway'?0:1;
        check(shown.get(ch.part)!==target,t.id+' cannot show or cut away the same state again');
        shown.set(ch.part,target);moves.push({channel:visibleKey(ch.part),to:target,timing});nonDecorative=true;
      }
    }
    check(nonDecorative&&changedFocus,t.id+' must change the focal part; titles, camera or highlight alone do not count');
    const witnesses=[...active].map(id=>({part:id,box:field([projectedBox(parts.get(id)!,before.get(id)!),
      projectedBox(parts.get(id)!,where.get(id)!)],1)}));
    const framed=field(witnesses.map(w=>w.box),28);
    beats.push({id:t.id,until,caption:[t.heading,t.caption],view:{field:framed,visible:witnesses,zoomLimit:8},
      visibleResult:[t.focus],changes:moves,handoff:prev?{kind:'cut',answerTo:prev.id}:undefined});
    brief.push({id:t.id,part:t.focus,from:atFrame,through:atFrame+widthInFrames-1,question:t.question,action:t.action,result:t.result});
    prev=t;atFrame+=widthInFrames;seen.add(t.id);
  }
  check(atFrame<=Math.floor(d.limitSeconds*FPS),'draft exceeds the chosen duration limit');
  const score=compileExplanationScore({fps:FPS,viewport:VIEWPORT,initial,beats,witnessPixels:20});
  return {score,brief};
}
