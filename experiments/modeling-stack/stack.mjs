import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import RAPIER from '@dimforge/rapier3d-compat';
import {Box3, Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const root=path.dirname(fileURLToPath(import.meta.url));
const SHA=b=>createHash('sha256').update(b).digest('hex');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
const required=(ok,message)=>{if(!ok)throw Error(message);};
const near=(a,b,tol=1e-6)=>Math.abs(a-b)<=tol;
const idPattern=/^[a-z][a-z0-9-]{0,63}$/;
const finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const triple=(v,min,max)=>Array.isArray(v)&&v.length===3&&v.every(n=>finite(n,min,max));
const materials=new Set(['paper','steel','ink','coral']);
const keys=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));

export function validateSpec(spec){
 required(keys(spec,['version','units','parts','interaction','design'])&&spec.version===1&&spec.units==='mm','model version 1 with mm required');
 required(Array.isArray(spec.parts)&&spec.parts.length>0&&spec.parts.length<=128,'1–128 named parts required');
 const ids=new Set();
 for(const p of spec.parts){
  required(keys(p,['id','shape','size','center','material','purpose','holes'])&&typeof p.id==='string'&&idPattern.test(p.id)&&!ids.has(p.id),'unique stable part IDs required');
  ids.add(p.id);
  required(triple(p.center,-10000,10000)&&materials.has(p.material),'finite part center and Anatomy material required: '+p.id);
  const size=p.size;
  const count={box:3,cylinder:2,tube:3,plate:3}[p.shape];
  required(Number.isInteger(count)&&Array.isArray(size)&&size.length===count&&size.every(x=>finite(x,.2,10000)),'unsupported geometry or invalid size: '+p.id);
  if(p.shape==='tube')required(size[0]-size[1]>=.2,'tube needs a positive wall: '+p.id);
  if(p.shape==='plate'){
   required(Array.isArray(p.holes)&&p.holes.length>0&&p.holes.length<=24,'drilled plate requires through holes');
   for(const [i,h] of p.holes.entries()){
    required(keys(h,['center','radius'])&&Array.isArray(h.center)&&h.center.length===2&&h.center.every(v=>finite(v,-10000,10000))&&finite(h.radius,.2,5000),'invalid hole: '+p.id);
    required(h.center.every((v,k)=>Math.abs(v)+h.radius<=size[k]/2-.2),'hole outside plate: '+p.id);
    for(const other of p.holes.slice(0,i))required(Math.hypot(h.center[0]-other.center[0],h.center[1]-other.center[1])>=h.radius+other.radius+.2,'overlapping holes: '+p.id);
   }
  }else required(p.holes===undefined,'holes not supported for this body');
  if(spec.design)required(typeof p.purpose==='string'&&p.purpose.trim().length>=8,'each authored part needs purposeful function: '+p.id);
 }
 const d=spec.design;
 if(d!==undefined){
  required(keys(d,['mode','purpose','references','cause','visibleResult'])&&['invented','literal'].includes(d.mode)&&[d.purpose,d.cause,d.visibleResult].every(v=>typeof v==='string'&&v.trim().length>=15),'documented explanation and causal payoff required');
  required(Array.isArray(d.references)&&d.references.length>=(d.mode==='literal'?2:1)&&d.references.every(r=>keys(r,['source','view'])&&[r.source,r.view].every(v=>typeof v==='string'&&v.trim().length>=5))&&new Set(d.references.map(r=>r.view)).size===d.references.length,'distinct reference views required; literal objects need at least two');
 }
 const q=spec.interaction;
 if(q!==undefined){
  required(keys(q,['kind','moving','stop','speedMmPerSec','maxSteps','toleranceMm','attached'])&&q.kind==='slider-stop','unsupported physics interaction');
  const moving=spec.parts.find(p=>p.id===q.moving),stop=spec.parts.find(p=>p.id===q.stop);
  required(moving&&stop&&moving!==stop&&moving.shape==='box'&&stop.shape==='box','slider-stop needs distinct named box solids');
  required(finite(q.speedMmPerSec,1,120)&&Number.isInteger(q.maxSteps)&&finite(q.maxSteps,30,3600)&&finite(q.toleranceMm,.05,.75),'bounded physics settings required');
  if(q.attached!==undefined){
   required(Array.isArray(q.attached)&&q.attached.length<=32,'bounded attached group required');
   const connected=new Set([q.moving]);
   for(const a of q.attached){
    const part=spec.parts.find(p=>p.id===a?.id);
    required(keys(a,['id','parent'])&&part&&a.id!==q.stop&&!connected.has(a.id)&&connected.has(a.parent)&&['box','cylinder'].includes(part.shape),'attached parts must be supported convex solids with a connected parent');
    connected.add(a.id);
   }
  }
 }
 return spec;
}

