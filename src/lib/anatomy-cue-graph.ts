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
