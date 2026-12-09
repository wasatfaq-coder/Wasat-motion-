import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {acceptHostMotionNotes,runMotionAutoReview,validateMotionNotes} from './lib/anatomy-motion-auto-review.mjs';
import {stagingFileSha} from './lib/anatomy-staging-plan.mjs';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-motion-expert-'));
try{
 const video=path.join(dir,'motion.mp4');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=360x640:rate=60:duration=2.5','-c:v','libx264','-threads','1',video]);
 const videoSha256=stagingFileSha(video),duration=2.5;
 const good={videoSha256,evidence:'frame-sheets',summary:'Результат заметен, но локальная причина мала',strengths:['Движущаяся деталь заметна'],
  findings:[{area:'focus',at:.8,priority:'major',problem:'Стык почти теряется возле границы кадра',change:'Увеличить именно зону контакта двух деталей',verify:'Проверить после сжатия шириной 360 пикселей'}]};
 assert.equal(validateMotionNotes(good,{videoSha256,duration}),true);
 assert.equal(validateMotionNotes({...good,videoSha256:'wrong'},{videoSha256,duration}),false);
 let launches=0;
 const auto=runMotionAutoReview(video,{provider:'auto',runner(cmd,argv){
  launches++;
  assert.equal(cmd,'claude');
  assert.ok(argv.includes('anatomy-motion-systems-expert')&&argv.includes('Read,Glob,Grep'));
  assert.match(argv.at(-1),/Референс НЕ требуется/);
  return {status:0,stdout:JSON.stringify({result:JSON.stringify(good)})};
 }});
 assert.equal(launches,1);
 assert.equal(auto.status,'recommendations');
 assert.equal(auto.releaseApproval,false);
 const packet=JSON.parse(fs.readFileSync(auto.request,'utf8'));
 assert.equal(packet.referenceRequired,false);
 assert.ok(packet.sheets.length&&fs.existsSync(packet.sheets[0].file));
 const event={hook_event_name:'PostToolUse',tool_name:'Bash',cwd:dir,tool_input:{command:'npm run export:preview -- --candidate'},
  tool_response:{stderr:'WASAT_MOTION_EXPERT_REQUEST '+JSON.stringify({request:auto.request})}};
 const hook=(e)=>spawnSync(process.execPath,['.claude/hooks/route-motion-expert.mjs'],
  {env:{...process.env,CLAUDE_PROJECT_DIR:dir},input:JSON.stringify(e),encoding:'utf8'}).stdout;
 assert.match(JSON.parse(hook(event)).hookSpecificOutput.additionalContext,/anatomy-motion-systems-expert.*Референс не нужен/);
 assert.equal(hook({...event,tool_input:{command:'cat unrelated.log'}}),'');

 assert.equal(runMotionAutoReview(video,{provider:'auto',runner:()=>({status:null,error:{code:'ENOENT'}})}).status,'agent-not-available');
 assert.equal(runMotionAutoReview(video,{provider:'auto',runner:()=>({status:0,stdout:JSON.stringify({...good,videoSha256:'stale'})})}).status,'agent-pending');
 const out=path.join(dir,'host');
 const host=runMotionAutoReview(video,{out,provider:'host',runner(){throw Error('host must not invoke a CLI');}});
 assert.equal(host.status,'use-in-session-agent');
 assert.equal(host.videoSha256,videoSha256);
 assert.equal(host.releaseApproval,false);
 assert.throws(()=>acceptHostMotionNotes(video,{...good,videoSha256:'old'},{out}),/exact MP4/);
 assert.throws(()=>acceptHostMotionNotes(video,{...good,findings:[{...good.findings[0],at:3}]},{out}),/exact MP4/);
 const notesFile=path.join(dir,'host-notes.json');
 fs.writeFileSync(notesFile,JSON.stringify(good));
 const accepted=spawnSync(process.execPath,['scripts/review-motion-auto.mjs',video,'--out',out,'--accept',notesFile],{encoding:'utf8'});
 assert.equal(accepted.status,0,accepted.stderr);
 const advisory=JSON.parse(accepted.stdout);
 assert.equal(advisory.status,'recommendations');
 assert.equal(advisory.releaseApproval,false);
 assert.equal(advisory.report,path.join(out,'motion-expert.json'));
}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('Motion expert: launches without a reference, obtains timestamped evidence, checks hash, and leaves absent/unavailable reviews pending.');
