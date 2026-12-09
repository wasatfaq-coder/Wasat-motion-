const list=x=>Array.isArray(x)?x:[];
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=x=>typeof x==='string'?x.normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim():'';
const text=x=>canon(x).length>0;
const note=x=>canon(x).split(' ').filter(Boolean).length>=3;
const frame=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const visibleViews=new Set(['front','profile','three-quarter','rear']);
const modes=new Set(['contact','gesture','still']);
const side=new Set(['left','right']);
const kinds=new Set(['change','selection','transfer','reveal','transform','result']);
const notPhysical=new Set(['camera','pan','zoom','cut','caption','camera-only']);
const designFields=['role','silhouette','profile','clothing','designSource'];
const contactFields=['prop','hold','hands','contact'];
const reviewContactFields=['prop','hands','contact','handContactObserved'];
const actualSha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/i.test(x);
const carries=(o,keys)=>keys.some(k=>o?.[k]!=null);
const scene=(reg,id)=>reg?.scenes?.[id];
const active=reg=>reg?.facelessQA?.required===true;
const designById=reg=>new Map(list(reg?.codeOnlyVisuals?.characters).map(c=>[c?.id,c]));
const actorScenes=(reg,tl)=>{
  const framesByScene=new Map(list(tl?.scenes).map(s=>[s?.id,s]));
  return Object.entries(reg?.scenes??{}).flatMap(([id,sc])=>{
    const ids=list(sc?.characters),plans=list(sc?.facelessActors);
    if(!ids.length&&!plans.length&&(sc?.characters==null||Array.isArray(sc.characters))&&
      (sc?.facelessActors==null||Array.isArray(sc.facelessActors)))return [];
    return [{id,ids,plans,timing:framesByScene.get(id),sc}];
  });
};

/** Source/schema validations only; physical stance and attachment are judged in the exact visual export. */
export function checkFacelessPlan(reg,tl,add){
  if(!active(reg))return;
  const shots=actorScenes(reg,tl);
  if(!shots.length)return;
  const fail=m=>add('error','faceless mannequin plan: '+m);
  if(reg?.codeOnlyVisuals?.required!==true||reg?.anatomyStyle?.required!==true)
    fail('enable the original SVG character inventory and exact-export Anatomy review');
  const designs=designById(reg),seenDesigns=new Set(),signatures=new Map();
  for(const s of shots){
    if((s.sc?.characters!=null&&!Array.isArray(s.sc.characters))||
      (s.sc?.facelessActors!=null&&!Array.isArray(s.sc.facelessActors)))
      fail(s.id+' needs arrays for declared characters and scene actor records');
    const t=s.timing,end=(t?.durationInFrames??0)-1;
    if(!Number.isSafeInteger(t?.from)||t.from<0||!Number.isSafeInteger(end)||end<0)
      fail(s.id+' needs a timed scene to verify each mannequin');
    const actors=new Set(s.ids),mapped=new Set();
    if(actors.size!==s.ids.length||s.ids.some(id=>!key(id)))fail(s.id+' needs unique declared character ids');
    for(const a of s.plans){
      const label=s.id+'/'+(a?.id??'?');
      if(!key(a?.id)||!actors.has(a.id)||mapped.has(a.id)){
        fail(label+' needs exactly one scene record for each appearing declared actor');continue;
      }
      mapped.add(a.id);
      if(!modes.has(a.mode)||!visibleViews.has(a.view)||!note(a.purpose)||!note(a.stance)||!note(a.visibleCue))
        fail(label+' needs a readable role purpose, camera view, supported stance and a visual cue independent of an actor title');
      if(a.mode==='still'){
        if(!frame(a.frame,0,end)||a.action!=null)
          fail(label+' is an intentional still appearance; give a relevant frame without pretending to take or hold a prop');
        continue;
      }
      if(a.mode!=='contact'&&a.mode!=='gesture')continue;
      const d=a.action,e=list(reg?.eventDirection?.scenes?.[s.id]?.events).find(e=>e?.id===d?.event);
      if(a.frame!=null||!key(d?.event)||!kinds.has(e?.kind)||notPhysical.has(e?.change?.property)||
         !frame(e?.frame,0,end)||!frame(e?.resultFrame,e.frame+1,end)||
         !frame(d?.before,0,e.frame)||d.result!==e?.resultFrame)
        fail(label+' needs ordered before and result frames linked to a meaningful action, not a crop or title');
      if(a.mode==='gesture'){
        if(carries(d,contactFields))fail(label+' is a direct visual gesture; do not claim a prop grip');
        continue;
      }
      const props=list(designs.get(a.id)?.props).map(canon),hands=list(d?.hands);
      if(!text(d?.prop)||!props.includes(canon(d.prop))||
        !['one-hand','two-hand'].includes(d?.hold)||
        !frame(d?.contact,Math.max((d?.before??Infinity)+1,e?.frame??Infinity),(d?.result??0)-1))
        fail(label+' requires a named declared prop, a grip type, and contact strictly between before and result frames');
      const count=d?.hold==='two-hand'?2:1,usedSide=new Set(),points=new Set();
      if(hands.length!==count)fail(label+' '+(d?.hold??'grip')+' needs '+count+' explicitly named '+(count===2?'hands':'hand'));
      for(const h of hands){
        if(!side.has(h?.side)||usedSide.has(h.side)||!key(h.point)||points.has(h.point))
          fail(label+' each hand needs a distinct side and named contact point on the prop');
        else {usedSide.add(h.side);points.add(h.point);}
      }
    }
    for(const a of actors){
      if(!mapped.has(a))fail(s.id+'/'+a+' has no faceless actor staging record');
      if(seenDesigns.has(a))continue;
      seenDesigns.add(a);
      const c=designs.get(a),declarations=list(reg?.codeOnlyVisuals?.characters).filter(x=>x?.id===a);
      if(!c||declarations.length!==1||designFields.some(f=>!text(c[f]))||
        !Array.isArray(c.props)||c.props.some(p=>!text(p))){
        fail(a+' needs one original actor identity with role, silhouette, profile, clothing, design source and declared props');continue;
      }
      const signature=[c.silhouette,c.profile,c.clothing].map(canon).join('|');
      if(signatures.has(signature))fail(a+' and '+signatures.get(signature)+' reuse the same silhouette, profile and costume under different titles');
      else signatures.set(signature,a);
    }
  }
}
function evidence(x,expected){
  return x?.frame===expected&&Number.isSafeInteger(x.frame)&&x.frame>=0&&note(x.observed);
}

