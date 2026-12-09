const list=x=>Array.isArray(x)?x:[];
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const canon=x=>typeof x==='string'?x.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim():'';
const note=x=>canon(x).split(' ').filter(Boolean).length>=4;
const frame=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const volumes=new Set(['object','character','mechanism']);
const contacts=new Set(['mesh','grip','slide','hinge','mount','support','impact','rolling','other-contact']);
const allowed=new Set([...contacts,'free-motion','frontal-only']);
const keyOf=p=>p?.layer+'/'+p?.part;
const same=(a,b)=>a.length===b.length&&a.every((x,i)=>keyOf(x)===keyOf(b[i]));
const evidence=(x,lo,hi)=>frame(x?.frame,lo,hi)&&note(x.observed);
const flatCase=(p)=>p?.relation==='frontal-only';

/** Strict editorial lane for any physical result. A project may use its own
 * collision solver in addition; this enforces coverage and pixel observations
 * for mixed kinds of solids and the project's exact exported Anatomy review. */
export function checkPhysicalMotion(register,timeline,review,add){
 const fail=(label,msg)=>add('error',`anatomy physical motion: ${label} — ${msg}`);
 const reviewScenes=new Map(list(review?.scenes).map(r=>[r?.id,r]));
 for(const shot of list(timeline?.scenes)){
  const s=register?.scenes?.[shot.id];
  const layers=new Set(list(s?.visualLayers).filter(l=>volumes.has(l?.kind)).map(l=>l.id));
  if(!layers.size)continue; // Truly flat scenes are handled by the normal Anatomy and event audits.
  const eventList=list(register?.eventDirection?.scenes?.[shot.id]?.events);
  const hands=new Set(list(s.facelessActors).filter(a=>a?.mode==='contact').map(a=>a.action?.event));
  const found=new Set();
  const confirmed=reviewScenes.get(shot.id);
  for(const beat of eventList){
   const label=shot.id+'/'+beat.id, p=beat.physicalMotion;
   const contact=contacts.has(p?.relation);
   if(!allowed.has(p?.relation)||hands.has(beat.id)&&p?.relation!=='grip'){
    fail(label,'record the real motion/interface, or explain an intrinsically flat event; actor prop contact cannot be exempted');continue;
   }
   if(flatCase(p)){
    if(!note(p.reason)||list(p.parts).length)fail(label,'explain why this is a genuinely flat graphic event, not a projected solid');
    continue;
   }
   const parts=list(p.parts), names=parts.map(keyOf);
   if(parts.length!==(contact?2:1)||names.length!==new Set(names).size||parts.some(x=>!layers.has(x?.layer)||!key(x?.part))||
      !note(p.constraint)) {
    fail(label,'name the distinct visible SVG parts and describe the actual constraint (mount, slide, hinge, grip, gear, support, or free trajectory)');continue;
   }
   const from=shot.from, end=shot.durationInFrames-1;
   if(!frame(p.before,0,beat.frame)||!frame(p.interaction,Math.max(p.before+1,beat.frame),beat.resultFrame-1)||
      !frame(p.after,Math.max(p.interaction+1,beat.resultFrame),end)){
    fail(label,'stage separate before, interaction and effect frames inside the same scene');continue;
   }
   const records=list(confirmed?.physicalMotion).filter(r=>r?.event===beat.id);
   found.add(beat.id);
   const r=records[0];
   if(records.length!==1||r?.relation!==p.relation||!same(parts,list(r.parts))||
      r.sameVolumes!==true||r.noUnintendedPenetration!==true||r.noFalseGap!==true||
      !note(r.contactOrClearance)||!note(r.projectionEvidence)||r.depthReadable!==true||
      !frame(r.reviewFrom,from,from+p.before)||!frame(r.reviewThrough,from+p.after,from+end)||
      !evidence(r.before,from+p.before,from+p.before)||
      !evidence(r.interaction,from+p.interaction,from+p.interaction)||
      !evidence(r.after,from+p.after,from+p.after)||
      new Set([r.before,r.interaction,r.after].map(x=>canon(x.observed))).size!==3)
    fail(label,'independently watch this complete exact-export interaction and show its depth, real contact/clearance, and distinct before/contact/effect frames');
  }
  for(const r of list(confirmed?.physicalMotion))if(!found.has(r?.event))
   fail(shot.id,'unplanned physical-motion review record '+(r?.event??'?'));
  if(eventList.length&&eventList.every(e=>flatCase(e?.physicalMotion))&&
     (!note(s.staticVolumeReason)||confirmed?.volumeWasStatic!==true))
   fail(shot.id,'all events are frontal; justify and independently confirm that the physical volumes are actually static');
 }
}
