const list=x=>Array.isArray(x)?x:[];
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=x=>typeof x==='string'?x.normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim():'';
const note=x=>canon(x).split(' ').filter(Boolean).length>=4;
const frame=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const side=new Set(['left','right']);
const angles=new Set(['front','rear','profile-left','profile-right','three-quarter-left','three-quarter-right','overhead','low-front']);
const joints=['left-shoulder','right-shoulder','left-forearm','right-forearm'];
const gripTargets=['left-grip','right-grip'];
const zones=new Set([...joints,...gripTargets,'layer-order']);
const skin=new Set(['fingers','palm']);
const solid=new Set(['handle','surface']);
const active=reg=>reg?.poseContactQA?.required===true;
const contactActors=reg=>Object.entries(reg?.scenes??{}).flatMap(([scene,s])=>
  list(s?.facelessActors).filter(a=>a?.mode==='contact').map(actor=>({scene,s,actor})));

function checkPlan(reg,tl,emit){
  const cases=contactActors(reg);
  if(!cases.length)return [];
  if(reg?.facelessQA?.required!==true||reg?.anatomyStyle?.required!==true)
    emit('enable the faceless actor inventory and the common exact-export Anatomy review');
  const scenes=new Map(list(tl?.scenes).map(s=>[s?.id,s]));
  const valid=[],seen=new Set();
  for(const a of cases){
    let rejected=false;
    const label=a.scene+'/'+(a.actor?.id??'?');
    const fail=m=>{rejected=true;emit(label+' — '+m);};
    const t=scenes.get(a.scene),d=a.actor.action,p=a.actor.poseContact;
    const hands=list(d?.hands),count=d?.hold==='two-hand'?2:d?.hold==='one-hand'?1:0;
    const expectedGrips=hands.map(h=>h?.side+'-grip');
    const all=new Set([...joints,...expectedGrips,'layer-order']);
    const end=(t?.durationInFrames??0)-1;
    if(!key(a.actor.id)||seen.has(label)||!list(a.s?.characters).includes(a.actor.id)||
       !Number.isSafeInteger(t?.from)||t.from<0||!Number.isSafeInteger(end)||end<1){
      fail('must refer to an appearing actor inside a timed scene');continue;
    }
    seen.add(label);
    if(!count||hands.length!==count||hands.some(h=>!side.has(h?.side)||!key(h.point))||
       new Set(hands.map(h=>h?.side)).size!==count||new Set(hands.map(h=>h?.point)).size!==count||!canon(d?.prop)||
       !frame(d?.before,0,end)||!frame(d?.contact,d.before+1,end)||!frame(d?.result,d.contact+1,end)){
      fail('must name the grip prop/points and distinct before, contact and loaded frames');continue;
    }
    if(!['two-angles','closeups'].includes(p?.strategy)||!frame(p?.fullFigureFrame,d.before,d.result)||
       !(p.releaseFrame===null||frame(p.releaseFrame,d.result+1,end))){
      fail('needs a full figure frame, an explicit release frame or null, and an angle/closeup strategy');continue;
    }
    const views=list(p.views),viewIds=new Set(),covered=new Set();
    if(views.length<2)fail('require at least two useful contact angles or purpose-planned closeups');
    if(p.strategy==='closeups'&&!note(p.reason))fail('explain how the chosen closeups replace the missing second angle');
    for(const v of views){
      const what=v?.id??'?';
      const usable=list(v?.areas);
      const grip=usable.some(k=>expectedGrips.includes(k));
      if(!key(v?.id)||viewIds.has(v.id)||!frame(v.frame,d.contact,d.result)||
         !['angle','closeup'].includes(v.kind)||!usable.length||new Set(usable).size!==usable.length||
         usable.some(z=>!zones.has(z)||!all.has(z))||(grip&&!usable.includes('layer-order'))){
        fail(what+' needs a useful grip/arm view at contact or under load; any grip view must expose layer order');
        continue;
      }
      viewIds.add(v.id);usable.forEach(z=>covered.add(z));
      if(p.strategy==='two-angles'&&(v.kind!=='angle'||!angles.has(v.orientation)||!grip))
        fail(what+' must use a stated useful viewing angle with at least one visible grip');
      if(p.strategy==='closeups'&&(v.kind!=='closeup'||!usable.some(z=>joints.includes(z)||expectedGrips.includes(z))))
        fail(what+' must be a planned shoulder, forearm or grip closeup, not decorative detail');
    }
    if(p.strategy==='two-angles'&&(!views.some((x,i)=>views.some((y,k)=>i<k&&x?.orientation!==y?.orientation&&
       list(x?.areas).some(z=>expectedGrips.includes(z)&&list(y?.areas).includes(z))))))
      fail('two genuinely distinct angles must both show at least one identifiable shared grip');
    if(p.strategy==='closeups'&&(!views.some(v=>list(v?.areas).some(x=>joints.includes(x)))||
      !views.some(v=>list(v?.areas).some(x=>expectedGrips.includes(x)))))
      fail('closeups must prove both the arm construction and the handle contact');
    for(const z of all)if(!covered.has(z))fail('missing a planned view for '+z);
    if(!rejected)valid.push({label,scene:a.scene,actor:a.actor.id,start:t.from,end:t.from+end,p,d,hands,views});
  }
  return valid;
}

