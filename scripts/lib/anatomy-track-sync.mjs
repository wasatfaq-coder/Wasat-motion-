const list=(x)=>Array.isArray(x)?x:[];
const key=(x)=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const tokens=(x)=>typeof x==='string'?(x.normalize('NFKC').toLowerCase().replaceAll('ё','е').match(/[\p{L}\p{M}\p{N}]+/gu)??[]):[];
const canon=(x)=>tokens(x).join(' ');
const phases=new Set(['action','result']);
const modes=new Set(['voiced','silent']);
const meaningful=new Set(['change','selection','transfer','reveal','transform','result']);
const glue=new Set(('а и или либо что но вот это же то он она его ее они мы вы как так здесь там когда теперь ну уже еще у в на к от по до с из за для под the a an and or to of is are it this that then now so as we you he she they from at in on with').split(' '));
const carriesMeaning=(words)=>words.some(w=>!glue.has(w));
const described=(x)=>tokens(x).length>=2&&carriesMeaning(tokens(x));
const integerIn=(f,from,through)=>Number.isSafeInteger(f)&&f>=from&&f<=through;
const policy=(reg)=>reg?.eventDirection?.trackSync;
const scenePlan=(reg,id)=>reg?.eventDirection?.scenes?.[id];
const cueKey=(c)=>c?.event+'/'+c?.phase;
const phaseFrame=(c,e)=>c.phase==='action'?e.frame:e.resultFrame;
const limits=(fps)=>({early:Math.floor(fps*.35),late:Math.floor(fps*.25),minHold:Math.ceil(fps*.35),maxWordRange:Math.ceil(fps*1.6),visualSlop:Math.ceil(fps*.12)});
const hasSpeechPlan=(c)=>c?.words!=null||c?.spokenFrom!=null||c?.spokenThrough!=null;
const hasSpeechProof=(c)=>c?.heardWords!=null||c?.heardFrame!=null;

/** Validate a scene-local plan. Editorial claims about visual clarity require separate export evidence. */
export function checkAnatomyTrackSync(reg,tl,add){
  const p=policy(reg),shots=list(tl?.scenes);
  if(p?.enabled!==true||!shots.length)return;
  const fail=(msg)=>add('error','anatomy speech sync: '+msg);
  const fps=tl.fps;
  if(!Number.isFinite(fps)||fps<=0){fail('a positive timeline fps is required');return;}
  if(reg?.eventDirection?.required!==true||reg?.anatomyStyle?.required!==true)
    fail('enable event direction and the Anatomy export review');
  if(!modes.has(p.mode)){fail('declare voiced or silent mode before adding scenes');return;}
  const {early,late,minHold,maxWordRange}=limits(fps);
  for(const s of shots){
    const sc=scenePlan(reg,s.id),cues=list(sc?.speechCues),seen=new Set(),end=s.durationInFrames-1;
    if(!cues.length){fail(s.id+' needs at least one speech/action or silent/action cue');continue;}
    const events=list(sc?.events);
    for(const c of cues){
      const label=s.id+'/'+cueKey(c),e=events.find(x=>x?.id===c?.event);
      if(!key(c?.event)||!phases.has(c?.phase)||!meaningful.has(e?.kind)||seen.has(cueKey(c))){
        fail(label+' needs a unique action or result tied to a meaningful named event, not a camera cut');continue;
      }
      seen.add(cueKey(c));
      if(!integerIn(e.frame,0,end)||!integerIn(e.resultFrame,e.frame,end)||
         c.frame!==phaseFrame(c,e)||!integerIn(c.through,e.resultFrame+minHold,end)){
        fail(label+' needs the named event frame and a visible result hold of at least 0.35 s');continue;
      }
      if(Number.isSafeInteger(e.change?.visibleThrough)&&c.through>e.change.visibleThrough)
        fail(label+' cannot claim a hold beyond the event\'s declared visible result');
      if(!described(c.silentCue))fail(label+' requires an observable silent cue, not just a voice line or missing placeholder');
      if(p.mode==='silent'){
        if(hasSpeechPlan(c))fail(label+' is silent; do not invent speech words or timings');
        continue;
      }
      const words=tokens(c.words);
      if(!words.length||words.length>6||!carriesMeaning(words))
        fail(label+' needs a short meaningful spoken anchor (one to six exact words)');
      // The short word span should meet the change. The observed word frame is checked separately.
      if(!integerIn(c.spokenFrom,0,end)||!integerIn(c.spokenThrough,c.spokenFrom,end)||
         c.spokenThrough-c.spokenFrom>maxWordRange||
         c.spokenThrough<c.frame-early||c.spokenFrom>c.frame+late)
        fail(label+' needs a speech anchor near the named visual change (no more than 0.35 s early or 0.25 s late)');
    }
  }
}

/** Enforce independent observed evidence in the same report already bound to the exact exported SHA. */
export function checkAnatomyTrackSyncReview(reg,tl,report,add){
  const p=policy(reg),shots=list(tl?.scenes);
  if(p?.enabled!==true||!shots.length||!modes.has(p.mode))return;
  const fail=(msg)=>add('error','anatomy speech sync review: '+msg);
  const fps=tl.fps;
  if(!Number.isFinite(fps)||fps<=0){fail('a positive timeline fps is required');return;}
  const {early,late,minHold,visualSlop}=limits(fps);
  const voiced=p.mode==='voiced',summary=report?.trackSync;
  if(summary?.width!==360||summary?.height!==640||summary?.sound!==voiced||summary?.muted!==true)
    fail('review the exact export at 360×640 muted; for voiced delivery also check the audible anchor');
  for(const s of shots){
    const sc=scenePlan(reg,s.id),plan=list(sc?.speechCues);
    const record=list(report?.scenes).find(v=>v?.id===s.id),seen=new Set();
    if(!Number.isSafeInteger(s.from)||!Number.isSafeInteger(s.durationInFrames)||s.durationInFrames<=0){
      fail(s.id+' needs an absolute scene start and positive duration');continue;
    }
    const start=s.from,end=start+s.durationInFrames-1;
    for(const r of list(record?.speechCues)){
      const name=cueKey(r),label=s.id+'/'+name;
      if(seen.has(name)||!plan.some(x=>cueKey(x)===name)){fail(label+' has duplicate or unexpected evidence');continue;}
      seen.add(name);
      const c=plan.find(x=>cueKey(x)===name),e=list(sc?.events).find(x=>x?.id===c.event);
      if(!e||!described(r.observedSilent)||
         !integerIn(r.frame,Math.max(start,start+c.frame-visualSlop), Math.min(end,start+c.frame+visualSlop))||
         !integerIn(r.through,Math.max(r.frame,start+c.through,start+e.resultFrame+minHold),end)){
        fail(label+' needs absolute frames for the observed change and held result, plus what was seen without sound');continue;
      }
      if(voiced){
        if(!canon(c.words)||canon(r.heardWords)!==canon(c.words)||canon(r.observedSilent)===canon(r.heardWords)||
           !integerIn(r.heardFrame,Math.max(start,r.frame-early,start+c.spokenFrom-visualSlop),Math.min(end,r.frame+late,start+c.spokenThrough+visualSlop)))
          fail(label+' must locate the actual spoken anchor near the observed change, with separate visual evidence');
      }else if(hasSpeechProof(r))fail(label+' is silent; do not enter heard words or timings');
    }
    for(const c of plan)if(!seen.has(cueKey(c)))fail(s.id+'/'+cueKey(c)+' needs individual sync evidence');
  }
}
