const text=x=>typeof x==='string'&&x.trim().length>0;
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const list=x=>Array.isArray(x)?x:[];
const frame=(x,start,end)=>Number.isInteger(x)&&x>=start&&x<=end;
const get=(register,scene)=>register?.eventDirection?.scenes?.[scene];
const modes=new Set(['one-variable','live-section','same-event']);
const active=reg=>reg?.eventDirection?.demonstrations?.enabled===true;

export function checkDemonstrations(reg,tl,add){
  if(!active(reg)||!list(tl?.scenes).length)return;
  const fail=m=>add('error','anatomy demonstration: '+m);
  const fps=tl.fps;
  if(!Number.isFinite(fps)||fps<=0){fail('a positive fps is required');return;}
  if(reg?.eventDirection?.required!==true||reg?.anatomyStyle?.required!==true)fail('enable event direction and the Anatomy release review');
  const policy=reg.eventDirection.demonstrations;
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
      const trace=list(record?.demonstrations).find(x=>x.type===d.type&&x.event===d.event);
      const e=list(sc?.events).find(x=>x?.id===d.event);
      if(!e||!trace||!frame(trace.frame,s.from+e.resultFrame,s.from+s.durationInFrames-1)||
         !text(trace.observed)||!text(trace.observedControl)||canon(trace.observed)===canon(trace.observedControl))
        fail(s.id+'/'+d?.type+' needs a result frame and independent observation of the relevant control/anchor/shared state');
    }
  }
}
