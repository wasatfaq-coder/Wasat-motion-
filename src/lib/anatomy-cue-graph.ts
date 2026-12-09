/** Pure seconds from actual narration marks, reusable with Remotion's frame/fps.
 * No tween runtime, DOM clock, globals, or reliance on the previous frame. */
export type CueMark={id:string;seconds:number};
type CuePosition={at:string;offset?:number}|{after:string;offset?:number};
export type CueEvent={id:string;position:CuePosition;duration:number};
export type TimedCue={readonly start:number;readonly end:number};
const key=(id:string)=>typeof id==='string'&&/^[a-z][a-z0-9-]*$/.test(id);
export function compileCueGraph(marks:readonly CueMark[],events:readonly CueEvent[],duration:number):Readonly<Record<string,TimedCue>>{
 if(!Number.isFinite(duration)||duration<=0)throw new Error('need a positive scene duration');
 const all=new Set<string>(),clock=new Map<string,number>(),rules=new Map<string,CueEvent>();
 for(const m of marks){
  if(!key(m.id)||all.has(m.id)||!Number.isFinite(m.seconds)||m.seconds<0||m.seconds>duration)throw new Error('invalid or duplicate cue mark');
  all.add(m.id);clock.set(m.id,m.seconds);
 }
 for(const s of events){
  if(!key(s.id)||all.has(s.id)||!Number.isFinite(s.duration)||s.duration<=0)throw new Error('invalid or duplicate event id');
  all.add(s.id);rules.set(s.id,s);
 }
 const visiting=new Set<string>(),out=new Map<string,TimedCue>();
 const time=(id:string):TimedCue=>{
  const hit=out.get(id);if(hit)return hit;
  if(visiting.has(id))throw new Error('cyclic cue dependency at '+id);
  const event=rules.get(id);if(!event)throw new Error('unknown action '+id);
  visiting.add(id);
  const p=event.position,offset=p.offset??0;
  if(!Number.isFinite(offset)||offset<0)throw new Error('action cannot occur before its word or prerequisite');
  let base:number;
  if('at' in p){
   const m=clock.get(p.at);if(m===undefined)throw new Error('unknown narration mark '+p.at);
   base=m;
  }else{
   base=time(p.after).end;
  }
  const start=base+offset,end=start+event.duration;
  if(end>duration+1e-10)throw new Error('action overflows its scene: '+id);
  const result=Object.freeze({start,end:Math.min(end,duration)});
  visiting.delete(id);out.set(id,result);return result;
 };
 for(const event of events)time(event.id);
 return Object.freeze(Object.fromEntries(out));
}
export function cueProgress(c:TimedCue,seconds:number){
 if(!Number.isFinite(seconds))throw new Error('scene clock must be finite');
 const x=Math.max(0,Math.min(1,(seconds-c.start)/(c.end-c.start)));
 return x*x*(3-2*x);
}

export type SceneActionAnchor =
  | {readonly id:string; readonly kind:'spoken'; readonly word:string}
  | {readonly id:string; readonly kind:'visual'};
type CompiledActionScene = {
  readonly id:string;
  readonly durationInFrames:number;
  readonly audio:string;
  readonly beats:readonly {readonly id:string; readonly frame:number|null; readonly status:string; readonly word:string}[];
};
export type SceneActionPlan = {
  readonly sceneId:string;
  readonly anchors:readonly SceneActionAnchor[];
  readonly events:readonly CueEvent[];
};

/** Bind a visual action/result graph to a built timeline, not to draft timestamps.
 * Frames are scene-local; compositionFps must be the actual Remotion composition rate.
 * This rejects mismatches detectable in timeline metadata, not changed source audio that was
 * never rebuilt/rematched. Rebuild the timeline after audio, script, scene-length or FPS changes.
 */
export function compileSceneActionCues(
 timeline:{readonly fps:number; readonly scenes:readonly CompiledActionScene[]},
 plan:SceneActionPlan,
 compositionFps:number,
):Readonly<Record<string,TimedCue>>{
 const fps=timeline.fps;
 if(!Number.isFinite(fps)||fps<=0||fps!==compositionFps)throw new Error('compiled cue fps does not match composition fps');
 const scenes=timeline.scenes.filter(s=>s.id===plan.sceneId);
 if(scenes.length!==1)throw new Error('missing or duplicate compiled scene '+plan.sceneId);
 const scene=scenes[0];
 if(!Number.isSafeInteger(scene.durationInFrames)||scene.durationInFrames<=0||typeof scene.audio!=='string')
  throw new Error('invalid compiled scene duration or audio mode: '+scene.id);
 const beats=new Map<string,CompiledActionScene['beats'][number]>();
 for(const beat of scene.beats){
  if(!key(beat.id)||beats.has(beat.id))throw new Error('invalid or duplicate compiled anchor '+beat.id);
  beats.set(beat.id,beat);
 }
 const requested=new Set(plan.events.flatMap(event=>'at' in event.position?[event.position.at]:[]));
 const anchors=new Set<string>();
 const marks=plan.anchors.map(anchor=>{
  if(!key(anchor.id)||anchors.has(anchor.id))throw new Error('invalid or duplicate action anchor '+anchor.id);
  anchors.add(anchor.id);
  if(!requested.has(anchor.id))throw new Error('unused action anchor '+anchor.id);
  const beat=beats.get(anchor.id);
  if(!beat||beat.status==='missing'||beat.frame===null)throw new Error('missing compiled anchor '+anchor.id);
  if(!Number.isSafeInteger(beat.frame)||beat.frame<0||beat.frame>=scene.durationInFrames)
   throw new Error('stale or invalid local anchor frame '+anchor.id);
  if(anchor.kind==='spoken'){
   if(!scene.audio||beat.status!=='verified')throw new Error('unverified spoken anchor '+anchor.id);
   if(!anchor.word.trim()||beat.word.normalize('NFC')!==anchor.word.normalize('NFC'))
    throw new Error('stale spoken anchor word '+anchor.id);
  }else if(anchor.kind==='visual'){
   if(scene.audio!==''||beat.status!=='visual'||beat.word!=='')
    throw new Error('visual anchor is not an explicit silent beat '+anchor.id);
  }else{
   throw new Error('invalid anchor kind');
  }
  return {id:anchor.id,seconds:beat.frame/fps};
 });
 for(const id of requested)if(!anchors.has(id))throw new Error('undeclared action anchor '+id);
 return compileCueGraph(marks,plan.events,scene.durationInFrames/fps);
}
