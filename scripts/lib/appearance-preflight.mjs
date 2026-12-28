import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {compareAppearancePreview} from './appearance-preview-match.mjs';
import {checkAnatomyStyle} from './anatomy-style.mjs';
import {digestFile,fingerprintFrameSource} from './frame-determinism.mjs';
import {checkReferenceFidelity,checkReferenceFidelityReview} from './reference-fidelity.mjs';
import {inspectProductionReadiness,productionFlowPolicy} from './production-readiness.mjs';
import {pascalOf} from './topic.mjs';
import {phoneArtChecks} from './phone-art.mjs';

const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const key=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]*$/.test(s);
const arr=x=>Array.isArray(x)?x:[];
const concrete=s=>typeof s==='string'&&s.trim().split(/\s+/).length>=4;
const reviewer=x=>x?.independent===true&&['human','model'].includes(x.kind)&&typeof x.name==='string'&&!!x.name.trim();
const name=s=>String(s??'').normalize('NFKC').trim().toLowerCase();
const reject=(ok,msg)=>{if(!ok)throw new Error('Anatomy appearance: '+msg);};
const own=(root,relative)=>{
 const full=path.resolve(root,relative);
 const rel=path.relative(root,full);
 reject(rel&&!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep),'evidence must be within its own directory');
 const actual=fs.realpathSync(full);
 reject(actual===full&&fs.statSync(actual).isFile(),'evidence must be an ordinary local file, not a symlink');
 return full;
};
const PNG=Buffer.from([137,80,78,71,13,10,26,10]);
function pngDigest(file,inspect){
 const stat=fs.statSync(file);
 reject(stat.size>=64&&stat.size<=8*1024*1024,'a 360×640 PNG witness is required');
 const b=fs.readFileSync(file);
 reject(b.subarray(0,8).equals(PNG)&&b.subarray(12,16).toString()==='IHDR'&&b.readUInt32BE(16)===360&&b.readUInt32BE(20)===640,'a 360×640 PNG witness is required');
 let p;
 try {p=execFileSync('ffmpeg',['-v','error','-xerror','-nostdin','-threads','1','-i',file,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:1048576,timeout:15000});}
 catch {throw new Error('Anatomy appearance: witness PNG could not be decoded');}
 reject(p.length===360*640*3,'witness must decode as a phone-size frame');
 inspect(p);
 return {sha256:digestFile(file),pixelSha256:createHash('sha256').update(p).digest('hex')};
}
// Both pack writer and verifier use the same digest, including every selected
// comparison plate. The legacy one-plate format is retained only when no
// per-scene reference contract applies. A hash binds evidence, not visual truth.
export function appearanceEvidenceSha({root,slug,selection,frames,sceneIds,requireSceneRefs=false}){
 const refDir=path.resolve(root,'styles','anatomy','refs');
 const namedRef=ref=>{
  reject(typeof ref==='string'&&/^AnatomyUniversal-\d+\.png$/.test(ref),'compare with a named Anatomy reference frame from the kit');
  return digestFile(own(refDir,ref));
 };
 const base=[slug,selection.author,selection.styleReference,namedRef(selection.styleReference),frames];
 const refs=selection.sceneReferences;
 if(refs===undefined&&!requireSceneRefs)return sha(base);
 reject(refs&&typeof refs==='object'&&!Array.isArray(refs)&&Object.keys(refs).length===sceneIds.length&&sceneIds.every(id=>Object.hasOwn(refs,id)),'every timed scene needs an individually selected reference');
 const plates=sceneIds.map(id=>{
  const r=refs[id];
  reject(r&&r.isFallback===false&&typeof r.category==='string'&&r.category.trim()&&concrete(r.rationale),'scene '+id+' needs a specific reference rationale (not a fallback)');
  return [id,r.ref,r.category,r.rationale,namedRef(r.ref)];
 });
 return sha([...base,plates]);
}
export function appearancePolicy(register){
 return productionFlowPolicy(register) || register?.appearancePolicyVersion!==undefined || register?.appearancePreflight?.required===true;
}
export function canonicalAppearanceTopic(root,slug){
 reject(key(slug),'a valid project topic is required');
 const content=path.resolve(root,'projects',slug,'content');
 return {slug,content,register:read(path.join(content,'visual-register.json')),
  timelinePath:path.resolve(root,'src','projects',slug,'data','timeline.json')};
}
export function verifyAppearance(root,slug,{identityOnly=false,includeWitnesses=false}={}){
 const t=canonicalAppearanceTopic(root,slug),reg=t.register;
 if(!identityOnly&&!appearancePolicy(reg))return null;
 reject(reg.appearancePolicyVersion===1&&reg.appearancePreflight?.required===true&&reg.appearancePreflight?.version===1,'new topic policy must stay enabled (version 1)');
 reject(reg.referenceFidelity?.required===true&&reg.anatomyStyle?.required===true,'real-object references and style inventories must remain enabled');
 let predecessorsSha256;
 if(productionFlowPolicy(reg)){
  const readiness=inspectProductionReadiness(root,slug), blocked=readiness.stages.find(s=>s.status==='blocked');
  reject(!blocked&&readiness.predecessorsSha256,blocked?blocked.id+': '+blocked.detail:'production predecessors are unverified');
  predecessorsSha256=readiness.predecessorsSha256;
 }
 const tl=read(t.timelinePath), plan=read(path.join(t.content,'production-scenes.json'));
 const views=path.join(t.content,'reviews','appearance-frames');
 const selection=read(path.join(views,'frames.json'));
 const author=selection.author;
 reject(typeof author==='string'&&author.trim()&&(!reg.eventDirection?.referenceGate?.maker||name(author)===name(reg.eventDirection.referenceGate.maker)),'record the actual author (matching the staged maker)');
 reject(selection.version===1&&Array.isArray(selection.frames),'use appearance-frames/frames.json version 1');
 reject(Array.isArray(tl.scenes)&&tl.scenes.length>0&&tl.fps===60,'a timed scene plan at 60 fps is required');
 const shots=new Map();let next=0;
 for(const s of tl.scenes){
  reject(key(s?.id)&&!shots.has(s.id)&&s.from===next&&Number.isSafeInteger(s.durationInFrames)&&s.durationInFrames>0,'the timed scene ranges must be contiguous and uniquely named');
  shots.set(s.id,s);next+=s.durationInFrames;
 }
 reject(tl.totalFrames===next,'scene ranges must cover the whole timeline');
 reject(arr(plan.scenes).length===shots.size&&new Set(arr(plan.scenes).map(s=>s.id)).size===shots.size&&arr(plan.scenes).every(s=>shots.has(s.id)),'all timed scenes need authored cards');
 const violations=[];
 const add=(_,m)=>violations.push(m);
 checkAnatomyStyle(reg,[...shots.keys()],add);
 checkReferenceFidelity(reg,add);
 for(const id of shots.keys()){
  const sc=reg.scenes?.[id];
  const objects=arr(sc?.objects);
  reject(Array.isArray(sc?.realObjects)&&Array.isArray(sc?.visualLayers),'scene '+id+' must inventory physical subjects, including props, or explicitly declare no real objects');
  for(const o of objects){
   reject(key(o?.id)&&typeof o.model==='string'&&o.model.endsWith('.parts.ts')&&['real','invented'].includes(o.reality)
    &&(sc.realObjects.includes(o.id)===(o.reality==='real')),'object '+id+'/'+o?.id+' requires a parts model and matching real/invented registration');
   const src=path.resolve(root,'src');
   own(src,path.relative(src,path.resolve(src,'projects',slug,o.model)));
  }
  for(const object of sc.realObjects)reject(objects.some(o=>o.id===object&&o.reality==='real'),'real object '+id+'/'+object+' must use the registered assembly');
 }
 reject(!violations.length,violations.join('; '));
 reject(selection.frames.length>=shots.size&&selection.frames.length<=shots.size*12,'select between 1 and 12 distinct frames per scene');
 const art=productionFlowPolicy(reg)||selection.frames.some(w=>w?.studies!==undefined)?phoneArtChecks(reg.scenes):null;
 const claimed=new Set(),pixels=new Set(),frameSet=new Set(),counts=new Map();
 const frames=selection.frames.map(w=>{
  const s=shots.get(w?.scene);
  reject(s&&Number.isSafeInteger(w.frame)&&w.frame>=s.from&&w.frame<s.from+s.durationInFrames&&!frameSet.has(w.frame),'each witness must be a unique timed frame of its scene');
  reject(typeof w.file==='string'&&/^[a-z0-9][a-z0-9-]*\.png$/.test(w.file)&&!claimed.has(w.file),'each frame needs a distinct local PNG');
  const actual=pngDigest(own(views,w.file),rgb=>art?.frame(w,rgb));
  reject(!pixels.has(actual.pixelSha256),'a duplicate picture cannot prove another witness');
  claimed.add(w.file);pixels.add(actual.pixelSha256);frameSet.add(w.frame); counts.set(s.id,(counts.get(s.id)??0)+1);
  return {...w,...actual};
 }).sort((a,b)=>a.frame-b.frame);
 reject([...shots.keys()].every(id=>counts.has(id))&&[...counts.values()].every(n=>n<=12),'each scene needs 1–12 decoded witnesses');
 art?.complete();
 const composition=pascalOf(slug)+'Main';
 const sourceSha256=sha([fingerprintFrameSource({root,composition,timeline:tl,witnesses:[]}),reg,plan]);
 const evidenceSha256=appearanceEvidenceSha({root,slug,selection,frames,sceneIds:[...shots.keys()],requireSceneRefs:reg.extendedQA?.required===true});
 const identity={version:1,topic:slug,sourceSha256,evidenceSha256,...(predecessorsSha256?{predecessorsSha256}:{})};
 if(identityOnly)return {...identity,frames};
 const review=read(path.join(t.content,'reviews','appearance.json'));
 reject(review?.version===1&&review.status==='pass'&&review.topic===slug&&review.sourceSha256===sourceSha256&&review.evidenceSha256===evidenceSha256,'review is missing or stale; check the current source, style reference and exact rendered stills');
 reject(!predecessorsSha256||review.predecessorsSha256===predecessorsSha256,'upstream evidence changed; review appearance against the current verified pilot and early animatic');
 reject(reviewer(review.reviewer)&&name(review.reviewer.name)!==name(author),'the reviewer must be named and different from the author');
 reject(Array.isArray(review.openFindings)&&review.openFindings.length===0,'resolve open appearance findings before rendering');
 const seen=new Set();
 for(const x of arr(review.scenes)){
  const s=shots.get(x?.id);
  reject(s&&!seen.has(s.id),'duplicate or unknown scene in the appearance review');
  seen.add(s.id);
  for(const flag of ['matchesStyle','detailsReadable','supportsVisible','noStandIns','diagramHonest'])
   reject(x[flag]===true,s.id+' is missing a passing check for '+flag);
  reject(concrete(x.observation),'write a concrete comparison for '+s.id);
  const scene=reg.scenes[s.id];
  const physical=scene.visualLayers.filter(i=>['object','character','mechanism'].includes(i.kind));
  const checked=new Set();
  for(const o of arr(x.parts)){
   reject(physical.some(i=>i.id===o?.id)&&!checked.has(o.id)&&frames.some(f=>f.scene===s.id&&f.frame===o.frame)
    &&concrete(o.observation)&&o.matches===true,'each physical subject in '+s.id+' needs its own observation and matching frame');
   art?.review(s.id,o);
   checked.add(o.id);
  }
  reject(physical.every(i=>checked.has(i.id)),'a physical subject in '+s.id+' was not compared');
 }
 reject(seen.size===shots.size,'every timed scene needs an appearance review');
 const checks=arr(review.checks);
 for(const c of checks)reject(frames.some(f=>f.scene===c?.scene&&f.frame===c.frame),'a real-object landmark requires an exact witness still');
 checkReferenceFidelityReview(reg,{...review,sha256:evidenceSha256,checks},evidenceSha256,add,tl);
 reject(!violations.length,violations.join('; '));
 return {...identity,reviewSha256:sha(review),author,...(includeWitnesses?{frames,fps:tl.fps,totalFrames:tl.totalFrames}:{})};
}

