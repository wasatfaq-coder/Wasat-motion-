import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {inferredAudioMode,sceneAudioMode} from './speech-tokens.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const insist = (ok, message) => { if (!ok) throw new Error(message); };
const nonempty = s => typeof s === 'string' && s.trim() === s && s.length > 0;
const unique = xs => Array.isArray(xs) && xs.length > 0 && xs.every(nonempty) && new Set(xs).size === xs.length;

// The remaining required reviews already have their own media-bound gates.
// A role is not a pass just because its markdown profile exists.
export const stageRoles = Object.freeze({
  sources: ['fact-checker'],
  staging: ['metaphor-auditor', 'anatomy-retention-editor'],
  timing: ['anatomy-retention-editor'],
});
const requirements = {
  'sources/fact-checker': ['claim-source', 'factual-limits'],
  'staging/metaphor-auditor': ['mapping-and-limit', 'visible-cause-result', 'principle-diversity-and-reuse', 'necessary-parts-and-drive'],
  'staging/anatomy-retention-editor': ['visual-diversity', 'viewer-focus'],
  'timing/anatomy-retention-editor': ['spoken-beat-action', 'meaningful-motion'],
};

export function roleRequest(root, slug, stage, role) {
  insist(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug), 'invalid topic slug');
  insist(stageRoles[stage]?.includes(role), 'unknown required stage/role');
  const content = 'projects/'+slug+'/content/';
  const script = read(path.join(root, content, 'script.json'));
  const ids = script.scenes?.map(scene => scene.id);
  insist(unique(ids)&&ids.every(id=>/^[a-z0-9][a-z0-9_-]*$/i.test(id)), 'role review needs unique valid authored scene IDs');
  const files = ['scope-approval.json','script.json','dossier.json'];
  if (stage !== 'sources') files.push('production-scenes.json','visual-register.json');
  const modern=stage!=='sources'&&read(path.join(root,content,'visual-register.json'))?.explanationSelection?.version===3;
  if(modern)files.push('mechanism-invention.json');
  if (stage === 'timing') files.push('timing.json','directing-plan.json');
  const rels = files.map(f => content+f);
  if (stage === 'timing') {
    rels.push('src/projects/'+slug+'/data/timeline.json');
    const mode=inferredAudioMode(script,read(path.join(root,content,'visual-register.json')));
    for(const scene of script.scenes)if(sceneAudioMode(scene,mode)==='voiced'){
      rels.push(content+'transcripts/'+scene.id+'.json','public/'+slug+'/audio/vo/'+scene.id+'.mp3');
    }
  }
  const authorFile = content+'review-authors.json';
  const authors = read(path.join(root, authorFile));
  insist(authors.version===1 && unique(authors.stages?.[stage]), 'declare actual author identities for '+stage);
  rels.push(authorFile);
  const actualAuthors=[...authors.stages[stage]];
  if(modern){
    const inventorId=read(path.join(root,content,'mechanism-invention.json'))?.author?.id;
    insist(nonempty(inventorId),'record an actual Mechanism Inventor execution before independent staging/timing review');
    if(!actualAuthors.some(id=>id.toLowerCase()===inventorId.toLowerCase()))actualAuthors.push(inventorId);
  }
  const profilePath = '.claude/agents/'+role+'.md';
  const profile = fs.readFileSync(path.join(root,profilePath),'utf8');
  const request = {version:1, slug, stage, role, authors:actualAuthors,
    profileSha256:hash(profile), profile, sceneIds:ids,
    criteria:[...requirements[stage+'/'+role],...(modern&&stage==='staging'&&role==='metaphor-auditor'?['inventive-distinctness','working-design-choice']:[])],
    instruction:'Review current input files independently. Give one finding per scene and criterion; cite the exact source passage or authored scene/beat. Return fail with blockers for uncertainty, missing evidence or defects. Never approve your own work.',
    files:rels.map(file=>({path:file,sha256:hash(fs.readFileSync(path.join(root,file)))}))};
  return {...request, requestSha256:hash(JSON.stringify(request))};
}

