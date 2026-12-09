#!/usr/bin/env node
import {realpathSync,readFileSync} from 'node:fs';
import {basename,isAbsolute,relative,resolve,sep} from 'node:path';

const within=(root,f)=>{
 const rel=relative(root,realpathSync(f));
 return rel!==''&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);
};
try{
 let input='';
 for await(const chunk of process.stdin)input+=chunk;
 const e=JSON.parse(input);
 if(e.hook_event_name!=='PostToolUse'||e.tool_name!=='Bash'||!/author:anatomy|export:preview|review:motion|scripts\/(?:master|author-anatomy-draft|export-anatomy-short)\.mjs/.test(e.tool_input?.command??''))process.exit(0);
 const result=e.tool_response??{};
 const output=typeof result==='string'?result:[result.stdout,result.stderr,result.output].filter(x=>typeof x==='string').join('\n');
 const line=output.split('\n').reverse().find(s=>s.startsWith('WASAT_MOTION_EXPERT_REQUEST '));
 if(!line)process.exit(0);
 const {request}=JSON.parse(line.slice('WASAT_MOTION_EXPERT_REQUEST '.length));
 const root=realpathSync(process.env.CLAUDE_PROJECT_DIR??e.cwd??process.cwd());
 if(typeof request!=='string'||basename(request)!=='motion-expert-request.json'||!within(root,resolve(root,request)))process.exit(0);
 const info=JSON.parse(readFileSync(request,'utf8'));
 if(info.version!==1||typeof info.video!=='string'||!within(root,info.video)||!/^[a-f0-9]{64}$/.test(info.videoSha256)||
    info.referenceRequired!==false||!Array.isArray(info.sheets)||!info.sheets.length||info.sheets.some(s=>typeof s.file!=='string'||!within(root,s.file)))process.exit(0);
 console.log(JSON.stringify({hookSpecificOutput:{hookEventName:'PostToolUse',
  additionalContext:'Wasat: новый рендер автоматически поставлен на моушн-разбор. До ответа об экспорте вызови отдельного агента anatomy-motion-systems-expert на файле '+JSON.stringify(request)+
   '. Референс не нужен. Дай агенту MP4 и листы с таймкодами. Попроси рекомендации и ограничения просмотра; если агент недоступен, сообщи ожидание. Не называй это финальным допуском.'}}));
}catch{}