export function previewTopic(root,absolute,claimed){
 const parts=path.relative(path.resolve(root,'out'),absolute).split(path.sep);
 const scoped=parts.length>=2&&key(parts[0])&&fs.existsSync(path.resolve(root,'projects',parts[0],'content','visual-register.json'))?parts[0]:null;
 if(claimed!=null)reject(key(claimed)&&(!scoped||scoped===claimed),'review topic conflicts with the artifact path');
 return scoped??claimed??null;
}
export function verifyPreviewAppearance(root,absolute,review,artifactSha256){
 const topic=previewTopic(root,absolute,review?.topic);
 if(!topic){
  reject(!absolute.endsWith('.preview.mp4'),'video previews require an explicit project topic or their canonical out/<topic> directory');
  return null;
 }
 const video=absolute.endsWith('.preview.mp4');
 const current=verifyAppearance(root,topic,{includeWitnesses:video});
 if(!current){
  reject(!review?.appearance,'the topic no longer declares the previously reviewed appearance policy');
  reject(!absolute.endsWith('.preview.mp4')||previewTopic(root,absolute)===topic,'legacy video previews must stay under their canonical out/<topic> directory');
  return {topic};
 }
 const x=review?.appearance;
 reject(x?.artifactSha256===artifactSha256&&x.sourceSha256===current.sourceSha256&&x.reviewSha256===current.reviewSha256,
  'compare the appearance again on this exact preview and bind it to the current preflight');
 reject(reviewer(review.reviewer)&&name(review.reviewer.name)!==name(current.author)&&x.matchesApprovedAppearance===true&&concrete(x.observation),
  'the preview still needs a separate visual comparison with the approved appearance');
 if(video){
  const views=path.join(root,'projects',topic,'content','reviews','appearance-frames');
  try {
   compareAppearancePreview({file:absolute,fps:current.fps,totalFrames:current.totalFrames,
    witnesses:current.frames.map(w=>({...w,file:own(views,w.file)}))});
  } catch(e){ reject(false,e.message); }
 }
 return {topic,appearance:x};
}
