#!/usr/bin/env node
// Independent blind review of live spatial A/B evidence. No release approval.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomInt} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readPng} from './lib/png.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const fileHash=file=>hash(fs.readFileSync(file));
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
const shaOk=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const validSource=s=>typeof s==='string'&&/^[a-f0-9]{40,64}$/.test(s);
const nonempty=s=>typeof s==='string'&&s.trim()===s&&s.length>0;
const observation=s=>nonempty(s)&&s.length>=20;
const known={'svg':'SpatialRevealSvgMute.mp4','three':'SpatialRevealMute.mp4'};
const frameLimit=839;
const aliases=['A','B'];
export const criteria=Object.freeze({
  'spatial-comprehension':'Without captions or narration: explain what opens, what moves, what moves next, and why.',
  'camera-causality':'Follow the same mechanism before, during and after camera change; view change reveals a reason rather than decoration.',
  'continuity-geometry':'Track real seats/axes, parts and contact, identify discontinuity, collision or drifting proportions.',
  'anatomy-style':'Compare muted palette, crisp consistent contours, constructed shapes, restrained lighting and contact shadows against supplied Anatomy references.',
  'phone-clarity':'At 360×640 find the leading part, see hidden-to-visible details, read silhouettes without magnification, no distracting motion.'
});
const phases=[
  {id:'whole',from:0,to:131},
  {id:'opening',from:132,to:287},
  {id:'operation',from:288,to:443},
  {id:'new-view',from:444,to:647},
  {id:'reassembly',from:648,to:839}
];
const refNames=['AnatomyUniversal-2.png','AnatomyUniversal-14.png','AnatomyUniversal-17.png'];
const referencePrinciples=[
  'Explainer Video: show a clear reason for spatial cutaway, focus on the working part, expose detail, keep linked motion mathematically coherent, reassemble.',
  'Anatomy: respect the project references in this bundle, not another project\'s visual style; avoid confusing beauty with explanation.'
];
function clipProof(artifact,source,{probe=false}={}){
  assert.ok(validSource(source),'explicit audited CI source SHA required');
  const proofFile=path.join(artifact,'proof.json');
  const p=read(proofFile);
  assert.equal(p.source,source,'proof source does not match expected CI head');
  assert.equal(p.artisticApproval,false,'technical proof must not grant artistic approval');
  assert.ok(Array.isArray(p.spatialReports)&&p.spatialReports.length===2,'both spatial reports required');
  const reports={};
  for(const [engine,name] of Object.entries(known)){
    const row=p.spatialReports.filter(r=>r.file===name);
    assert.equal(row.length,1,'missing or duplicate proof for '+engine);
    assert.ok(shaOk(row[0].sha256)&&row[0].frame===840&&Number.isInteger(row[0].beats)&&row[0].beats>=8,'incomplete spatial proof: '+engine);
    const file=path.join(artifact,name);
    assert.equal(fileHash(file),row[0].sha256,'clip hash mismatch: '+engine);
    if(probe){
      const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_type,width,height,avg_frame_rate,nb_read_frames','-of','json',file],{encoding:'utf8'})).streams;
      assert.equal(streams.length,1,'comparison must contain video only');
      const v=streams[0];
      assert.deepEqual([v.codec_type,v.width,v.height,v.avg_frame_rate,Number(v.nb_read_frames)],['video',360,640,'60/1',840]);
    }
    reports[engine]={name,sha256:row[0].sha256};
  }
  assert.notEqual(reports.svg.sha256,reports.three.sha256,'identical clip supplied for both renderers');
  return {proofSha256:fileHash(proofFile),reports};
}
const requestHash=req=>hash(JSON.stringify(req));
export function makeRequest({source,authors,clipRows,references}){
  assert.ok(validSource(source),'invalid source');
  assert.ok(Array.isArray(authors)&&authors.length&&authors.every(nonempty)&&new Set(authors.map(a=>a.toLowerCase())).size===authors.length,'declare actual author IDs');
  assert.ok(Array.isArray(clipRows)&&clipRows.length===2&&clipRows.every((r,i)=>r.alias===aliases[i]&&r.file===aliases[i]+'.mp4'&&shaOk(r.sha256)),'two canonical blind clip rows required');
  assert.notEqual(clipRows[0].sha256,clipRows[1].sha256,'duplicate clip');
  assert.ok(Array.isArray(references)&&references.length===refNames.length&&references.every((r,i)=>r.file===refNames[i]&&shaOk(r.sha256)),'exact project references required');
  return {version:1,source,authors,clips:clipRows,references,criteria,phases,referencePrinciples,
    instructions:'Independent reviewer: do not ask for renderer mapping or prior answers. Watch both complete muted videos at phone size before reading criteria. For each clip first provide own explanation of the causal process; then inspect each phase and criterion. Give concrete frame ranges and observations, including failures and uncertainty. Compare to supplied Anatomy images and Explainer Video staging principles above (not a fresh review of its entire repository). Choose A, B or tie; prefer a candidate only if its spatial explanation is materially clearer, not merely smoother or newer. Do not approve a release.'};
}
export function verifyReview(req,res,mapping){
  assert.ok(res?.version===1&&res.requestSha256===requestHash(req),'missing/stale review request hash');
  assert.ok(res.watchedFullMuteClips===true&&res.blindOrder===true,'actual full muted blind review is required');
  assert.ok(nonempty(res.executionId)&&nonempty(res.reviewer?.id)&&nonempty(res.reviewer.host)&&['human','model'].includes(res.reviewer.kind),'actual independent reviewer and execution identity required');
  assert.ok(!req.authors.some(a=>a.toLowerCase()===res.reviewer.id.toLowerCase()),'author cannot review own work');
  assert.ok(Array.isArray(res.clips)&&res.clips.length===2,'review both clips');
  const seen=new Set(),byAlias={};
  const ranges=(r,from=0,to=frameLimit)=>Number.isInteger(r?.startFrame)&&Number.isInteger(r.endFrame)&&r.startFrame>=from&&r.endFrame<=to&&r.startFrame<=r.endFrame;
  const verdict=r=>['pass','fail','uncertain'].includes(r.verdict);
  for(const r of res.clips){
    const c=req.clips.find(c=>c.alias===r.alias);
    assert.ok(c&&!seen.has(r.alias)&&r.sha256===c.sha256,'unknown, duplicate or wrong clip hash');
    seen.add(r.alias);
    assert.ok(observation(r.coldExplanation),'cold explanation must describe the observed mechanism');
    for(const [name,ids,rows] of [['criteria',Object.keys(criteria),r.criteria],['phases',phases.map(p=>p.id),r.phases]]){
      const pending=new Set(ids);
      assert.ok(Array.isArray(rows),'missing '+name);
      for(const row of rows){
        assert.ok(pending.delete(row.id),'unknown/duplicate '+name+' '+row.id);
        const phase=name==='phases'?phases.find(p=>p.id===row.id):null;
        assert.ok(ranges(row,phase?.from,phase?.to)&&verdict(row)&&observation(row.observation),'missing concrete frame-based findings: '+row.id);
      }
      assert.equal(pending.size,0,'incomplete '+name);
    }
    byAlias[r.alias]=r;
  }
  assert.ok(['A','B','tie','inconclusive'].includes(res.preference),'invalid preference');
  assert.ok(observation(res.comparison),'concrete comparative observation required');
  if(['A','B'].includes(res.preference)){
    assert.ok(['spatial-comprehension','camera-causality'].includes(res.benefitCriterion),'preference needs a specific causal/spatial improvement');
    assert.ok(res.comparativeEvidence&&aliases.every(a=>ranges(res.comparativeEvidence[a])),'compare the frame ranges of both candidates');
  }
  assert.deepEqual(Object.keys(mapping).sort(),aliases);
  assert.deepEqual(Object.values(mapping).sort(),['svg','three']);
  const allPass=a=>[...byAlias[a].criteria,...byAlias[a].phases].every(v=>v.verdict==='pass');
  const svg=aliases.find(a=>mapping[a]==='svg'),three=aliases.find(a=>mapping[a]==='three');
  const disposition=res.preference===three&&allPass(three)?'three-candidate-for-separate-artistic-admission':
    res.preference!=='inconclusive'&&allPass(svg)?'retain-svg':'inconclusive-no-admission';
  return {version:1,source:req.source,requestSha256:requestHash(req),responseSha256:hash(JSON.stringify(res)),
    executionId:res.executionId,reviewer:res.reviewer,unblindedPreference:mapping[res.preference]??res.preference,disposition,
    clipSha256:Object.fromEntries(req.clips.map(c=>[mapping[c.alias],c.sha256])),
    artisticApproval:false,releaseApproval:false,
    limitations:'The host must attest independent execution and actual viewing; JSON validation cannot prove perception or authorship. Separate artistic admission and all production gates remain mandatory.'};
}
export function prepare({artifact,out,source,authors,repoRoot=root}){
  const checked=clipProof(artifact,source,{probe:true});
  assert.ok(!fs.existsSync(out),'new output directory required');
  const order=randomInt(2)?['svg','three']:['three','svg'];
  const mapping=Object.fromEntries(aliases.map((a,i)=>[a,order[i]]));
  const clipRows=aliases.map(a=>({alias:a,file:a+'.mp4',sha256:checked.reports[mapping[a]].sha256}));
  const references=refNames.map(name=>({file:name,sha256:fileHash(path.join(repoRoot,'styles','anatomy','refs',name))}));
  const req=makeRequest({source,authors,clipRows,references});
  fs.mkdirSync(out,{recursive:false});
  try{
    const blind=path.join(out,'reviewer-bundle');fs.mkdirSync(blind);
    for(const a of aliases)fs.copyFileSync(path.join(artifact,known[mapping[a]]),path.join(blind,a+'.mp4'),fs.constants.COPYFILE_EXCL);
    for(const name of refNames){
      const file=path.join(repoRoot,'styles','anatomy','refs',name);
      readPng(file);
      fs.copyFileSync(file,path.join(blind,name),fs.constants.COPYFILE_EXCL);
    }
    for(const row of [...clipRows,...references])assert.equal(fileHash(path.join(blind,row.file)),row.sha256,'media changed while creating review packet: '+row.file);
    assert.equal(fileHash(path.join(artifact,'proof.json')),checked.proofSha256,'proof changed while creating review packet');
    write(path.join(blind,'request.json'),req);
    write(path.join(out,'operator-only.json'),{source,mapping,proofSha256:checked.proofSha256,requestSha256:requestHash(req)});
    return requestHash(req);
  }catch(error){fs.rmSync(out,{recursive:true,force:true});throw error;}
}
export function verify({artifact,packet,response,repoRoot=root,source}){
  const op=read(path.join(packet,'operator-only.json')),req=read(path.join(packet,'reviewer-bundle','request.json'));
  assert.equal(op.source,source);assert.equal(req.source,source);
  const proof=clipProof(artifact,source);
  assert.equal(op.proofSha256,proof.proofSha256,'technical proof changed');
  assert.deepEqual(Object.keys(op.mapping).sort(),aliases);
  assert.deepEqual(Object.values(op.mapping).sort(),['svg','three']);
  const clipRows=aliases.map(a=>({alias:a,file:a+'.mp4',sha256:proof.reports[op.mapping[a]].sha256}));
  const references=refNames.map(name=>({file:name,sha256:fileHash(path.join(repoRoot,'styles','anatomy','refs',name))}));
  const expected=makeRequest({source,authors:req.authors,clipRows,references});
  assert.deepEqual(req,expected,'review request differs from canonical exact evidence');
  assert.equal(op.requestSha256,requestHash(req),'request changed');
  for(const row of [...clipRows,...references])assert.equal(fileHash(path.join(packet,'reviewer-bundle',row.file)),row.sha256,'review media changed: '+row.file);
  return verifyReview(req,read(response),op.mapping);
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
  try{
    const [command,...args]=process.argv.slice(2),opts={};
    for(let i=0;i<args.length;i++){
      const arg=args[i],key={'--artifact':'artifact','--out':'out','--source':'source','--author':'author','--packet':'packet','--response':'response'}[arg];
      assert.ok(key&&args[i+1]&&!args[i+1].startsWith('--'),'invalid argument: '+arg);
      const value=args[++i];
      if(key==='author'){(opts.authors??=[]).push(value);continue;}
      assert.ok(opts[key]===undefined,'duplicate '+arg);opts[key]=value;
    }
    assert.ok(opts.artifact&&opts.source,'--artifact and --source (CI SHA) required');
    if(command==='prepare'){
      assert.ok(opts.out&&opts.authors?.length&&!opts.packet&&!opts.response,'prepare --out NEW-directory --author ID [--author ID]');
      console.log(JSON.stringify({requestSha256:prepare(opts),status:'awaiting-independent-review'}));
    }else if(command==='verify'){
      assert.ok(opts.packet&&opts.response&&opts.out&&!opts.authors,'verify --packet directory --response JSON --out NEW-assessment.json');
      const assessment=verify(opts);write(opts.out,assessment);console.log(JSON.stringify(assessment,null,2));
    }else throw new Error('use prepare or verify');
  }catch(error){console.error(error.message);process.exitCode=1;}
}
