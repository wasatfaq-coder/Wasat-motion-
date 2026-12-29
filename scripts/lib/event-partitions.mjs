// Extended QA evaluates each explicit event in its own non-overlapping time
// partition. A scene remains one render/voice asset; these are review-only views.
const key=x=>typeof x==='string' && /^[a-z0-9][a-z0-9_-]*$/.test(x);
export const hasEventPartitions=plan=>Array.isArray(plan?.beats)&&plan.beats.some(b=>Object.hasOwn(b,'events'));
const list=x=>Array.isArray(x)?x:[];
const frame=(value,fps)=>Math.round(value*fps);
const shifted=(object,offset,fields)=>Object.fromEntries(Object.entries(object).map(([k,v])=>[k,fields.includes(k)&&Number.isFinite(v)?v-offset:v]));
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.trim()===b.trim()&&a.trim().length>0;
const changeKinds=new Set(['change','selection','transfer','reveal','transform','result']);

// The plan-only audit and sound proposal tools must also see every event.
// Timeline and register binding is checked separately by partitionEvents.
export function flattenDirectingEvents(plan) {
  if(!hasEventPartitions(plan))return plan;
  const beats=[],sceneIds=new Set(),fps=plan.fps;
  if(!Number.isSafeInteger(fps)||fps<=0)throw Error('Invalid event partition fps');
  let prior=null;
  for(const scene of plan.beats){
    if(!key(scene.id)||sceneIds.has(scene.id))throw Error('Missing or duplicate directing scene ID');
    sceneIds.add(scene.id);
    const multi=Object.hasOwn(scene,'events'),items=multi?scene.events:[scene];
    if(!Array.isArray(items)||!items.length||(multi&&items.length<2)||new Set(items.map(x=>x?.id)).size!==items.length)
      throw Error(scene.id+': invalid event inventory');
    let cursor=frame(scene.startSeconds,fps);
    for(const [j,item] of items.entries()){
      if(multi&&(!key(item?.id)||!Number.isSafeInteger(cursor)||frame(item.startSeconds,fps)!==cursor||
        !Number.isSafeInteger(frame(item.endSeconds,fps))||frame(item.endSeconds,fps)<=cursor))
        throw Error(scene.id+': event partitions must cover the scene without gaps or overlap');
      cursor=frame(item.endSeconds,fps);
      const {actionCue,resultCue,...review}=item;
      const id=multi?scene.id+'/'+item.id:scene.id;
      let h=item.handoff??(j===0?scene.handoff:undefined);
      if(h?.kind==='cut'&&h.answerTo===prior?.scene)h={...h,answerTo:prior.id};
      beats.push({...review,id,handoff:h,...(multi?{eventScene:scene.id,eventFinal:j===items.length-1}:{})});
      prior={id,scene:scene.id};
    }
    if(multi&&cursor!==frame(scene.endSeconds,fps))throw Error(scene.id+': missing event partition tail');
  }
  const payoff=plan.payoff?.beat===plan.beats.at(-1)?.id?{...plan.payoff,beat:beats.at(-1).id}:plan.payoff;
  return {...plan,beats,payoff};
}

