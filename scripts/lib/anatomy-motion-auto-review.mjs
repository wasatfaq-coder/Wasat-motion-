import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {stagingFileSha} from './anatomy-staging-plan.mjs';

const labels=['focus','causality','motion','framing','detail','pacing','captions'];
const suff=(v,n)=>typeof v==='string'&&v.trim().length>=n;
const format=(v,limit)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=limit;

/** Advisory, distinct from independent release approval. Does not require a reference link. */
export function validateMotionNotes(notes,{videoSha256,duration}){
 if(!notes||notes.videoSha256!==videoSha256||!['frame-sheets','full-playback'].includes(notes.evidence)||
   !Array.isArray(notes.strengths)||!notes.strengths.length||notes.strengths.some(s=>!suff(s,8))||
   !Array.isArray(notes.findings)||notes.findings.length>18||!suff(notes.summary,12))return false;
 if(!notes.findings.length&&!suff(notes.noFindingsReason,14))return false;
 return notes.findings.every(f=>labels.includes(f?.area)&&format(f.at,duration)&&
   ['blocker','major','polish'].includes(f.priority)&&suff(f.problem,12)&&suff(f.change,14)&&suff(f.verify,12));
}

const claude=(cmd,argv,options)=>spawnSync(cmd,argv,options);
const write=(file,v)=>fs.writeFileSync(file,JSON.stringify(v,null,2)+'\n');
const evidenceDir=(video,sha,out)=>path.resolve(out??path.join(path.dirname(video),'motion-expert',sha.slice(0,16)));
const durationOf=(video)=>{
 const p=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','json',video],{encoding:'utf8'}));
 const duration=+p.format?.duration;
 if(!Number.isFinite(duration)||duration<=0||duration>600)throw Error('missing or unsupported clip duration');
 return duration;
};
const evidencePrompt=(packet)=>{
 const schema={videoSha256:packet.videoSha256,evidence:'frame-sheets',summary:'что получилось и чего пока не доказано',
   strengths:['назови конкретное сильное место'], findings:[{area:'focus',at:2.1,priority:'major',
    problem:'что в кадре мешает понимать',change:'конкретная правка рисунка или анимации',verify:'как проверить правку в следующем рендере'}],
   noFindingsReason:'только если реальных замечаний нет'};
 return [
  'Дай самостоятельный разбор моушн-графики Wasat на русском. Референс НЕ требуется, не ищи и не сравнивай. Не меняй файлы.',
  'Открой указанные контактные листы. У каждого листа перечислены секунды от первого до последнего кадра, слева направо.',
  'Проверь фокус, видимую причину и результат, постановку, масштаб, рисунок, ритм, поведение частей, читаемость. Укажи рабочую правку и её перепроверку. Не оценивай движение с уверенностью по редким стоп-кадрам.',
  'Доступные свидетельства: последовательности кадров. Не утверждай, что просмотрел непрерывный MP4, если его реально не проигрывал.',
  'Верни ОДИН JSON без Markdown по образцу. area = focus|causality|motion|framing|detail|pacing|captions.',
  JSON.stringify(schema),
  JSON.stringify({video:packet.video,videoSha256:packet.videoSha256,duration:packet.duration,sheets:packet.sheets}),
 ].join('\n');
};
const decodeExpert=stdout=>{
 const envelope=JSON.parse(stdout);
 if(envelope.is_error===true)return null;
 const result=envelope.structured_output??envelope.result??envelope;
 if(typeof result!=='string')return result;
 return JSON.parse(result.replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,''));
};

/** Queues every supported export, prepares phone evidence, and starts a separate read-only
 * motion specialist when Claude Code is available. A missing agent never fabricates a recommendation. */
