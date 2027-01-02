import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {mechanismInventionProblems,mechanismInventionDiversityProblems} from './lib/mechanism-invention.mjs';
import {mechanismInventorRequest,verifyMechanismInventorResponse,recordMechanismInventor,runMechanismInventor,inspectMechanismInventor,verifyMechanismInventionStage,verifyInventionCraftBindings} from './lib/mechanism-invention-role.mjs';

// Synthetic declarations for validator regressions only, NOT physical or art approvals.
const candidates=[
 {id:'weight-balance',title:'Balance with weighted control arm',principle:'Gravity moves the weighted tray and rotates the lever pointer',strategy:{driver:'gravity',transmission:'lever',control:'balance-threshold'},
  input:'A succession of known weighted pieces',process:'The loaded pan displaces the pointer lever',output:'A pointer crosses the calibrated dividing mark',
  parts:[{id:'support-base',role:'structure',mount:'ground',purpose:'Supports a rigid pivot above the floor',connection:'Fixed wide plate on the ground surface'},
    {id:'weighted-pan',role:'semantic',mount:'support-base',purpose:'Receives input pieces and moves downward',connection:'A pivot pin above the fixed foundation',meaning:'Accumulated evidence weights alter the score',claim:'C1'},
    {id:'pointer-arm',role:'semantic',mount:'weighted-pan',purpose:'Changes angle to show the measured effect',connection:'Lever rigidly connected to the weighted pan',meaning:'Crossing the threshold changes the displayed decision',claim:'C1'}],
  steps:[{id:'pan-load',part:'weighted-pan',verb:'accumulate',cause:'input',action:'The loaded pan moves toward its stop',before:'The pan sits unloaded above its stop',after:'The newly loaded pan descends under gravity',transfer:'The weight acts through the rigid lever arm'},
    {id:'mark-crossing',part:'pointer-arm',verb:'compare',cause:'pan-load',action:'The pointer arm moves across the mark',before:'The pointer stays below the dividing mark',after:'A pointer crosses the calibrated dividing mark',transfer:'The same arm carries rotation onto the pointer'}]},
 {id:'compression-spring',title:'Compression piston with a level latch',principle:'An input force compresses the spring and pushes the latch sleeve',strategy:{driver:'force',transmission:'piston',control:'spring-threshold'},
  input:'Several calibrated contributions to an applied force',process:'A spring deflects while the piston travels in its guide',output:'The latch changes position past the threshold',
  parts:[{id:'spring-base',role:'structure',mount:'ground',purpose:'Holds a straight piston guide upright',connection:'Rigid base attached to ground floor'},
    {id:'guided-piston',role:'semantic',mount:'spring-base',purpose:'Moves along the spring loading direction',connection:'Sliding cylinder inside the grounded guide',meaning:'Evidence adds force along the visible path',claim:'C1'},
    {id:'threshold-latch',role:'semantic',mount:'guided-piston',purpose:'Moves when the piston reaches the latch catch',connection:'Link from piston collar to latch tongue',meaning:'Decision changes when the threshold is reached',claim:'C1'}],
  steps:[{id:'compress',part:'guided-piston',verb:'compress',cause:'input',action:'The piston compresses its guided spring',before:'The spring is relaxed at its starting point',after:'The spring is compressed beneath the piston',transfer:'Applied force passes through the piston face'},
    {id:'latch-crossing',part:'threshold-latch',verb:'select',cause:'compress',action:'The latch tongue moves past the marker',before:'The latch rests below the threshold point',after:'The latch changes position past the threshold',transfer:'The piston collar engages a connected tongue'}]},
 {id:'volume-float',title:'Liquid displacement and calibrated float stem',principle:'Displaced volume lifts a floating stem to the threshold',strategy:{driver:'buoyancy',transmission:'float',control:'level-threshold'},
  input:'Calibrated volumes poured into the clear vessel',process:'Rising liquid lifts a restrained indicator stem',output:'A second stem reaches the calibrated threshold',
  parts:[{id:'vessel-base',role:'structure',mount:'ground',purpose:'Keeps the measuring vessel securely grounded',connection:'A rigid plate under the vessel walls'},
    {id:'guide-float',role:'semantic',mount:'vessel-base',purpose:'Travels upward when more fluid is present',connection:'A supported captive stem in the vessel guide',meaning:'Accumulated contributions increase the measured total',claim:'C1'},
    {id:'indicator-stem',role:'semantic',mount:'guide-float',purpose:'Carries the float elevation to its visible end',connection:'A rigid stem coupled to the finite float motion',meaning:'The new total reaches the decision threshold',claim:'C1'}],
  steps:[{id:'rise',part:'guide-float',verb:'measure',cause:'input',action:'The guided float rises with the added liquid',before:'The float rests at the original low level',after:'The float reaches its higher liquid level',transfer:'Buoyancy pushes the float inside the guide'},
    {id:'indicate',part:'indicator-stem',verb:'actuate',cause:'rise',action:'The attached indicator reaches the marked point',before:'The indicator end remains below its marked point',after:'A second stem reaches the calibrated threshold',transfer:'The float raises the stem through their coupling'}]},
].map(c=>({...c,verdict:'plausible',verdictReason:'The described force path can be isolated and studied before geometry',limit:'This device represents accumulated evidence and does not model actual mental anatomy',misread:'The viewer could confuse physical weight with certainty in the evidence',guard:'Show measured labels and distinguish a threshold rule from truth itself',physicalCheck:'Check support, axial clearance and every actual point of force transfer in the authored geometry',motionSource:'An explicit visible input supplies the operating force to the model',proportions:'Leave enough width for travel and ground the mechanism with a broad base',conditions:['The total uses the same fixed threshold for each input'],dimensions:{width:220,height:180,depth:100,unit:'mm'},outputWitness:c.steps.at(-1).id}));
const winner=candidates[0],option={verdict:'visible',inventionId:winner.id,action:winner.steps[0].action,result:winner.output,
 limit:winner.limit,mapping:winner.parts.filter(p=>p.role==='semantic').map(p=>({partId:p.id,image:p.id,meaning:p.meaning}))};
