import type {TimedCue} from './anatomy-cue-graph';

export type Box=readonly [number,number,number,number];
export type Witness={part:string;box:Box};
export type View={
  readonly field:Box;
  readonly visible:readonly Witness[];
  readonly zoomLimit?:number;
};
type Movement={
  readonly channel:string;
  readonly to:number;
  readonly timing:TimedCue;
  readonly ease?:'linear'|'smooth';
};
export type ExplanationBeat={
  readonly id:string;
  readonly until:number;
  readonly caption:readonly [string,string?];
  readonly view:View;
  readonly visibleResult:readonly string[];
  /** Overrides the default (same part in both phases) for a visible transfer
   * from one registered part to another. These are hypotheses to review, not
   * mechanically inferred causal relationships. */
  readonly evidenceLinks?:readonly {readonly actionPart:string;readonly resultPart:string}[];
  readonly changes:readonly Movement[];
  readonly handoff?:{readonly kind:'follow';readonly part:string;readonly seconds:number}|
    {readonly kind:'cut';readonly answerTo:string};
};
type Camera={x:number;y:number;scale:number};
type AnatomyScoreOptions={
  readonly fps:number;
  readonly viewport:Box;
  readonly initial:Readonly<Record<string,number>>;
  readonly beats:readonly ExplanationBeat[];
  /** A result must be readable after it changes, independent of the scene's duration. */
  readonly resultHold?:number;
  /** A witnessed result should remain recognizable at phone resolution (one third native scale). */
  readonly witnessPixels?:number;
};

const key=(v:string)=>typeof v==='string'&&/^[a-z][a-z0-9-]*$/.test(v);
const box=(b:Box)=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]<b[2]&&b[1]<b[3];
const width=(b:Box)=>b[2]-b[0],height=(b:Box)=>b[3]-b[1];
const center=(b:Box)=>[(b[0]+b[2])/2,(b[1]+b[3])/2] as const;
const contains=(a:Box,b:Box)=>a[0]<=b[0]&&a[1]<=b[1]&&a[2]>=b[2]&&a[3]>=b[3];
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(t:number)=>t*t*t*(10+t*(-15+6*t));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const camera=(view:View,viewport:Box):Camera=>{
  const [x,y]=center(view.field),[vx,vy]=center(viewport);
  const scale=Math.min(width(viewport)/width(view.field),height(viewport)/height(view.field),view.zoomLimit??Infinity);
  return {x:vx-x*scale,y:vy-y*scale,scale};
};

export function projectWitness(rect:Box,c:Camera):Box{
  return [rect[0]*c.scale+c.x,rect[1]*c.scale+c.y,rect[2]*c.scale+c.x,rect[3]*c.scale+c.y];
}

/** Playback compiler for authored, causally connected plans. A shot never owns a
 * duplicate object model. All views read the same pure action state, including
 * absolute verified cues produced by compileSceneActionCues. */
