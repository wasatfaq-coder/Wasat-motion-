import {generatedDesignFor,generatedBinding,generatedSemanticParts,generatedDimensionsMatch} from './mechanism-inventor.mjs';
import {selectedUsesMechanism} from './mechanism-invention.mjs';
import {verifyMechanismInventionStage,verifyInventionCraftPlan} from './mechanism-invention-role.mjs';
import {isDeepStrictEqual} from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {tsImport} from 'tsx/esm/api';

const inside=(root,file)=>file.startsWith(root+path.sep);
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const inventory=model=>[...model.R.solids,...model.R.routes].map(p=>p.name).sort();
const geometry=s=>Object.fromEntries(['name','kind','F','poly','s0','s1','o','axes','half','r','points','radii','round','flats','cut'].filter(k=>s[k]!==undefined).map(k=>[k,s[k]]));
const allGeometry=model=>model.R.solids.map(geometry).sort((a,b)=>a.name.localeCompare(b.name));
export const sceneNeedsCraftTrajectory=sc=>Boolean(sc&&(sc.mode==='mechanism'||Object.hasOwn(sc,'mechanism')||Object.hasOwn(sc,'craft')));

/** A strict authored mechanism must have a real per-frame sweep, with an explicit
 * blueprint/owner inventory and contacts covering its mount hierarchy. The old
 * scope-less fixtures and an empty un-authored topic are not a production pass.
 */
