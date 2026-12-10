const text=x=>typeof x==='string'&&x.trim().length>0;
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const list=x=>Array.isArray(x)?x:[];
const frame=(x,start,end)=>Number.isInteger(x)&&x>=start&&x<=end;
const get=(register,scene)=>register?.eventDirection?.scenes?.[scene];
const modes=new Set(['one-variable','live-section','same-event']);
const active=reg=>reg?.eventDirection?.demonstrations?.enabled===true;

const sectionPolicy=reg=>reg?.eventDirection?.demonstrations?.liveSectionContinuity;
const useReturn=(reg,d)=>sectionPolicy(reg)==='return-v1'||d?.returnSection!=null;

function checkSectionReturn(d,e,s,fps,fail){
  const r=d.returnSection;
  const end=s.durationInFrames-1;
  if(!r||
    !frame(r.wideIn,0,end)||!frame(r.inside,0,end)||!frame(r.wideBack,0,end)||!frame(r.readUntil,0,end)||
    !(r.wideIn<r.inside&&r.inside<=e.frame&&e.resultFrame<=r.wideBack)||
    r.readUntil-r.wideBack<Math.ceil(fps*.2)||
    !text(r.recognizableBy)||!text(r.wideResult)||
    canon(r.recognizableBy)===canon(r.wideResult)){
    fail('needs ordered overview, interior action, return to the same landmark and readable changed outcome');
    return;
  }
  if(!Array.isArray(r.timeChanges)){fail('declare time skips or an explicit empty list');return;}
  let previous=r.wideIn-1;
  for(const stamp of r.timeChanges){
    if(!stamp||!frame(stamp.frame,previous+1,r.readUntil)||!frame(stamp.through,stamp.frame,r.readUntil)||
      stamp.through-stamp.frame+1<Math.ceil(fps*.5)||!text(stamp.label)||
      !/\p{N}|час|сут|дн|ден|утр|вечер|hour|day|minute|week|month|year|later|earlier/iu.test(stamp.label)){
      fail('each time skip needs an ordered, readable on-screen time label');
      return;
    }
    previous=stamp.through;
  }
}

function reviewSectionReturn(d,s,trace,fail){
  const r=d.returnSection, proof=trace?.returnSection;
  if(!r||!proof||proof.landmark!==d.landmark||
    proof.wideIn!==s.from+r.wideIn||proof.inside!==s.from+r.inside||proof.wideBack!==s.from+r.wideBack||
    !text(proof.recognizedBy)||!text(proof.observedWideResult)||
    canon(proof.recognizedBy)===canon(proof.observedWideResult)||
    !frame(trace.frame,s.from+r.wideBack,s.from+r.readUntil)){
    fail('needs independent same-landmark recognition at all three exact frames and the outcome on return');
    return;
  }
  if(!Array.isArray(r.timeChanges)||!Array.isArray(proof.timeLabels)||proof.timeLabelsComplete!==true||
    proof.timeLabels.length!==r.timeChanges.length||
    r.timeChanges.some((stamp,i)=>{
      const got=proof.timeLabels[i];
      return !stamp||!frame(got?.frame,s.from+stamp.frame,s.from+stamp.through)||
        !text(got?.read)||canon(got.read)!==canon(stamp.label);
    }))
    fail('needs the independent phone viewer to read each time label and confirm no unmarked jumps');
}

export function checkDemonstrations(reg,tl,add){
  if(!active(reg)||!list(tl?.scenes).length)return;
  const fail=m=>add('error','anatomy demonstration: '+m);
  const fps=tl.fps;
  if(!Number.isFinite(fps)||fps<=0){fail('a positive fps is required');return;}
  if(reg?.eventDirection?.required!==true||reg?.anatomyStyle?.required!==true)fail('enable event direction and the Anatomy release review');
  const policy=reg.eventDirection.demonstrations;
  if(sectionPolicy(reg)!=null&&sectionPolicy(reg)!=='return-v1')fail('unknown live-section continuity policy');
  let used=0;
  for(const s of tl.scenes){
    const sc=get(reg,s.id);
    const seen=new Set();
    for(const d of list(sc?.demonstrations)){
      used++;
      const where=s.id+'/'+(d?.type??'?');
      const e=list(sc?.events).find(e=>e?.id===d?.event);
      const eventKey=d?.type+'/'+d?.event;
      if(!modes.has(d?.type)||!id(d?.event)||!e||!id(d?.subject)||seen.has(eventKey)){
        fail(where+' needs a valid template, unique event link and subject id');continue;
      }
      seen.add(eventKey);
      if(!text(d.question)||!text(d.observable)||canon(d.question)===canon(d.observable))
        fail(where+' needs a question and a distinct visible answer');
      if(d.type==='one-variable'){
        const {before,after,variable,stable}=d;
        if(!id(variable)||!list(stable).includes('scale')||!list(stable).includes('viewpoint')||
          !text(before)||!text(after)||canon(before)===canon(after))
          fail(where+' must change one named variable only, with the same scale and viewpoint');
      }else if(d.type==='live-section'){
        if(!id(d.landmark)||!text(d.hiddenAction)||!text(d.physicalLink))
          fail(where+' needs the same registered landmark, physical link and a live interior action');
        if(useReturn(reg,d))checkSectionReturn(d,e,s,fps,message=>fail(where+' '+message));
      }else{
        const {overlapFrom,overlapThrough}=d, end=s.durationInFrames-1;
        if(!id(d.sharedState)||!text(d.visibleCause)||!text(d.visibleOutput)||
          canon(d.visibleCause)===canon(d.visibleOutput)||
          !frame(overlapFrom,0,end)||!frame(overlapThrough,0,end)||overlapFrom>e.frame||
          overlapThrough<e.resultFrame||overlapThrough-e.resultFrame<Math.ceil(fps*.2))
          fail(where+' needs one shared state, concurrent cause and result through the visible hold');
      }
    }
  }
  if(!used&&!text(policy.noteIfUnused))fail('select a template where it explains a cause or say why none applies');
}

export function checkDemonstrationReview(reg,tl,report,add){
  if(!active(reg)||!list(tl?.scenes).length)return;
  const fail=m=>add('error','anatomy demonstration review: '+m);
  const review=report?.phoneMute;
  if(review?.width!==360||review?.height!==640||review?.audio!==false||review?.blind!==true)
    fail('independent viewer must see the exact export at 360×640 without audio or script');
  for(const s of tl.scenes){
    const sc=get(reg,s.id), record=list(report?.scenes).find(v=>v?.id===s.id);
    if(!text(record?.phoneMute?.changed)||!text(record?.phoneMute?.because)||record?.phoneMute?.understood!==true||
       canon(record?.phoneMute?.changed)===canon(record?.phoneMute?.because))
      fail(s.id+' needs the viewer’s distinct answers: what changed, and why');
    for(const d of list(sc?.demonstrations)){
      if(!d||typeof d!=='object'){fail(s.id+' needs valid demonstration records');continue;}
      const trace=list(record?.demonstrations).find(x=>x?.type===d.type&&x?.event===d.event);
      const e=list(sc?.events).find(x=>x?.id===d.event);
      if(!e||!trace||!frame(trace.frame,s.from+e.resultFrame,s.from+s.durationInFrames-1)||
         !text(trace.observed)||!text(trace.observedControl)||canon(trace.observed)===canon(trace.observedControl))
        fail(s.id+'/'+d?.type+' needs a result frame and independent observation of the relevant control/anchor/shared state');
      if(d.type==='live-section'&&useReturn(reg,d))
        reviewSectionReturn(d,s,trace,message=>fail(s.id+'/live-section '+message));
    }
  }
}
