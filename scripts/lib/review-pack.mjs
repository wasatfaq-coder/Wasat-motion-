import fs from 'node:fs';
import path from 'node:path';
import {auditSceneAnatomyRefs} from './anatomy-qa-extended.mjs';

// Each production owns its visual comparisons. Never infer them from the
// diagnostic topic or use the pilot's single style plate as a fallback.
export function readSceneReferences(content,timeline,refsDir) {
  const {sceneReferences:refs}=JSON.parse(fs.readFileSync(path.join(content,'review-pack.json'),'utf8'));
  const ids=timeline.scenes.map(s=>s.id);
  if (!ids.length || new Set(ids).size!==ids.length || Object.keys(refs??{}).length!==ids.length ||
      ids.some(id=>!Object.hasOwn(refs,id) || refs[id]?.isFallback!==false ||
        !/^AnatomyUniversal-[0-9]+\.png$/.test(refs[id]?.ref) ||
        typeof refs[id]?.category!=='string' || !refs[id].category.trim() ||
        typeof refs[id]?.rationale!=='string' || refs[id].rationale.trim().length<20) ||
      auditSceneAnatomyRefs(refs,refsDir).defects.length)
    throw Error('review-pack.json needs a specific reference and rationale for every timed scene');
  return refs;
}

export function readReviewPack(root,slug) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw Error('Invalid topic slug');
  const content=path.join(root,'projects',slug,'content');
  const refsDir=path.join(root,'styles/anatomy/refs');
  const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
  const timeline=read(path.join(root,'src/projects',slug,'data/timeline.json'));
  const config=read(path.join(content,'review-pack.json'));
  if (!config.pilotScene || !timeline.scenes.some(s=>s.id===config.pilotScene) ||
      !read(path.join(content,'production-scenes.json')).scenes.some(s=>s.id===config.pilotScene) ||
      !['technical','social','abstract','default'].includes(config.profile) ||
      !/^AnatomyUniversal-[0-9]+\.png$/.test(config.styleReference) ||
      !fs.existsSync(path.join(refsDir,config.styleReference)))
    throw Error('Incomplete review-pack.json for '+slug);
  return {...config,sceneReferences:readSceneReferences(content,timeline,refsDir)};
}