export function runMotionAutoReview(video,{out,runner=claude,provider=process.env.WASAT_AGENT_PROVIDER??'auto'}={}){
 if(!['auto','host','claude'].includes(provider))throw Error('motion expert provider must be auto, host or claude');
 const absolute=path.resolve(video),videoSha256=stagingFileSha(absolute);
 const dir=evidenceDir(absolute,videoSha256,out);
 fs.mkdirSync(dir,{recursive:true});
 const output=path.join(dir,'motion-expert.json'),request=path.join(dir,'motion-expert-request.json');
 let duration;
 const packet={version:1,video:absolute,videoSha256,duration:0,sheets:[],referenceRequired:false};
 const done=(status,extra={})=>{
  const report={version:1,status,videoSha256,duration,report:output,request,releaseApproval:false,...extra};
  write(output,report);
  if(status==='use-in-session-agent')console.error('WASAT_MOTION_EXPERT_REQUEST '+JSON.stringify({request}));
  return report;
 };
 try{
  duration=durationOf(absolute);
  Object.assign(packet,{duration});
  const stride=Math.max(.6,duration/30);
  const count=Math.max(1,Math.floor((duration-.001)/stride)+1);
  const perPage=6;
  const reader=[];
  // Read-only agent receives only rendered image strips with timecodes.
  // Use a single seek per page, sampling six frames inside it.
  for(let i=0;i<count;i+=perPage){
   const begin=i*stride,page=Math.min(perPage,count-i);
   const file=path.join(dir,'phone-'+Math.floor(i/perPage+1)+'.jpg');
   execFileSync('ffmpeg',['-v','error','-nostdin','-y','-filter_threads','1','-ss',String(begin),'-i',absolute,
    '-vf',`fps=${1/stride},scale=240:426:force_original_aspect_ratio=decrease:flags=lanczos,pad=240:426:(ow-iw)/2:(oh-ih)/2,tile=3x2:nb_frames=${page}:padding=4:margin=4:color=white`,
    '-frames:v','1','-q:v','3',file],{maxBuffer:1<<20});
   if(!fs.existsSync(file))continue;
   reader.push({file,seconds:Array.from({length:page},(_,j)=>+(begin+j*stride).toFixed(2)),timecodeApproximate:true});
  }
  packet.sheets=reader;
  write(request,packet);
  if(!reader.length)return done('evidence-pending',{reason:'no readable film frames'});
  if(provider==='host')return done('use-in-session-agent',{reason:'give the exact MP4 and the request to a separate reviewer in the current host; no Claude CLI is run'});
  if(runner===claude&&process.env.CLAUDECODE==='1')return done('use-in-session-agent',{reason:'dispatch the named expert through the current Claude Code session'});
  const result=runner('claude',['-p','--agent','anatomy-motion-systems-expert','--output-format','json',
    '--tools','Read,Glob,Grep','--allowedTools','Read,Glob,Grep','--add-dir',dir,'--max-turns','10',evidencePrompt(packet)],
    {encoding:'utf8',timeout:120000,maxBuffer:1<<21});
  if(result.error?.code==='ENOENT')return done('agent-not-available',{reason:'Claude Code executable is not installed; local evidence is ready'});
  if(result.error||result.status!==0)return done('agent-pending',{reason:result.error?.message??'the expert session did not complete'});
  const notes=decodeExpert(result.stdout);
  if(!validateMotionNotes(notes,packet)||notes.evidence!=='frame-sheets')
    return done('agent-pending',{reason:'expert notes must bind the exact file and describe actual available evidence'});
  return done('recommendations',{notes});
 }catch(error){
  if(!fs.existsSync(request))write(request,packet);
  return done('agent-pending',{reason:error.message});
 }
}

/** Accept advisory notes returned by a separate host reviewer, never release approval. */
export function acceptHostMotionNotes(video,notes,{out}={}){
 const absolute=path.resolve(video),videoSha256=stagingFileSha(absolute),duration=durationOf(absolute);
 const dir=evidenceDir(absolute,videoSha256,out);
 const request=path.join(dir,'motion-expert-request.json'),report=path.join(dir,'motion-expert.json');
 const packet=JSON.parse(fs.readFileSync(request,'utf8'));
 if(packet.version!==1||packet.video!==absolute||packet.videoSha256!==videoSha256||packet.referenceRequired!==false||
    !Array.isArray(packet.sheets)||!packet.sheets.length||!validateMotionNotes(notes,{videoSha256,duration}))
  throw Error('host review needs the matching evidence packet and valid notes for the exact MP4');
 const result={version:1,status:'recommendations',videoSha256,duration,report,request,releaseApproval:false,notes};
 write(report,result);
 return result;
}