function run(cmd,args,{timeout=180000}={}){
 const result=spawnSync(cmd,args,{encoding:'utf8',timeout,maxBuffer:4*1024*1024,env:{...process.env,PYTHONUNBUFFERED:'1'}});
 required(!result.error&&result.status===0,`${cmd} failed: ${result.error?.message??result.stderr?.trim()??result.stdout?.trim()??result.status}`);
 return result.stdout.trim();
}
function capabilities(){
 const python=process.env.WASAT_CAD_PYTHON||'python3',blender=process.env.WASAT_BLENDER||'blender';
 const tools={};
 for(const [name,fn] of Object.entries({
  cadquery:()=>run(python,['-c','import cadquery as cq; print(cq.__version__)'],{timeout:30000}).split('\n').at(-1),
  blender:()=>run(blender,['--version'],{timeout:30000}).split('\n')[0]
 })){
  try{tools[name]={status:'available',version:fn()};}
  catch(error){tools[name]={status:'blocked',reason:error.message.slice(0,400)};}
 }
 return {python,blender,tools};
}
export async function doctor(){
 const {tools}=capabilities();
 try{await RAPIER.init();const world=new RAPIER.World({x:0,y:0,z:0});world.step();world.free();tools.rapier={status:'available',version:RAPIER.version()};}
 catch(error){tools.rapier={status:'blocked',reason:String(error.message)};}
 return {status:Object.values(tools).every(t=>t.status==='available')?'available':'blocked',tools,releaseApproval:false};
}

function expectedGeometry(part){
 const [a,b,c]=part.size;
 if(part.shape==='box'||part.shape==='plate')return {half:[a/2,b/2,c/2],
  volume:(a*b-(part.holes??[]).reduce((sum,h)=>sum+Math.PI*h.radius*h.radius,0))*c};
 if(part.shape==='cylinder')return {half:[a,a,b/2],volume:Math.PI*a*a*b};
 return {half:[a,a,c/2],volume:Math.PI*(a*a-b*b)*c};
}
export function validateMeshes(spec,model){
 required(model?.version===1&&model.units==='mm'&&typeof model.cadquery==='string'&&Array.isArray(model.parts)&&model.parts.length===spec.parts.length,'incomplete CAD mesh output');
 const attachments=spec.interaction?.attached??[];
 required(Array.isArray(model.mounts??[])&&(model.mounts??[]).length===attachments.length&&attachments.every((a,i)=>a.id===model.mounts[i].id&&a.parent===model.mounts[i].parent&&finite(model.mounts[i].gapMm,0,0.05)),'missing or detached CAD mount evidence');
 for(const [i,m] of model.parts.entries()){
  const part=spec.parts[i],{half,volume}=expectedGeometry(part);
  required(m.id===part.id&&m.material===part.material&&triple(m.centerMm,-10000,10000)&&m.centerMm.every((n,k)=>near(n,part.center[k])),'CAD part identity, pivot or material mismatch');
  required(finite(m.volumeMm3,0,1e15)&&m.volumeMm3>0&&Math.abs(m.volumeMm3-volume)<=Math.max(1e-5,volume*1e-8),'CAD volume mismatch: '+part.id);
  required(Array.isArray(m.boundsMm)&&m.boundsMm.length===2&&m.boundsMm.every(v=>triple(v,-10000,10000))&&half.every((h,k)=>near(m.boundsMm[0][k],-h,0.08)&&near(m.boundsMm[1][k],h,0.08)),'CAD bounds mismatch: '+part.id);
  required(Array.isArray(m.verticesMm)&&m.verticesMm.length>=8&&m.verticesMm.length<=500000&&m.verticesMm.every(v=>triple(v,-10000,10000)),'invalid CAD vertices');
  required(Array.isArray(m.triangles)&&m.triangles.length>=12&&m.triangles.length<=1000000&&m.triangles.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(j=>Number.isInteger(j)&&j>=0&&j<m.verticesMm.length)),'invalid CAD triangles');
  for(let axis=0;axis<3;axis++){
   let low=Infinity,high=-Infinity;
   for(const p of m.verticesMm){low=Math.min(low,p[axis]);high=Math.max(high,p[axis]);}
   required(near(low,-half[axis],0.08)&&near(high,half[axis],0.08),'tessellated bounds mismatch: '+part.id);
  }
 }
 return model;
}