export function verifyRoleResponse(request, result) {
  insist(result?.version === 1 && result.requestSha256 === request.requestSha256,
    'missing or stale role review for '+request.stage+'/'+request.role);
  insist(result.stage===request.stage && result.role===request.role, 'role review stage or role mismatch');
  insist(nonempty(result.executionId) && nonempty(result.reviewer?.id) &&
    ['model','human'].includes(result.reviewer.kind) &&
    nonempty(result.reviewer.host) && !request.authors.some(a=>a.toLowerCase()===result.reviewer.id.toLowerCase()),
    'independent reviewer identity and actual execution ID required');
  const blockerText=Array.isArray(result.blockers)&&result.blockers.length?
    ': '+JSON.stringify(result.blockers).slice(0,2000):'';
  insist(result.status === 'pass' && Array.isArray(result.blockers) && result.blockers.length===0,
    'role review blocked: '+request.role+blockerText);
  const expected = new Set(request.sceneIds.flatMap(scene=>request.criteria.map(criterion=>scene+'/'+criterion)));
  insist(Array.isArray(result.findings), 'role findings required');
  for(const finding of result.findings){
    insist(expected.delete(finding.scene+'/'+finding.criterion), 'unknown or duplicate role-review finding');
    insist(finding.verdict==='pass' && nonempty(finding.observation) && finding.observation.length>=20 &&
      nonempty(finding.evidence) && finding.evidence.length>=8,
      'concrete per-scene observation and evidence required');
  }
  insist(expected.size===0, 'incomplete per-scene role findings: '+[...expected].join(', '));
  return result;
}
const receiptPath=(root,request)=>path.join(root,'projects',request.slug,'content','reviews','role-'+request.stage+'-'+request.role+'.json');

export function verifyStageRoleReviews(root, slug, stage) {
  insist(Object.hasOwn(stageRoles,stage),'unknown required role review stage');
  const proofs=[],failures=[];
  for(const role of stageRoles[stage]){
    try{
      const request=roleRequest(root,slug,stage,role);
      const file=receiptPath(root,request);
      const bytes=fs.readFileSync(file),receiptSha256=hash(bytes);
      const response=verifyRoleResponse(request,JSON.parse(bytes));
      insist(roleRequest(root,slug,stage,role).requestSha256===request.requestSha256,'review inputs changed during stage verification');
      insist(hash(fs.readFileSync(file))===receiptSha256,'role receipt changed during stage verification');
      proofs.push({role,stage,executionId:response.executionId,reviewerId:response.reviewer.id,receiptSha256});
    }catch(error){failures.push(stage+'/'+role+': '+error.message);}
  }
  if(new Set(proofs.map(p=>p.executionId)).size!==proofs.length)failures.push('role reviews must have distinct execution IDs within '+stage);
  insist(failures.length===0,failures.join('\n'));
  return proofs;
}

// Native host bridge: the host must actually dispatch the request to a
// separate reviewer and record that execution's returned JSON, not write a pass.
export function recordRoleReview(root, slug, stage, role, result) {
  const request=roleRequest(root,slug,stage,role);
  const file=receiptPath(root,request);
  fs.rmSync(file,{force:true});
  const response=verifyRoleResponse(request,result);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const temp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(temp,JSON.stringify(response,null,2)+'\n',{flag:'wx'});
  fs.renameSync(temp,file);
  return response;
}

// An explicit host adapter performs the review. No adapter is invoked on a
// read-only status call. Adapters are trusted host integrations, not signatures
// or a substitute for actually assigning a separate reviewer.
export function runRoleReview(root, slug, stage, role, executable, args=[], timeout=120000) {
  const request=roleRequest(root,slug,stage,role);
  insist(nonempty(executable),'no independent reviewer adapter configured');
  const file=receiptPath(root,request);
  // A new execution supersedes an earlier receipt, including on failure.
  fs.rmSync(file,{force:true});
  const result=spawnSync(executable,args,{cwd:root,input:JSON.stringify(request),encoding:'utf8',
    timeout,maxBuffer:2**21,shell:false});
  insist(result.status===0 && !result.error,'independent reviewer execution failed: '+(result.error?.message??result.stderr??'non-zero exit'));
  const response=verifyRoleResponse(request,JSON.parse(result.stdout));
  insist(roleRequest(root,slug,stage,role).requestSha256===request.requestSha256,'review inputs changed during execution');
  return recordRoleReview(root,slug,stage,role,response);
}