export function compileExplanationScore({fps,viewport,initial,beats,resultHold=.36,witnessPixels=12}:AnatomyScoreOptions){
  if(!Number.isSafeInteger(fps)||fps<=0||!box(viewport)||!beats.length||
    !Number.isFinite(resultHold)||resultHold<.25||!Number.isFinite(witnessPixels)||witnessPixels<=0)
    throw new Error('need a timed explanation with a vertical graphics region and legibility bounds');
  const ids=new Set<string>();
  const values=new Map<string,number>(Object.entries(initial));
  if(!values.size||[...values].some(([k,v])=>!key(k)||!Number.isFinite(v)))throw new Error('invalid model channels');
  const tracks: {from:number; spec:Movement}[]=[];
  const compiled:{beat:ExplanationBeat;from:number;camera:Camera;previous?:Camera}[]=[];
  let from=0;
  for(const beat of beats){
    const err=(m:string):never=>{throw new Error(beat.id+' — '+m);};
    if(!key(beat.id)||ids.has(beat.id)||!Number.isFinite(beat.until)||beat.until<=from||
      Math.abs(Math.round(beat.until*fps)-beat.until*fps)>1e-6||!beat.caption[0]?.trim())err('invalid or duplicate timed beat');
    ids.add(beat.id);
    const v=beat.view;
    if(!box(v.field)||!v.visible.length||v.zoomLimit!==undefined&&(!Number.isFinite(v.zoomLimit)||v.zoomLimit<=0))
      err('build a camera from declared part bounds');
    const seen=new Set<string>(), c=camera(v,viewport);
    for(const w of v.visible){
      if(!key(w.part)||seen.has(w.part)||!box(w.box)||!contains(v.field,w.box))err('every camera witness must be distinct and inside the declared field');
      seen.add(w.part);
    }
    if(!beat.visibleResult.length||beat.visibleResult.some(p=>!seen.has(p)))err('name visible structures that show the result');
    const links=beat.evidenceLinks;
    if(links!==undefined&&(!Array.isArray(links)||!links.length||
      links.some(link=>!link||!beat.visibleResult.includes(link.actionPart)||!beat.visibleResult.includes(link.resultPart))||
      new Set(links.map(l=>l.actionPart+'/'+l.resultPart)).size!==links.length))
      err('link only the registered witness parts for the visible action and result');
    for(const name of beat.visibleResult){
      const witness=v.visible.find(w=>w.part===name)!;
      const projected=projectWitness(witness.box,c);
      if(Math.min(width(projected),height(projected))/3<witnessPixels)err(name+' is too small to read at 360×640');
    }
    const last=compiled[compiled.length-1];
    let settle=from;
    if(!last&&beat.handoff||last&&!beat.handoff)err('every interior beat needs an explicit same-object follow or causal cut');
    if(beat.handoff&&beat.handoff.kind!=='follow'&&beat.handoff.kind!=='cut')
      err('unsupported handoff kind: declare follow or cut');
    if(beat.handoff?.kind==='follow'){
      const d=beat.handoff.seconds,p=beat.handoff.part;
      const a=last?.beat.view.visible.find(w=>w.part===p)?.box;
      const b=v.visible.find(w=>w.part===p)?.box;
      if(!last||!a||!b||a.some((pixel,i)=>Math.abs(pixel-b[i])>1e-6)||
        !Number.isFinite(d)||d<1/fps||d>=beat.until-from)
        err('a continuous move must carry the same registered part at the same world bounds in both views');
      settle+=d;
    }else if(beat.handoff?.kind==='cut'&&beat.handoff.answerTo!==last?.beat.id)err('the cut must answer the previous beat');
    const used=new Set<string>();
    for(const a of beat.changes){
      const prev=values.get(a.channel);
      if(prev===undefined||used.has(a.channel)||!Number.isFinite(a.to)||a.to===prev)err('register a distinct, observable action delta, not a camera-only beat');
      const {start,end}=a.timing;
      if(!Number.isFinite(start)||!Number.isFinite(end)||start<settle-1e-8||
        end-start<2/fps-1e-8||end>beat.until-resultHold+1e-8)
        err('show the initial state, play the action after the camera settles, and leave time to see the result');
      used.add(a.channel);
      tracks.push({from:prev!,spec:a});
      values.set(a.channel,a.to);
    }
    if(!used.size)err('a beat needs visible action; changing the caption alone does not count');
    compiled.push({beat,from,camera:c,previous:last?.camera});
    from=beat.until;
  }
  const totalFrames=Math.round(from*fps);
  const sample=(frame:number)=>{
    if(!Number.isSafeInteger(frame)||frame<0||frame>=totalFrames)throw new RangeError('frame outside explanation');
    const at=frame/fps;
    const i=compiled.findIndex((shot,j)=>j===compiled.length-1||frame<Math.round(shot.beat.until*fps));
    const s=compiled[i], q=s.beat.handoff;
    const state:Record<string,number>={...initial};
    for(const a of tracks){
      if(at<a.spec.timing.start)continue;
      const f=clamp((at-a.spec.timing.start)/(a.spec.timing.end-a.spec.timing.start));
      state[a.spec.channel]=mix(a.from,a.spec.to,a.spec.ease==='linear'?f:ease(f));
    }
    const u=q?.kind==='follow'?ease(clamp((at-s.from)/q.seconds)):1;
    const prev=s.previous??s.camera, dst=s.camera;
    const view={x:mix(prev.x,dst.x,u),y:mix(prev.y,dst.y,u),scale:mix(prev.scale,dst.scale,u)};
    const phase=s.beat.changes.every(change=>at<change.timing.start)
      ?'before':s.beat.changes.every(change=>at>=change.timing.end)?'result':'action';
    return {beat:s.beat.id,at,phase,state,view,caption:s.beat.caption};
  };
  const reviewFrames=compiled.map(({beat,camera})=>{
    const start=Math.min(...beat.changes.map(a=>a.timing.start));
    const end=Math.max(...beat.changes.map(a=>a.timing.end));
    const f0=Math.floor(start*fps+1e-8),f2=Math.ceil(end*fps-1e-8);
    const longest=beat.changes.reduce((a,b)=>a.timing.end-a.timing.start>=b.timing.end-b.timing.start?a:b);
    const f1=Math.max(f0+1,Math.min(f2-1,Math.round((longest.timing.start+longest.timing.end)/2*fps)));
    const endOfBeat=Math.round(beat.until*fps)-1;
    const holdFrame=Math.min(endOfBeat,f2+Math.max(1,Math.floor(.18*fps)));
    const actionFrames=[f1,f1+1<f2?f1+1:f1-1].filter(f=>f>f0&&f<f2).sort((a,b)=>a-b);
    const evidenceLinks=beat.evidenceLinks??beat.visibleResult.map(part=>({actionPart:part,resultPart:part}));
    return {beat:beat.id,frames:[f0,f1,f2] as const,actionFrames,holdFrame,evidenceLinks,
      witnesses:beat.visibleResult.map(part=>({part,box:projectWitness(beat.view.visible.find(w=>w.part===part)!.box,camera)}))};
  });
  return {fps,totalFrames,sample,reviewFrames} as const;
}
