const list=x=>Array.isArray(x)?x:[];
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const text=x=>typeof x==='string'&&x.trim().length>0;
const canonical=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const frame=(x,start,end)=>Number.isInteger(x)&&x>=start&&x<=end;
const inView=p=>Number.isFinite(p?.x)&&p.x>=0&&p.x<=1080&&Number.isFinite(p?.y)&&p.y>=0&&p.y<=1920;
const close=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=44;
const has=reg=>reg?.eventDirection?.storySeries?.enabled===true;
const events=(reg,id)=>list(reg?.eventDirection?.scenes?.[id]?.events);
const real=new Set(['change','selection','transfer','reveal','transform','result']);

export function checkStorySeriesPlan(reg,tl,add){
 if(!has(reg)||!list(tl?.scenes).length)return;
 const fail=m=>add('error','anatomy story series: '+m);
 const fps=tl.fps, shots=tl.scenes, st=reg.eventDirection.storySeries;
 if(!Number.isFinite(fps)||fps<=0){fail('a positive fps is required');return;}
 if(reg?.eventDirection?.required!==true||reg?.anatomyStyle?.required!==true)fail('enable event direction and visual release review');
 const open=st.opening,first=shots[0],openingEvent=events(reg,first.id).find(e=>e.id===open?.event);
 const before=open?.before,after=open?.after;
 if(!['prediction','observable-question'].includes(open?.kind)||open?.scene!==first.id||!real.has(openingEvent?.kind)||
    !text(open?.question)||!text(before)||!text(after)||canonical(before)===canonical(after)||
    !frame(open?.observeFrame,0,Math.min(first.durationInFrames-1,Math.ceil(fps)))||
    !frame(open?.askFrame,open?.observeFrame,Math.min(first.durationInFrames-1,Math.ceil(fps*2)))||
    !frame(open?.revealFrame,(open?.askFrame??0)+1,first.durationInFrames-1)||
    openingEvent?.frame>open?.revealFrame||openingEvent?.resultFrame!==open?.revealFrame){
   fail('opening needs a concrete observation in the first second, a question by two seconds, then a linked visible result');
 }else if(open.kind==='prediction'){
   if(!key(open.trial?.changedParameter)||!list(open.trial?.fixed).length||
      list(open.trial?.fixed).some(x=>!key(x)||x===open.trial.changedParameter)||
      new Set(open.trial.fixed).size!==open.trial.fixed.length||!text(open.trial?.resultContrast)||
      !list(events(reg,first.id)).some(e=>e.id===open.event&&e.kind!=='camera'))
     fail('prediction needs one changed parameter, explicit distinct controls, and a visible contrast');
 }
 const links=list(st.handoffs),seen=new Set(),hold=Math.ceil(fps*.18);
 if(links.length===0&&!text(st.noCarryReason))fail('show at least one continued result or explain why this topic has none');
 for(const h of links){
   const dep=h?.from,arr=h?.to,k=shots.findIndex(x=>x.id===dep?.scene),a=shots[k],b=shots[k+1];
   const witness='handoff '+(h?.id??'?');
   if(!key(h?.id)||seen.has(h.id)||!['match-cut','continuous'].includes(h?.method)||!a||!b||b.id!==arr?.scene){
     fail(witness+' needs a unique id and two adjacent scenes');continue;
   }
   seen.add(h.id);
   const from=events(reg,a.id).find(e=>e.id===dep.event),to=events(reg,b.id).find(e=>e.id===arr.event);
   if(!real.has(from?.kind)||!real.has(to?.kind)||
      !frame(dep.frame,Math.max(a.durationInFrames-Math.ceil(fps*.35),from?.resultFrame??Infinity),a.durationInFrames-1)||
      !frame(arr.frame,0,Math.min(Math.ceil(fps*.35),b.durationInFrames-1,to?.resultFrame??-1))||
      !frame(arr.holdThrough,Math.max(arr.frame+hold,to?.resultFrame??Infinity),b.durationInFrames-1)||
      !text(h.effect))fail(witness+' needs the outgoing result, matched incoming cue and a visible receiver response and hold');
   const left=list(dep.parts),right=list(arr.parts),keys=new Set(left.map(x=>x?.id)),receivers=new Set();
   if(!left.length||left.length!==right.length||keys.size!==left.length)fail(witness+' must carry the same pieces, no missing or duplicated pieces');
   for(const p of left){
     const q=right.find(x=>x?.id===p?.id);
     if(!key(p?.id)||!text(p?.signature)||p.signature!==q?.signature||right.filter(x=>x?.id===p.id).length!==1||
        !inView(p?.anchor)||!inView(q?.anchor)||!key(q?.receiver)||receivers.has(q.receiver)||
        (h.method==='match-cut'&&!close(p.anchor,q.anchor)))
       fail(witness+'/'+(p?.id??'?')+' must keep identity, payload, a matched position (for a cut) and its own receiver slot');
     if(q?.receiver)receivers.add(q.receiver);
   }
   if(h.method==='continuous'&&(list(h.path).length<2||!h.path.every(inView)))fail(witness+' needs the visible route, not a cut hidden with a dissolve');
 }
}

export function checkStorySeriesReview(reg,tl,report,add){
 if(!has(reg)||!list(tl?.scenes).length)return;
 const fail=m=>add('error','anatomy story series review: '+m);
 const st=reg.eventDirection.storySeries,v=report?.storySeries,first=tl.scenes[0];
 const open=st.opening, r=v?.opening;
 if(r?.readMuted!==true||!text(r?.observedQuestion)||!text(r?.observedResult)||
    canonical(r.observedQuestion)===canonical(r.observedResult)||
    !frame(r?.revealFrame,open?.revealFrame,first.durationInFrames-1))fail('independently locate the opening observation/question and the eventual first visible answer');
 const seen=new Set();
 for(const h of list(st.handoffs)){
   const r=list(v?.handoffs).find(x=>x?.id===h.id),a=tl.scenes.find(s=>s.id===h.from?.scene),b=tl.scenes.find(s=>s.id===h.to?.scene);
   if(!r||!a||!b||seen.has(h.id)||r.readMuted!==true){fail(h.id+' needs independent silent evidence');continue;}
   seen.add(h.id);
   const expected=list(h.from.parts);
   const tracks=list(r.parts);
   if(tracks.length!==expected.length||new Set(tracks.map(x=>x?.id)).size!==tracks.length)fail(h.id+' needs one observed proof per carried piece');
   for(const p of expected){
     const proof=tracks.find(x=>x?.id===p.id);
     const to=list(h.to.parts).find(x=>x?.id===p.id);
     if(!proof||proof.sameVisualization!==true||proof.receiver!==to?.receiver||!text(proof.effect)||
        !frame(proof.beforeFrame,a.from+h.from.frame,a.from+a.durationInFrames-1)||
        !frame(proof.afterFrame,b.from+h.to.frame,b.from+h.to.holdThrough))
       fail(h.id+'/'+p.id+' must show the same piece, timed carrier and visible receiving effect at the right slot');
   }
 }
}