const question='How does accumulated weight affect the selected threshold?';
const scene={id:'one',hero:'pan-machine',action:{what:option.action},result:option.result,explanation:{domain:'abstract',question,choice:'mechanism',options:{mechanism:option}},
 invention:{version:1,applicability:'required',reason:'The abstract threshold process needs a distinct visible cause',question,candidates,selectedCandidateId:winner.id,selectionReason:'Choose the grounded weighted lever because its cause stays visible in one fixed picture'}};
const register={explanationSelection:{required:true,version:3},mechanismInvention:{required:true,version:1},scenes:{one:{mode:'mechanism',mechanism:winner.id}},
 mechanisms:{[winner.id]:{simplifies:winner.limit,misread:winner.misread,parts:winner.parts.filter(p=>p.role==='semantic').map(p=>({part:p.id,claim:p.meaning,source:p.claim}))}}};
const scriptScene={id:'one',source:['C1']};
assert.deepEqual(mechanismInventionProblems(scene,{register,scriptScene}),[]);
for(const [edit,re] of [
 [s=>delete s.invention,/record applicability/],
 [s=>s.invention={...s.invention,applicability:'not-applicable',candidates:[],selectedCandidateId:null},/must consider actual inventions/],
 [s=>s.invention.candidates.pop(),/3–5/],
 [s=>s.invention.candidates[1].strategy=s.invention.candidates[0].strategy,/cosmetic variants/],
 [s=>s.invention.candidates[1].principle=s.invention.candidates[0].principle,/duplicate principle/],
 [s=>s.invention.candidates[0].parts[1].mount='missing',/unattached part/],
 [s=>s.invention.candidates[0].parts[1].mount='pointer-arm',/circular support/],
 [s=>s.invention.candidates[0].parts[1].purpose='TODO',/purpose required/],
 [s=>s.invention.candidates[0].parts[1].claim='UNKNOWN',/source claim not cited/],
 [s=>s.invention.candidates[0].parts[2].meaning=s.invention.candidates[0].parts[1].meaning,/repeated semantic meaning/],
 [s=>s.invention.candidates[0].steps[0].action='Camera zooms on the tray',/actual movement/],
 [s=>s.invention.candidates[0].steps[0].after=s.invention.candidates[0].steps[0].before,/distinct before\/after/],
 [s=>s.invention.candidates[0].steps[1].cause='input',/causal step/],
 [s=>s.invention.candidates[0].steps[1].transfer=s.invention.candidates[0].steps[0].transfer,/repeated transmission/],
 [s=>s.invention.candidates[0].guard=s.invention.candidates[0].physicalCheck,/repeated placeholder/],
 [s=>s.invention.candidates[0].output='A different claimed result appears',/actual output/],
 [s=>s.invention.candidates[0].verdict='rejected',/best plausible candidate/],
 [s=>s.explanation.options.mechanism.inventionId='other',/reference the selected candidate/],
 [s=>s.explanation.options.mechanism.mapping.pop(),/omits or changes/],
 [s=>s.explanation.options.mechanism.result='Another invented outcome appears',/match the selected causal sequence/],
]){const changed=structuredClone(scene);edit(changed);assert.match(mechanismInventionProblems(changed,{register,scriptScene}).join('; '),re);}
assert.match(mechanismInventionProblems(scene,{register:{...register,scenes:{one:{mode:'schematic',mechanism:winner.id}}},scriptScene}).join('; '),/exact selected invention ID/);
assert.match(mechanismInventionDiversityProblems([scene,{...scene,id:'two',hero:'unrelated-machine'}]).join('; '),/repeated selected physical construction/);
assert.deepEqual(mechanismInventionDiversityProblems([scene,{...scene,id:'two',reuse:{from:'one',shows:'New stage of the same physical operation'},action:{what:'The same lever raises a different mechanical indicator'},result:'The second scale exposes the next consequence'}]),[]);
// Rejected option still requires inventions for abstract concepts, but literal is permitted.
const literal=structuredClone(scene);literal.explanation.choice='literal';literal.explanation.options.mechanism.verdict='not-applicable';
assert.deepEqual(mechanismInventionProblems(literal,{scriptScene}),[]);

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-inventor-test-')),slug='invention-probe',content='projects/'+slug+'/content/';
const put=(rel,value)=>{const file=path.join(temp,rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,typeof value==='string'?value:JSON.stringify(value));return file;};
try{
 put('.claude/agents/mechanism-inventor.md',fs.readFileSync(new URL('../.claude/agents/mechanism-inventor.md',import.meta.url),'utf8'));
 put(content+'scope-approval.json',{fixture:true});put(content+'script.json',{scenes:[scriptScene]});put(content+'dossier.json',{verification:[{id:'C1'}]});
 put(content+'review-authors.json',{version:1,stages:{staging:['Actual fixture author']}});
 const request=mechanismInventorRequest(temp,slug);
 assert.throws(()=>inspectMechanismInventor(temp,slug),/mechanism-invention.json/);
 const response={version:1,role:'mechanism-inventor',requestSha256:request.requestSha256,executionId:'fixture-inventor-execution',author:{id:'Actual fixture author',kind:'model',host:'test fixture adapter; not production'},status:'completed',blockers:[],scenes:[{id:scene.id,domain:scene.explanation.domain,invention:scene.invention}]};
 assert.throws(()=>verifyMechanismInventorResponse(request,{...response,scenes:[]}),/every authored scene/);
 assert.throws(()=>verifyMechanismInventorResponse(request,{...response,executionId:''}),/actual author identity/);
 assert.throws(()=>verifyMechanismInventorResponse(request,{...response,status:'blocked'}),/did not complete/);
 const adapter=put('adapter.mjs',`import fs from 'node:fs';const r=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify({...${JSON.stringify(response)},requestSha256:r.requestSha256}));`);
 runMechanismInventor(temp,slug,process.execPath,[adapter]);
 const manifest={version:3,scenes:[scene]};
 assert.equal(verifyMechanismInventionStage(temp,slug,register,manifest).executionId,response.executionId);
 const changed=structuredClone(manifest);changed.scenes[0].invention.selectionReason+=' after a new review';
 assert.throws(()=>verifyMechanismInventionStage(temp,slug,register,changed),/differ from the actual author/);
 assert.throws(()=>verifyMechanismInventionStage(temp,slug,{...register,mechanismInvention:{required:false,version:1}},manifest),/mandatory/);
 put(content+'review-authors.json',{version:1,stages:{staging:['Not the inventor']}});
 assert.throws(()=>verifyMechanismInventionStage(temp,slug,register,manifest),/declare the actual inventor/);
 put(content+'review-authors.json',{version:1,stages:{staging:['Actual fixture author']}});
 const craftPath=content+'mechanisms/'+winner.id+'.craft.json',craft={limit:winner.limit,parts:[{ids:['support-base'],mount:'ground'},{ids:['tray-solid'],claim:'weighted-pan',mount:'support-base'},{ids:['pointer-solid'],claim:'pointer-arm',mount:'tray-solid'}],motion:[{members:['tray-solid']},{members:['pointer-solid']}]};
 put(craftPath,craft);assert.doesNotThrow(()=>verifyInventionCraftBindings(temp,slug,register,manifest));
 put(craftPath,{...craft,motion:[{members:['tray-solid']}]});assert.throws(()=>verifyInventionCraftBindings(temp,slug,register,manifest),/no actual moving craft member/);
 put(craftPath,{...craft,parts:craft.parts.map((p,i)=>i===2?{...p,mount:'support-base'}:p)});assert.throws(()=>verifyInventionCraftBindings(temp,slug,register,manifest),/actual support chain disagrees/);
 put(craftPath,{...craft,parts:craft.parts.slice(0,2)});assert.throws(()=>verifyInventionCraftBindings(temp,slug,register,manifest),/missing from the actual craft/);
 put(content+'script.json',{scenes:[{...scriptScene,unit:'changed scene'}]});
 assert.throws(()=>inspectMechanismInventor(temp,slug),/stale/);
 put(content+'script.json',{scenes:[scriptScene]});
 assert.throws(()=>runMechanismInventor(temp,slug,process.execPath,['-e','process.exit(1)']),/execution failed/);
 assert.throws(()=>inspectMechanismInventor(temp,slug),/mechanism-invention.json/);
 recordMechanismInventor(temp,slug,response);
 assert.throws(()=>recordMechanismInventor(temp,slug,{...response,requestSha256:'stale'}),/stale/);
 assert.throws(()=>inspectMechanismInventor(temp,slug),/mechanism-invention.json/);
}finally{fs.rmSync(temp,{recursive:true,force:true});}
console.log('Mechanism Inventor: candidate alternatives, semantic hierarchy, causal motion, selected mapping, actual author subprocess, stale/failed receipt, and craft identity regressions passed. Test data is not artistic acceptance.');