export function partitionEvents(timeline,plan,refs,register) {
  if(!hasEventPartitions(plan))return {timeline,plan,refs,register,meta:new Map()};
  if(!Array.isArray(timeline.scenes)||timeline.scenes.length!==plan.beats.length||timeline.fps!==plan.fps)
    throw Error('Incomplete scene plan or different frame rates');
  const fps=timeline.fps, scenes=[],refMap={},meta=new Map(),dir={};
  if(!Number.isSafeInteger(fps)||fps<=0)throw Error('Invalid event partition fps');
  let cursor=0;
  for(const [index,s] of timeline.scenes.entries()){
    const b=plan.beats[index],fail=msg=>{throw Error(s.id+': '+msg);};
    if(s.id!==b.id||cursor!==s.from||frame(b.startSeconds,fps)!==s.from||
       frame(b.endSeconds,fps)!==s.from+s.durationInFrames||!refs[s.id])
      fail('scene/event partition envelope mismatch');
    cursor+=s.durationInFrames;
    const source=register?.eventDirection?.scenes?.[s.id];
    if(!Object.hasOwn(b,'events')){
      scenes.push(s);refMap[s.id]=refs[s.id];
      if(register)dir[s.id]=source;
      continue;
    }
    const items=b.events;
    if(!Array.isArray(items)||items.length<2||new Set(items.map(e=>e?.id)).size!==items.length||
      items.some(e=>!key(e?.id)))fail('explicit events require at least two unique event IDs');
    if(register && (!Array.isArray(source?.events)||source.events.length!==items.length||
      source.events.some((e,j)=>e?.id!==items[j].id)||
      list(source.referenceBeats).filter(r=>r?.kind==='change').length!==items.length||
      list(source.speechCues).length!==items.length*2))
      fail('declared event inventory, reference beats or speech cues disagree');
    if(!Array.isArray(s.beats)||s.beats.length!==items.length*2||
      new Set(s.beats.map(k=>k?.id)).size!==s.beats.length)
      fail('every event must own exactly two unique timeline cues');
    const words=s.pages.flatMap(p=>p.words??[]);
    const consumedPages=new Set(),consumedWords=new Set(),consumedSounds=new Set();
    let next=0;
    for(const [j,item] of items.entries()){
      const id=s.id+'/'+item.id,from=frame(item.startSeconds,fps)-s.from,
        end=frame(item.endSeconds,fps)-s.from,duration=end-from;
      if(from!==next||!Number.isSafeInteger(end)||duration<4||end>s.durationInFrames)
        fail('event partitions must cover the entire scene without gaps or overlap');
      next=end;
      const [a,z]=s.beats.slice(j*2,j*2+2);
      if(a.id!==item.actionCue||z.id!==item.resultCue||
        !Number.isSafeInteger(a.frame)||!Number.isSafeInteger(z.frame)||
        a.frame<=from||a.frame>=z.frame||z.frame+Math.ceil(fps*.36)>=end||
        frame(item.actionSeconds,fps)!==s.from+a.frame||frame(item.resultSeconds,fps)!==s.from+z.frame||
        item.frames?.[0]!==s.from+from||item.frames?.[1]<s.from+a.frame||
        item.frames?.[2]!==s.from+z.frame||item.holdFrame!==s.from+end-1)
        fail('event action/result cue, setup or hold disagrees: '+item.id);
      if(!Array.isArray(item.changes)||!item.changes.some(c=>c?.channel===item.actionPart&&
        typeof c?.property==='string'&&!['camera','pan','zoom','cut','caption','camera-only'].includes(c.property))||
        !same(item.after,item.result)||same(item.before,item.result)||same(item.action,item.result))
        fail('event must have distinct action/result and a non-camera change on the named part: '+item.id);
      // A word cannot be attributed to two event partitions. For narration, a
      // page may span a cut but its actual word intervals may not. Silent
      // caption fragments must be authored separately at the boundary.
      const pages=s.pages.flatMap((p,k)=>{
        if(s.audio){
          const selected=p.words.filter(w=>w.startFrame>=from&&w.startFrame<end);
          if(selected.some(w=>w.endFrame>end))fail('word crosses event boundary: '+item.id);
          if(!selected.length)return [];
          const copied=selected.map(w=>{const wi=words.indexOf(w);if(consumedWords.has(wi))fail('duplicate word inventory');
            consumedWords.add(wi);return shifted(w,from,['startFrame','endFrame']);});
          return [{...shifted(p,from,['startFrame','endFrame']), text:selected.map(w=>w.text).join(' '),words:copied}];
        }
        if(!(p.startFrame>=from&&p.startFrame<end))return [];
        if(p.endFrame>end||consumedPages.has(k))fail('silent caption crosses event boundary: '+item.id);
        consumedPages.add(k);
        return [{...shifted(p,from,['startFrame','endFrame']),words:list(p.words).map(w=>shifted(w,from,['startFrame','endFrame']))}];
      });
      const localWords=words.filter(w=>w.startFrame>=from&&w.startFrame<end);
      const localCues=[a,z].map(k=>{
        const cue=shifted(k,from,['frame']);
        if(s.audio){const idx=localWords.indexOf(words[k.wordIndex]);if(idx<0)fail('spoken cue is outside its event');
          cue.wordIndex=idx;}
        return cue;
      });
      const sfx=list(s.sfx).flatMap((sound,k)=>{
        if(sound.frame<from||sound.frame>=end)return [];
        if(sound.peakFrame!=null&&(sound.peakFrame<from||sound.peakFrame>=end))fail('sound peak crosses event boundary');
        consumedSounds.add(k);return [shifted(sound,from,['frame','peakFrame'])];
      });
      if(!pages.length)fail('event has no caption/word coverage: '+item.id);
      scenes.push({...s,id,from:s.from+from,durationInFrames:duration,beats:localCues,pages,sfx});
      refMap[id]=refs[s.id];
      meta.set(id,{scene:s.id,event:item.id,final:j===items.length-1});
      if(register){
        const e=source.events[j],r=list(source.referenceBeats).filter(v=>v?.kind==='change'&&v.event===e.id),
          cues=list(source.speechCues).filter(c=>c?.event===e.id);
        if(!changeKinds.has(e.kind)||!same(e.input,item.before)||!same(e.action,item.action)||!same(e.result,item.result)||
          e.frame!==a.frame||e.resultFrame!==z.frame||e.change?.visibleThrough!==end-1||
          r.length!==1||r[0].from!==from||r[0].through!==end-1||
          cues.length!==2||cues[0].phase!=='action'||cues[1].phase!=='result'||
          cues[0].frame!==a.frame||cues[1].frame!==z.frame||cues.some(c=>c.through!==end-1)||
          (s.audio&&(!same(cues[0].words,a.word)||!same(cues[1].words,z.word))))
          fail('registered event or per-phase evidence differs: '+item.id);
        dir[id]={events:[{...shifted(e,from,['frame','resultFrame']),change:shifted(e.change,from,['visibleThrough']),
          resultWitness:shifted(e.resultWitness??{},from,['notBefore'])}]};
      }
    }
    if(next!==s.durationInFrames||consumedSounds.size!==list(s.sfx).length||
      (s.audio?consumedWords.size!==words.length:consumedPages.size!==s.pages.length))
      fail('incomplete caption, sound or event partitions');
  }
  if(cursor!==timeline.totalFrames)throw Error('Missing timeline tail');
  return {timeline:{...timeline,scenes},plan:flattenDirectingEvents(plan),refs:refMap,
    register:register?{...register,eventDirection:{...register.eventDirection,scenes:dir}}:undefined,meta};
}