export async function inspectCraftTrajectory(root, slug, register, timeline, contentDir) {
  const issues=[],reports=[];
  if(register?.productionFlowVersion===undefined||!timeline?.scenes?.some(shot=>sceneNeedsCraftTrajectory(register.scenes?.[shot.id])))return {issues,reports};
  const topic=path.resolve(root,'src','projects',slug),content=contentDir??path.resolve(root,'projects',slug,'content');
  const shots=timeline.scenes;
  const moduleCache=new Map();
  const validator=await tsImport(new URL('../../src/lib/blueprint-contact-trajectory.ts',import.meta.url).href,import.meta.url);
  for(const shot of shots){
    const sc=register.scenes?.[shot.id];
    if(!sceneNeedsCraftTrajectory(sc))continue;
    const prefix=shot.id+'/'+sc.mechanism,card=register.mechanisms?.[sc.mechanism];
    const fail=msg=>issues.push('craft trajectory '+prefix+': '+msg);
    try{
      if(!/^[a-z][a-z0-9-]*$/.test(sc.mechanism??'')||!card?.craft?.model||
          typeof card.craft.model!=='string'||path.isAbsolute(card.craft.model)||!card.craft.model.endsWith('.parts.ts'))
        throw Error('an authored mechanism requires its topic-owned craft model');
      if(sc.craft&&(sc.craft.model!==card.craft.model||(sc.craft.export!==undefined&&sc.craft.export!==(card.craft.export??'MECHANISM'))))
        throw Error('scene craft declaration disagrees with its registered model');
      const model=path.resolve(topic,card.craft.model);
      if(!inside(topic,model)||!inside(fs.realpathSync(topic),fs.realpathSync(model)))throw Error('craft model escaped topic');
      const planFile=path.resolve(content,'mechanisms',sc.mechanism+'.craft.json');
      const plan=read(planFile);
      if(!moduleCache.has(model))moduleCache.set(model,await tsImport(pathToFileURL(model).href,import.meta.url));
      const mod=moduleCache.get(model);
      let generated;
      if(register.explanationSelection?.version===3){
        const manifest=read(path.join(content,'production-scenes.json'));
        const staged=manifest.scenes.find(s=>s.id===shot.id);
        if(sc.mode==='mechanism'&&!selectedUsesMechanism(staged?.explanation))throw Error('fictional mechanism has no selected v3 inventor design');
        if(selectedUsesMechanism(staged?.explanation)){
          verifyMechanismInventionStage(root,slug,register,manifest);
          const candidate=verifyInventionCraftPlan(staged,register,plan);
          const design=generatedDesignFor(candidate,staged.explanation.question);
          if(design){
            const binding=generatedBinding(candidate,staged.explanation.question,plan.invention?.azimuth);
            if(!isDeepStrictEqual(design,mod.design)||!isDeepStrictEqual(binding,mod.invention)||!isDeepStrictEqual(binding,plan.invention))
              throw Error('generated model design differs from the selected author recipe');
            const {makeInvention}=await tsImport(new URL('../../src/lib/invented-assembly.ts',import.meta.url).href,import.meta.url);
            generated=makeInvention(sc.mechanism,design.cells,candidate.limit,binding.azimuth,generatedSemanticParts(candidate));
            if(!generatedDimensionsMatch(candidate,generated)||!isDeepStrictEqual(generated.craft,{limit:plan.limit,parts:plan.parts,motion:plan.motion}))
              throw Error('generated inventory, dimensions or motion differ from the selected recipe');
          }else if(mod.invention!==undefined||plan.invention!==undefined)throw Error('stale generated mechanism model: the selected design has no builder recipe');
        }else if(mod.invention!==undefined||plan.invention!==undefined)throw Error('generated model cannot be hidden behind another v3 approach');
      }
      const sweep=mod.stateSweep,proof=mod.contactTrajectory,canonical=mod[card.craft.export??'MECHANISM'];
      if(canonical?.role!=='mechanism'||typeof canonical.name!=='string'||!Array.isArray(canonical?.R?.solids)||!Array.isArray(canonical.R.routes))
        throw Error('missing canonical authored mechanism Assembly export');
      if(!sweep||!proof||typeof sweep!=='object'||typeof proof!=='object'||Array.isArray(sweep)||Array.isArray(proof))
        throw Error('export stateSweep and contactTrajectory descriptors, keyed by the same named pose builder');
      const keys=Object.keys(sweep);
      if(!keys.length||keys.length!==Object.keys(proof).length||keys.some(k=>!Object.hasOwn(proof,k)||typeof sweep[k]!=='function'))
        throw Error('contactTrajectory does not cover every declared pose sweep');
      if(!Array.isArray(plan.parts)||!Array.isArray(plan.motion)||!plan.motion.length)throw Error('missing motion inventory');
      const mounts=new Map(plan.parts.flatMap(p=>p.ids.map(id=>[id,p.mount])));
      if(!mounts.size)throw Error('missing part inventory');
      const moving=plan.motion;
      for(const key of keys){
        const d=proof[key];
        if(!d?.sheet||!Array.isArray(d.sheet.parts)||!Array.isArray(d.sheet.contacts))
          throw Error('missing blueprint contact sheet for '+key);
        // Every motion member and its guide and parents must map to actual
        // authored pieces. Static decorative pieces remain object-audit duties.
        const needed=new Set(plan.motion.flatMap(m=>[m.guide,...m.members]));
        for(const id of needed){
          let p=id;const visited=new Set();
          while(p!=='ground'){
            if(visited.has(p)||!mounts.has(p))throw Error('bad craft mount '+id);
            visited.add(p);needed.add(p);p=mounts.get(p);
          }
        }
        const byId=new Map(d.sheet.parts.map(p=>[p.id,p]));
        if([...needed].some(id=>!byId.has(id))||d.sheet.parts.some(p=>mounts.get(p.id)!==p.mount))
          throw Error('missing motion member, guide or mount chain in '+key+' blueprint');
        for(const motion of plan.motion.filter(m=>['rotate','screw'].includes(m.kind))){
          if(!Number.isFinite(motion.angleDeg)||typeof motion.witness!=='string'||!motion.members.includes(motion.witness))
            throw Error('rotating group '+motion.id+' requires declared angleDeg and an off-axis material witness');
        }
        if(plan.motion.some(m=>m.kind==='deform'))throw Error('deform contact trajectory needs specialized verification; not proven by a static seat');
        if(!Array.isArray(d.bindings)||d.bindings.some(b=>b.solidName!==canonical.name+'.'+b.partId))
          throw Error('trajectory bindings must name the exact craft model part, not an alias');
        const expected=JSON.stringify(inventory(canonical)),home=JSON.stringify(allGeometry(canonical));
        if(generated&&(!generated.stateSweep[key]||JSON.stringify(inventory(generated.MECHANISM))!==expected||JSON.stringify(allGeometry(generated.MECHANISM))!==home))
          throw Error('generated canonical geometry differs from the selected recipe');
        const rebuild=phase=>{
          const model=sweep[key](phase);
          if(model?.role!=='mechanism'||model.name!==canonical.name||JSON.stringify(inventory(model))!==expected)
            throw Error('pose inventory differs from canonical mechanism');
          if(phase===0&&JSON.stringify(allGeometry(model))!==home)
            throw Error('initial pose geometry differs from canonical mechanism');
          if(generated&&JSON.stringify(allGeometry(model))!==JSON.stringify(allGeometry(generated.stateSweep[key](phase))))
            throw Error('actual frame geometry differs from the generated author recipe');
          return model;
        };
        const result=validator.verifyBlueprintContactTrajectory(d,shot.durationInFrames,rebuild,moving);
        reports.push({scene:shot.id,sweep:key,...result});
        if(result.status!=='pass')fail(key+' — '+result.issues.join('; '));
      }
    }catch(error){fail(error.message);}
  }
  return {issues,reports};
}
