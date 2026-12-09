const value=(s)=>typeof s==='string'&&s.trim().length>0;
const arr=(s)=>Array.isArray(s)?s:[];
const meaningful=new Set(['change','selection','transfer','reveal','transform','result']);
const zones=new Set(['upper','middle','lower']);
const normalize=(s)=>String(s).trim().toLowerCase().replace(/\s+/gu,' ');

/** Production block: planned events, not nominal cuts. Independent review determines whether the result is in the pixel output. */
export function checkEventDirection(reg,timeline,add){
  if(reg?.eventDirection?.required!==true)return;
  const fail=(m)=>add('error','event direction: '+m);
  const shots=arr(timeline?.scenes);
  if(!shots.length)return;
  const fps=timeline.fps;
  if(!Number.isFinite(fps)||fps<=0){fail('a positive timeline fps is required');return;}
  if(reg?.anatomyStyle?.required!==true)fail('enable the final Anatomy visual review');
  const present=reg.eventDirection.scenes??{};
  for(const [i,s] of shots.entries()){
    const entry=present[s.id];
    const label='scene '+s.id;
    if(!value(entry?.focalSubject)||!arr(entry?.events).length){
      fail(label+' needs a focal subject and visible events');continue;
    }
    if(reg.eventDirection.verticalStaging===true){
      const c=entry.composition;
      if(!zones.has(c?.leadZone)||!zones.has(c?.resultZone)||!value(c?.handoff)){
        fail(label+' needs the opening zone, result zone and visible vertical handoff');
      }else if(c.leadZone===c.resultZone&&!value(c.stayWhy)){
        fail(label+' needs a reason to keep the action and result in one zone');
      }
    }
    if(i>0&&(entry.bridge?.from!==shots[i-1].id||!value(entry.bridge?.anchor)||!value(entry.bridge?.effect)))
      fail(label+' must carry an object, result or visual cue from the preceding scene');
    const end=s.durationInFrames;
    const ids=new Set();
    let previous=-1,first=Infinity;
    for(const beat of entry.events){
      if(!value(beat?.id)||ids.has(beat.id)||!meaningful.has(beat.kind)||!value(beat.input)||!value(beat.action)||!value(beat.result)){
        fail(label+' needs a unique event with an input, meaningful action and visible result');continue;
      }
      ids.add(beat.id);
      if(normalize(beat.action)===normalize(beat.result))fail(label+'/'+beat.id+' repeats the action instead of showing an effect');
      if(!Number.isSafeInteger(beat.frame)||!Number.isSafeInteger(beat.resultFrame)||
        beat.frame<0||beat.frame<previous||beat.resultFrame<beat.frame||beat.resultFrame>=end){
        fail(label+'/'+beat.id+' needs ordered frames inside the scene');continue;
      }
      previous=beat.frame;first=Math.min(first,beat.frame);
    }
    if(i===0&&first>fps)fail('show the first visual event during the opening second');
  }
}