const meterVector=(x,y,z)=>new Vector3(x*.001,z*.001,-y*.001); // Blender Z-up -> glTF Y-up.
export async function verifyGlb(spec,bytes){
 // Actual Three loader, not only file header; no external URL, texture or scripts.
 required(bytes.length>=20&&bytes.toString('ascii',0,4)==='glTF'&&bytes.readUInt32LE(4)===2&&bytes.readUInt32LE(8)===bytes.length,'invalid GLB');
 required(bytes.readUInt32LE(16)===0x4e4f534a,'missing GLB JSON chunk');
 const data=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
 required(data.buffers?.length===1&&data.buffers.every(b=>b.uri===undefined)&&!data.images?.length&&!data.animations?.length&&!data.cameras?.length,'only self-contained original static geometry accepted');
 const previous=globalThis.ProgressEvent;
 if(typeof previous==='undefined')globalThis.ProgressEvent=class ProgressEvent extends Event{constructor(type,options={}){super(type);Object.assign(this,options);}};
 let gltf;
 try{gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');}
 finally{if(previous===undefined)delete globalThis.ProgressEvent;}
 gltf.scene.updateMatrixWorld(true);
 const found=[];
 gltf.scene.traverse(obj=>{if(obj.isMesh)found.push(obj);});
 required(found.length===spec.parts.length,'GLB part count mismatch');
 for(const part of spec.parts){
  const matches=found.filter(o=>o.name===part.id&&o.userData.wasatPartId===part.id);
  required(matches.length===1,'GLB missing or duplicate named mesh '+part.id);
  const obj=matches[0],b=new Box3().setFromObject(obj,true),center=b.getCenter(new Vector3()),extent=b.getSize(new Vector3());
  const {half}=expectedGeometry(part),expectedCenter=meterVector(...part.center),expectedExtent=new Vector3(half[0]*.002,half[2]*.002,half[1]*.002);
  required(center.distanceTo(expectedCenter)<0.00012&&extent.distanceTo(expectedExtent)<0.0002,'Three.js GLB world bounds/pivot mismatch: '+part.id);
  required(obj.getWorldPosition(new Vector3()).distanceTo(expectedCenter)<1e-6,'Three.js GLB origin mismatch: '+part.id);
  required(obj.material?.name===part.material,'GLB material mismatch: '+part.id);
 }
 return found.map(o=>o.name).sort();
}

export async function simulateInteraction(spec,model){
 if(!spec.interaction)return {status:'not-selected',reason:'geometry-only'};
 const q=spec.interaction,moving=spec.parts.find(p=>p.id===q.moving),stop=spec.parts.find(p=>p.id===q.stop);
 const movingIds=new Set([q.moving,...(q.attached??[]).map(a=>a.id)]);
 const group=spec.parts.filter(p=>movingIds.has(p.id));
 const overlapYZ=[1,2].every(k=>Math.abs(moving.center[k]-stop.center[k])<(moving.size[k]+stop.size[k])/2-q.toleranceMm);
 const expected=stop.center[0]-stop.size[0]/2-(moving.center[0]+moving.size[0]/2);
 required(overlapYZ&&expected>q.toleranceMm,'named stop must intersect slider path in +X with positive initial gap');
 // Independent geometric guard for supported straight-line fixture: swept AABB of a box.
 for(const member of group)for(const part of spec.parts.filter(p=>!movingIds.has(p.id)&&(p!==stop||member!==moving))){
  const half=expectedGeometry(part).half,mh=expectedGeometry(member).half;
  const swept=[member.center.map((v,k)=>v-mh[k]),member.center.map((v,k)=>v+mh[k]+(k===0?expected:0))];
  const depth=half.map((h,k)=>Math.min(swept[1][k],part.center[k]+h)-Math.max(swept[0][k],part.center[k]-h));
  required(depth.some(d=>d<=1e-6),'unintended swept-volume obstruction or unsupported concave path: '+member.id+' / '+part.id);
 }
 required(q.speedMmPerSec*q.maxSteps/120>expected+q.toleranceMm,'insufficient simulation horizon');
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 const scale=.1,V=([x,y,z])=>({x:x*scale,y:y*scale,z:z*scale});
 const map=new Map();let mover,body,stable=0,contact=false,trace=[];
 try{
  world.timestep=1/120;world.numSolverIterations=12;
  const desc=RAPIER.RigidBodyDesc.dynamic().lockRotations().enabledTranslations(true,false,false).setCcdEnabled(true);
  const mp=V(moving.center);desc.setTranslation(mp.x,mp.y,mp.z);body=world.createRigidBody(desc);
  for(const part of spec.parts){
   const dynamic=movingIds.has(part.id);
   let rigid=body;
   if(!dynamic){const fixed=RAPIER.RigidBodyDesc.fixed(),pos=V(part.center);fixed.setTranslation(pos.x,pos.y,pos.z);rigid=world.createRigidBody(fixed);}
   const mesh=model.parts.find(m=>m.id===part.id);
   let collider;
   if(part.shape==='box')collider=RAPIER.ColliderDesc.cuboid(...part.size.map(x=>x*scale/2));
   else if(dynamic)collider=RAPIER.ColliderDesc.convexHull(Float32Array.from(mesh.verticesMm.flat().map(n=>n*scale)));
   else collider=RAPIER.ColliderDesc.trimesh(Float32Array.from(mesh.verticesMm.flat().map(n=>n*scale)),Uint32Array.from(mesh.triangles.flat()));
   required(collider,'could not construct collider: '+part.id);
   if(dynamic){const offset=V(part.center.map((v,k)=>v-moving.center[k]));collider.setTranslation(offset.x,offset.y,offset.z);}
   const c=world.createCollider(collider.setFriction(0).setRestitution(0),rigid);
   map.set(part.id,c);if(part===moving)mover=c;
  }
  for(let step=1;step<=q.maxSteps;step++){
   const remaining=expected-(body.translation().x/scale-moving.center[0]);
   const approachSpeed=Math.min(q.speedMmPerSec,Math.max(2,remaining*60));
   body.setLinvel({x:approachSpeed*scale,y:0,z:0},true);
   world.step();
   const t=body.translation(),distance=t.x/scale-moving.center[0];
   required(Number.isFinite(distance)&&distance>=-q.toleranceMm&&distance<=expected+q.toleranceMm,'slider overshoot/penetration at step '+step);
   required(near(t.y/scale,moving.center[1],q.toleranceMm)&&near(t.z/scale,moving.center[2],q.toleranceMm),'slider left its guide');
   let touching=false;
   for(const [movingId,mc] of map)for(const [partId,c] of map){
    if(!movingIds.has(movingId)||movingIds.has(partId))continue;
    world.contactPair(mc,c,manifold=>{
     for(let i=0;i<manifold.numContacts();i++){
      const d=manifold.contactDist(i)/scale;
      required(Number.isFinite(d)&&d>=-q.toleranceMm,'penetration: '+partId);
      if(movingId===q.moving&&partId===q.stop&&Math.abs(d)<=q.toleranceMm)touching=true;
     }
    });
   }
   trace.push([step,Number(distance.toFixed(6)),touching]);
   stable=touching&&near(distance,expected,q.toleranceMm)?stable+1:0;
   if(stable>=12){contact=true;break;}
  }
  required(contact,'no sustained contact with designated stop');
  return {status:'passed',kind:q.kind,moving:q.moving,stop:q.stop,expectedTravelMm:expected,
   finalTravelMm:trace.at(-1)[1],fps:120,trace,attached:[...movingIds].filter(id=>id!==q.moving),
   firstContactStep:trace.find(row=>row[2])?.[0],rapier:RAPIER.version(),releaseApproval:false};
 }finally{world.free();}
}

const artifacts=['spec.json','meshes.json','model.glb','physics.json'];
const codeInputs=['stack.mjs','cad_backend.py','blender_backend.py','requirements.txt','../../package-lock.json'];
function codeHashes(){return Object.fromEntries(codeInputs.map(name=>[name,SHA(fs.readFileSync(path.resolve(root,name)))]));}
function safeOutput(dir){
 const repo=path.resolve(root,'../..'),parent=fs.realpathSync(path.dirname(dir));
 const resolved=path.join(parent,path.basename(dir));
 const relative=path.relative(repo,resolved);
 required(relative==='..'||relative.startsWith('..'+path.sep)||relative.startsWith('out'+path.sep),'model output inside repository must be under ignored out/');
 return resolved;
}

function hashes(dir){return Object.fromEntries(artifacts.map(name=>[name,SHA(fs.readFileSync(path.join(dir,name)))]));}
export async function verify(dir){
 const receipt=read(path.join(dir,'receipt.json'));
 required(receipt?.version===1&&receipt.releaseApproval===false&&JSON.stringify(receipt.codeHashes)===JSON.stringify(codeHashes())&&JSON.stringify(receipt.hashes)===JSON.stringify(hashes(dir)),'stale or incomplete modeling receipt');
 const spec=validateSpec(read(path.join(dir,'spec.json'))),model=validateMeshes(spec,read(path.join(dir,'meshes.json')));
 const parts=await verifyGlb(spec,fs.readFileSync(path.join(dir,'model.glb')));
 const physics=await simulateInteraction(spec,model);
 required(JSON.stringify(physics)===JSON.stringify(read(path.join(dir,'physics.json'))),'physics replay differs from recorded evidence');
 return {status:'verified',parts,interaction:physics.status,releaseApproval:false};
}
export async function build(specPath,out){
 out=safeOutput(out);
 const source=fs.readFileSync(specPath),spec=validateSpec(JSON.parse(source.toString('utf8')));
 const {python,blender,tools}=capabilities();
 required(Object.values(tools).every(t=>t.status==='available'),'CAD/Blender unavailable: '+JSON.stringify(tools));
 fs.mkdirSync(out,{recursive:false}); // never overwrite a prior receipt
 const p=name=>path.join(out,name);
 fs.writeFileSync(p('spec.json'),source,{flag:'wx'});
 run(python,[path.join(root,'cad_backend.py'),p('spec.json'),p('meshes.json')]);
 const model=validateMeshes(spec,read(p('meshes.json')));
 const physics=await simulateInteraction(spec,model);
 write(p('physics.json'),physics);
 run(blender,['--background','--factory-startup','--python-exit-code','1','--python',path.join(root,'blender_backend.py'),'--',p('meshes.json'),p('model.glb')]);
 const parts=await verifyGlb(spec,fs.readFileSync(p('model.glb')));
 write(p('receipt.json'),{version:1,tools,codeHashes:codeHashes(),hashes:hashes(out),parts,interaction:physics.status,releaseApproval:false});
 return verify(out);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [cmd,...args]=process.argv.slice(2);let result;
  if(cmd==='doctor'&&args.length===0){result=await doctor();if(result.status!=='available')process.exitCode=1;}
  else if(cmd==='build'&&args.length===2)result=await build(path.resolve(args[0]),path.resolve(args[1]));
  else if(cmd==='verify'&&args.length===1)result=await verify(path.resolve(args[0]));
  else throw Error('usage: stack.mjs doctor | build SPEC.json NEW_OUTPUT_DIR | verify OUTPUT_DIR');
  console.log(JSON.stringify(result,null,2));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