/** Planning checks never claim that a drawing makes anatomical or physical contact. */
export function checkPoseContactPlan(reg,tl,add){
  if(!active(reg))return;
  checkPlan(reg,tl,m=>add('error','pose contact plan: '+m));
}

const viewProof=(p,f)=>p?.frame===f&&note(p.observed);
const gripClaims=x=>Array.isArray(x?.grips)?x.grips:[];

/** Same report as the exact-export SHA gate. This verifies completeness of an actual independent review. */
export function checkPoseContactReview(reg,tl,report,add){
  if(!active(reg))return;
  const fail=m=>add('error','pose contact review: '+m);
  const items=checkPlan(reg,tl,fail);
  if(!items.length)return;
  const scope=report?.poseContactQA,r=report?.reviewer,maker=reg?.eventDirection?.referenceGate?.maker;
  if(!/^[a-f0-9]{64}$/i.test(report?.sha256??'')||r?.independent!==true||!canon(r.name)||
     !['human','model'].includes(r.kind)||(canon(maker)&&canon(maker)===canon(r.name)))
    fail('requires a separate reviewer and the same exact-export SHA-256 used by the Anatomy release gate');
  if(scope?.width!==360||scope?.height!==640||scope?.labelsHidden!==true)
    fail('inspect the full figure at 360×640 without names, role titles or arrows explaining contact');
  const expected=new Map(items.map(i=>[i.label,i])),checked=new Set();
  for(const sr of list(report?.scenes)){
    for(const pr of list(sr?.poseContactActors)){
      const label=(sr?.id??'?')+'/'+(pr?.id??'?'),q=expected.get(label);
      const issue=m=>fail(label+' — '+m);
      if(!q||checked.has(label)){issue('unexpected or duplicate contact review');continue;}
      checked.add(label);
      const f=pr.fullFigure;
      if(!viewProof(f,q.start+q.p.fullFigureFrame)||f.entireFigure!==true||f.attachedArms!==true||
         f.supported!==true||f.noPenetration!==true||!note(f.stance))
        issue('prove a whole supported figure, joined arms and no penetration in the label-free shot; note the actual body support');
      if(canon(pr.prop)!==canon(q.d.prop))issue('name the same physical prop observed in the export');
      const phases=pr.phases,release=q.p.releaseFrame!==null;
      const moment={before:q.d.before,contact:q.d.contact,loaded:q.d.result,...(release?{release:q.p.releaseFrame}:{})};
      const descriptions=new Set();
      for(const [k,f] of Object.entries(moment)){
        const proof=phases?.[k];
        if(!viewProof(proof,q.start+f)||descriptions.has(canon(proof?.observed)))
          issue('separate and show the '+k+' phase at frame '+(q.start+f));
        else descriptions.add(canon(proof.observed));
      }
      if(phases?.releaseShown!==release||(!release&&phases?.release!=null))
        issue('confirm whether the release appears and supply exact-frame proof when it is visible');
      const seenMotion=pr.motion;
      if(!frame(seenMotion?.from,q.start,q.start+q.d.before)||
         !frame(seenMotion?.through,q.start+(release?q.p.releaseFrame:q.d.result),q.end)||
         !note(seenMotion?.observed))
        issue('watch the contact action continuously through loading or release; still frames alone do not prove attachment');
      if(pr.noDetachedArm!==true||pr.noFloatingGrip!==true||pr.noPenetration!==true||!note(pr.contactStability))
        issue('record stability under load: no floating, wall penetration, detached shoulder or slipping grip');

      const plannedViews=new Map(q.views.map(v=>[v.id,v])),viewsSeen=new Set(),gripsSeen=new Set(),allDepth=new Set();
      const visualEvidence=new Set();
      for(const v of list(pr.views)){
        const w=plannedViews.get(v?.id);
        if(!w||viewsSeen.has(w.id)){issue('unknown or duplicate contact view '+(v?.id??'?'));continue;}
        viewsSeen.add(w.id);
        const loc=q.start+w.frame,found=new Set();
        if(v.frame!==loc||v.kind!==w.kind||(w.kind==='angle'&&v.orientation!==w.orientation)||
           v.sameRenderedProp!==true||!note(v.visibleGeometry)||visualEvidence.has(canon(v.visibleGeometry)))
          issue(w.id+' needs independently observed geometry of the same handle/body, not the same crop renamed');
        visualEvidence.add(canon(v.visibleGeometry));
        for(const x of list(v.areas)){
          const area=typeof x?.area==='string'?x.area:'';
          const detail=area.endsWith('-shoulder')?x.continuityClear===true:
            area.endsWith('-forearm')?x.orientationClear===true:
            x?.area==='layer-order'?x.geometryProvesDepth===true:true;
          if(!list(w.areas).includes(x?.area)||found.has(x.area)||x.visible!==true||x.clear!==true||!detail||!note(x.observed))
            issue(w.id+'/'+(x?.area??'?')+' is obscured, unsupported or duplicated');
          else found.add(x.area);
        }
        for(const k of list(w.areas))if(!found.has(k))issue(w.id+' must prove visible '+k+'; occlusion or unverified is not a pass');

        const expectedHands=q.hands.filter(h=>list(w.areas).includes(h.side+'-grip'));
        const requiredDepth=q.d.hold==='two-hand'?new Set(['near','far']):new Set(['single']);
        const got=new Set(),depths=new Set();
        for(const h of gripClaims(v)){
          const plan=expectedHands.find(x=>x.side===h?.side);
          const wrapPair=(skin.has(h?.foreground)&&solid.has(h?.background))||
            (solid.has(h?.foreground)&&skin.has(h?.background));
          if(!plan||got.has(h.side)||h.point!==plan.point||h.frame!==loc||!requiredDepth.has(h.depth)||depths.has(h.depth)||
             canon(h.surface).split(' ').filter(Boolean).length<2||!note(h.observed)||!note(h.depthObserved)||h.handShapeReadable!==true||
             h.surfaceContact!==true||h.noPenetration!==true||!wrapPair){
            issue(w.id+'/'+(h?.side??'?')+' must prove hand shape, its actual handle surface, depth rank and visible front/back ordering');
            continue;
          }
          got.add(h.side);depths.add(h.depth);allDepth.add(h.depth);gripsSeen.add(h.side);
        }
        for(const h of expectedHands)if(!got.has(h.side))issue(w.id+' is missing the '+h.side+' hand on its own contact surface');
      }
      for(const w of q.views)if(!viewsSeen.has(w.id))issue(w.id+' was not viewed');
      for(const h of q.hands)if(!gripsSeen.has(h.side))issue('no certified contact view for the '+h.side+' hand');
      if(q.d.hold==='two-hand'&&(!allDepth.has('near')||!allDepth.has('far')))
        issue('prove both the near and far hand in the ordered views, not two copies of the foremost hand');
    }
  }
  for(const i of items)if(!checked.has(i.label))fail(i.label+' — missing exact-export pose and contact review');
}
