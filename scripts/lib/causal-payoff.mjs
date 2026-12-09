const text=(x)=>typeof x==='string'&&x.trim().length>0;
const arr=(x)=>Array.isArray(x)?x:[];
const key=(x)=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=(x)=>String(x??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const effects=new Set(['position','shape','assembly','connection','tone','count','screen-state','visibility']);
const frame=(x,end)=>Number.isInteger(x)&&x>=0&&x<end;
const get=(reg,id)=>reg?.eventDirection?.scenes?.[id];
const focusKinds=new Set(['detail','whole','transfer']);
const distinct=(a,b)=>canon(a)!==canon(b);

export function checkCausalPayoff(reg,tl,add,{strict=false}={}){
  const chain=reg?.eventDirection?.questionChain;
  if(chain?.required!==true)return;
  const fail=(msg)=>add('error','causal payoff: '+msg);
  const shots=arr(tl?.scenes);
  if(!shots.length)return; // a fresh scaffold starts unfilled
  if(reg?.eventDirection?.required!==true||reg?.anatomyStyle?.required!==true)
    fail('enable event direction and the final visual review');
  const fps=tl.fps;
  if(!Number.isFinite(fps)||fps<=0){fail('a positive fps is required');return;}
  const minHold=Math.max(1,Math.ceil(fps*.2));
  const first=shots[0],last=shots.at(-1),hook=chain.hook,close=chain.close;
  if(!key(hook?.id)||!text(hook?.question)||!text(hook?.cue)||hook?.scene!==first.id||!frame(hook?.frame,first.durationInFrames))
    fail('show the main question in the opening scene with a visible cue and frame');
  if(close?.scene!==last.id||!key(close?.event)||!arr(get(reg,last.id)?.events).some(x=>x?.id===close.event)||!text(close?.answer))
    fail('close the main question with a named payoff event in the last scene');
  const questionIds=new Set([hook?.id]),wording=new Set([canon(hook?.question)]);
  let previous=null;
  for(const [i,s] of shots.entries()){
    const entry=get(reg,s.id),link=entry?.causal,where='scene '+s.id;
    const end=s.durationInFrames;
    const beats=arr(entry?.events);
    if(!link||!beats.length){fail(where+' needs local question/answer links and visible changes');previous=null;continue;}
    const validBeats=new Set();
    for(const beat of beats){
      const label=where+'/'+(beat?.id??'?'),c=beat?.change;
      if(!key(beat?.id)||validBeats.has(beat.id)){fail(label+' must name a unique event');continue;}
      validBeats.add(beat.id);
      if(!key(c?.anchor)||!effects.has(c?.property)||!text(c?.before?.state)||!text(c?.after?.state)||!text(c?.momentCue)){
        fail(label+' needs the subject, changed property, before/after states and the visible moment');continue;
      }
      if(strict){
        const f=c.focus, anchors=new Set([c.anchor,...arr(beat.physicalMotion?.parts).map(p=>p?.part)]);
        if(!focusKinds.has(f?.kind)||!anchors.has(f?.part)||!text(f?.because)||canon(f.because).split(' ').length<4)
          fail(label+' needs a shot focus on the changing part or connected surface and why that view explains this result');
      }
      if(canon(c.before.state)===canon(c.after.state))fail(label+' repeats the same state instead of showing an effect');
      if(![c.before.frame,beat.frame,beat.resultFrame,c.after.frame,c.visibleThrough].every(f=>frame(f,end))||
        c.before.frame>beat.frame||beat.frame>=beat.resultFrame||c.after.frame!==beat.resultFrame||
        c.visibleThrough-c.after.frame<minHold)
        fail(label+' needs ordered in-scene before, action and result frames and a readable result hold');
    }

    const a=link.answers;
    const acted=beats.find(b=>b?.id===a?.event);
    if(i===0){
      if(a!==null)fail(where+' has no preceding local question; use answers:null');
    }else{
      if(!previous||a?.question!==previous.id||!acted?.change)
        fail(where+' must answer the exact preceding question with a named visible event');
      else{
        if(a.anchor!==previous.anchor)fail(where+' must keep the previous visual anchor');
        if(acted.change.anchor!==previous.anchor&&!text(a.transfer))
          fail(where+' must show where the previous anchor went before switching to a new one');
      }
    }

    const ask=link.asks;
    if(i===shots.length-1){
      if(ask!==null)fail(where+' is the ending; use asks:null rather than opening a new question');
      previous=null;
    }else if(!key(ask?.id)||!key(ask?.anchor)||!text(ask?.question)||!text(ask?.cue)||!frame(ask?.frame,end)){
      fail(where+' must raise the next question with an observable cue, anchor and frame');
      previous=null;
    }else{
      if(questionIds.has(ask.id)||wording.has(canon(ask.question)))fail(where+' repeats a previously opened question');
      questionIds.add(ask.id);wording.add(canon(ask.question));
      if(acted&&ask.frame<acted.resultFrame)fail(where+' opens a new question before the current answer is visible');
      if(i===0&&!beats.some(b=>frame(b?.resultFrame,end)&&b.resultFrame<=ask.frame))fail(where+' must show an opening effect before asking the local follow-up');
      previous=ask;
    }
  }
}

export function checkCausalPayoffReview(reg,tl,report,add,{strict=false}={}){
  const chain=reg?.eventDirection?.questionChain;
  if(chain?.required!==true)return;
  const fail=(msg)=>add('error','causal payoff review: '+msg);
  const reviewed=arr(report?.scenes);
  const sample=(p,start,end)=>text(p?.evidence)&&Number.isSafeInteger(p?.frame)&&p.frame>=start&&p.frame<=end;
  for(const sc of arr(tl?.scenes)){
    const plan=get(reg,sc.id),r=reviewed.find(x=>x?.id===sc.id);
    const trace=r?.causalPayoff;
    if(!plan?.causal||!trace){fail(sc.id+' needs independently observed causal evidence');continue;}
    const qa=plan.causal;
    if(trace?.answered!== (qa.answers?.question??null)||trace?.opened!== (qa.asks?.id??null))
      fail(sc.id+' must show the expected preceding answer and next question');
    if(qa.answers&&!text(trace?.handoff))fail(sc.id+' needs a visible handoff observation, without playback audio');
    if(qa.asks&&!sample(trace?.nextCue,sc.from+qa.asks.frame,sc.from+sc.durationInFrames-1))
      fail(sc.id+' needs frame evidence of the question cue within the outgoing scene');
    if(sc.id===chain.close?.scene&&trace?.closesMain!==true)
      fail(sc.id+' must verify that the final visible result answers the main question');
    const seen=new Map();
    for(const proof of arr(trace?.events)){
      if(!key(proof?.id)||seen.has(proof.id)||!arr(plan.events).some(x=>x?.id===proof.id)){
        fail(sc.id+' has duplicate or unknown event evidence');continue;
      }
      seen.set(proof.id,proof);
    }
    for(const b of arr(plan.events)){
      if(!key(b?.id)){fail(sc.id+' contains unnamed planned event evidence');continue;}
      const p=seen.get(b.id),c=b.change,label=sc.id+'/'+b.id;
      if(!c||!p||!text(p.observed)||
         !sample(p.before,sc.from+c.before?.frame,sc.from+b.frame)||
         !sample(p.moment,sc.from+b.frame,sc.from+b.resultFrame)||
         !sample(p.after,sc.from+b.resultFrame,sc.from+c.visibleThrough)){
        fail(label+' needs before, moment and after frame evidence from the exact export');
      }
      if(strict){
        const f=p?.focus;
        if(!c?.focus||f?.part!==c.focus.part||f?.kind!==c.focus.kind||f?.atPhone!==true||
           !sample(f,sc.from+(b.frame??0),sc.from+(c?.visibleThrough??-1))||
           canon(f?.evidence).split(' ').length<4||!distinct(f.evidence,p?.after?.evidence))
          fail(label+' needs a phone-size observation of why the named view reveals the causal part, not just the after-state caption');
      }
    }
  }
}
