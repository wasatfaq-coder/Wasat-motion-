const text=(x)=>typeof x==='string'&&x.trim().length>0;
const arr=(x)=>Array.isArray(x)?x:[];
const id=(x)=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const flat=new Set(['pixels','ui','graph','map','diagram','print','text','background','signal']);
const coverageFlags=['volume','flatExceptions','construction','branding','colorHierarchy','phone'];

export function checkAnatomyStyle(register,sceneIds,add){
  if(register?.anatomyStyle?.required!==true)return;
  const fail=(m)=>add('error','anatomy style: '+m);
  for(const key of ['objectBuild','mechanismCraft','codeOnlyVisuals','referenceFidelity']) {
    if(register[key]?.required!==true)fail('strict anatomy requires '+key);
  }
  for(const sceneId of new Set([...sceneIds,...Object.keys(register.scenes??{})])){
    const scene=register.scenes?.[sceneId];
    if(!Array.isArray(scene?.visualLayers)||scene.visualLayers.length===0){
      fail(sceneId+' needs an inventory of visible layers');continue;
    }
    const expected=new Map();
    const expect=(key,kind)=>{
      if(!id(key)||expected.has(key))fail(sceneId+' has missing or reused physical-element id '+key);
      else expected.set(key,kind);
    };
    for(const o of arr(scene.objects))expect(o?.id,'object');
    for(const c of arr(scene.characters))expect(c,'character');
    if(scene.mode==='mechanism'){
      expect(scene.mechanism,'mechanism');
      if(!register.mechanisms?.[scene.mechanism]?.craft?.model)fail(sceneId+' needs a linked mechanism assembly');
    }
    const seen=new Set();
    for(const layer of scene.visualLayers){
      const label=sceneId+'/'+(layer?.id??'?');
      if(!id(layer?.id)||seen.has(layer.id)){fail(label+' requires a unique id');continue;}
      seen.add(layer.id);
      if(expected.has(layer.id)){
        const kind=expected.get(layer.id);
        if(layer.kind!==kind)fail(label+' is '+kind+' and cannot be marked flat');
        expected.delete(layer.id);
      }else if(!flat.has(layer.kind)){
        fail(label+' must match a registered object, character, mechanism or a specific flat kind');
      }else if(!text(layer.flatReason)){
        fail(label+' requires why it is intrinsically flat or a clearly separate diagram');
      }
    }
    for(const key of expected.keys())fail(sceneId+'/'+key+' is missing from visualLayers');
  }
}

const words=(s)=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

export function physicalBrandText(svg,reference){
  if(typeof svg!=='string'||!reference)return [];
  const names=[reference.maker,reference.model].filter(s=>text(s)&&/[\p{L}]{2,}/u.test(s));
  const labels=[...svg.matchAll(/<text(?:\s[^>]*)?>([\s\S]*?)<\/text>/gi)].map(m=>
    ' '+words(m[1].replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' '))+' '
  );
  return names.filter(name=>labels.some(label=>label.includes(' '+words(name)+' ')));
}

// The script checks exact export and coverage, not the contents of a frame or the reviewer's identity.
export function checkAnatomyStyleReview(register,timeline,review,sha256,add){
  if(register?.anatomyStyle?.required!==true)return;
  const fail=(m)=>add('error','anatomy style review: '+m);
  if(!/^[a-f0-9]{64}$/i.test(sha256??'')||review?.sha256!==sha256)fail('review SHA-256 must match this exact MP4');
  if(review?.status!=='pass'||review?.reviewer?.independent!==true||!text(review?.reviewer?.name)||!['human','model'].includes(review?.reviewer?.kind)){
    fail('a separate named reviewer and a passing visual review are required');
  }
  const shots=new Map();
  for(const scene of arr(timeline?.scenes)){
    if(!id(scene?.id)||shots.has(scene.id)||!Number.isSafeInteger(scene.from)||scene.from<0||
       !Number.isSafeInteger(scene.durationInFrames)||scene.durationInFrames<1){
      fail('timeline needs valid scene ids and frame ranges');continue;
    }
    shots.set(scene.id,scene);
  }
  if(!shots.size)fail('no timed scenes to review');
  const seen=new Set();
  for(const r of arr(review?.scenes)){
    const shot=shots.get(r?.id), label=r?.id??'?';
    if(!shot||seen.has(label)){fail(label+' is unknown or duplicated');continue;}
    seen.add(label);
    const direction=register.eventDirection;
    const checks=[...coverageFlags,...(direction?.required?['eventReadThrough']:[]),
      ...(direction?.required&&direction.verticalStaging===true?['verticalReadThrough']:[])];
    for(const flag of checks)if(r?.[flag]!==true)fail(label+' missing verification of '+flag);
    if(!text(r?.observation))fail(label+' needs a concrete observation');
    const samples=arr(r?.frames);
    const phases=new Set();
    for(const f of samples){
      if(!Number.isSafeInteger(f?.frame)||f.frame<shot.from||f.frame>=shot.from+shot.durationInFrames||!text(f.evidence)){
        fail(label+' needs frame evidence inside its timeline range');continue;
      }
      const n=f.frame-shot.from;
      const phase=shot.durationInFrames<3?n:Math.min(2,Math.floor(3*n/shot.durationInFrames));
      phases.add(phase);
    }
    if(phases.size<Math.min(3,shot.durationInFrames))fail(label+' needs frame evidence for the beginning, middle and end');
  }
  for(const k of shots.keys())if(!seen.has(k))fail(k+' was not reviewed');
}