/** Evidence contract, not identity recognition, collision simulation or pixel analysis. */
export function checkFacelessReview(reg,tl,report,add){
  if(!active(reg))return;
  const shots=actorScenes(reg,tl);
  if(!shots.length)return;
  const fail=m=>add('error','faceless mannequin review: '+m),scope=report?.facelessQA,reviewer=report?.reviewer;
  const maker=reg?.eventDirection?.referenceGate?.maker,designs=designById(reg),scenesSeen=new Set();
  if(!actualSha(report?.sha256)||reviewer?.independent!==true||!text(reviewer.name)||
     !['human','model'].includes(reviewer.kind)||(text(maker)&&canon(maker)===canon(reviewer.name)))
    fail('name an independent reviewer and the SHA-256 of the precise export');
  if(scope?.width!==360||scope?.height!==640||scope?.labelsHidden!==true)
    fail('verify at 360×640 while hiding character names and role titles');
  const shotsById=new Map(shots.map(s=>[s.id,s]));
  for(const rs of list(report?.scenes)){
    if(!shotsById.has(rs?.id)){if(list(rs?.facelessActors).length)fail((rs?.id??'?')+' has unplanned actor observations');continue;}
    const sc=shotsById.get(rs.id);
    if(scenesSeen.has(rs.id)){fail(rs.id+' has duplicate scene evidence');continue;}
    scenesSeen.add(rs.id);
    const start=sc.timing?.from,end=start+(sc.timing?.durationInFrames??0)-1;
    const plans=new Map(sc.plans.map(a=>[a?.id,a])),seen=new Set();
    for(const r of list(rs.facelessActors)){
      const p=plans.get(r?.id),label=rs.id+'/'+(r?.id??'?');
      if(!p||seen.has(r.id)){fail(label+' is unplanned or reported more than once');continue;}
      seen.add(r.id);
      const c=designs.get(r.id);
      if(!frame(r.frame,start,end)||r.sameDesign!==true||r.faceless!==true||r.view!==p.view)
        fail(label+' must preserve the faceless design across views and identify the visible frame');
      if(!note(r.roleObserved)||canon(r.roleObserved)===canon(c?.role)||
        !note(r.silhouetteObserved)||!note(r.profileObserved)||!note(r.costumeObserved))
        fail(label+' needs observable role, silhouette, profile and costume cues without copying a title');
      if(!note(r.stanceObserved)||r.collisionFree!==true||!note(r.collisionObserved))
        fail(label+' needs independent stance and collision/occlusion observations; an unverified physical issue blocks release');
      if(p.mode==='still'){
        if(r.frame!==start+p.frame||r.action!=null||!note(r.purposeObserved))
          fail(label+' still appearance needs its visual purpose at the planned frame and no pretend grip');
        continue;
      }
      const a=r.action,d=p.action;
      if(!evidence(a?.before,start+d?.before)||!evidence(a?.result,start+d?.result)||
         canon(a.before.observed)===canon(a.result.observed)){
        fail(label+' needs distinct before and result observations at the planned absolute frames');continue;
      }
      if(p.mode==='gesture'){
        if(carries(a,reviewContactFields)||!note(a.gestureObserved))
          fail(label+' requires the observed direction/effect of the gesture, not a simulated grip');
        continue;
      }
      if(p.mode!=='contact')continue;
      const contactFrame=start+d?.contact;
      if(!evidence(a.contact,contactFrame)||!text(d?.prop)||canon(a.prop)!==canon(d.prop)||
         new Set([a.before,a.contact,a.result].map(x=>canon(x.observed))).size!==3)
        fail(label+' needs exact-frame contact evidence on the same named prop');
      const hands=list(a.hands),want=list(d?.hands),seenHands=new Set();
      if(hands.length!==want.length)fail(label+' must verify every declared hand, including both sides for a two-hand grip');
      for(const h of hands){
        const plan=want.find(x=>x?.side===h?.side);
        if(!plan||seenHands.has(h.side)||h.point!==plan.point||h.frame!==contactFrame||!note(h.observed))
          fail(label+'/'+(h?.side??'?')+' needs a visible hand on its own prop contact point at the contact frame');
        else seenHands.add(h.side);
      }
    }
    for(const id of sc.ids)if(!seen.has(id))fail(rs.id+'/'+id+' missing independent 360×640 actor evidence');
  }
  for(const s of shots)if(!scenesSeen.has(s.id))fail(s.id+' missing independent character scene review');
}
