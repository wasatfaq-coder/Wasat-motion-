#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {targetChoices,startTopicIntake,proposeTopicScope,approveTopicScope,makeScopeReceipt,approvedEpisodes} from './lib/topic-intake.mjs';

const formats = new Set(['how','why','history','numbers','faith']);
const sensitivities = new Set(['none','religion','politics','health']);
const read = file=>JSON.parse(fs.readFileSync(file,'utf8'));
const usage = 'Usage: topic-intake.mjs start --topic TITLE [--target ID] | plan --topic TITLE --target ID --analysis FILE [--max-seconds N] [--out FILE] | approve --proposal FILE --option ID --fingerprint HASH --approved-by OWNER --out FILE | prepare --decision FILE --slug ID --episode N --format how|why|history|numbers|faith [--sensitive ID]';
const commands={
  start:{allowed:['topic','target'],required:['topic']},
  plan:{allowed:['topic','target','analysis','max-seconds','out'],required:['topic','target','analysis']},
  approve:{allowed:['proposal','option','fingerprint','approved-by','out'],required:['proposal','option','fingerprint','approved-by','out']},
  prepare:{allowed:['decision','slug','episode','format','sensitive'],required:['decision','slug','episode','format']},
};
const [cmd,...args]=process.argv.slice(2);
if (!Object.hasOwn(commands,cmd) || args.length%2) throw new Error(usage);
const options={};
for(let i=0;i<args.length;i+=2){
  const k=args[i].slice(2),v=args[i+1];
  if (!args[i].startsWith('--')||!commands[cmd].allowed.includes(k)||Object.hasOwn(options,k)||!v||v.startsWith('--'))
    throw new Error('unknown, repeated or missing option: '+args[i]+'\n'+usage);
  options[k]=v;
}
if(commands[cmd].required.some(k=>!Object.hasOwn(options,k))) throw new Error(usage);
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
let result;
if(cmd==='start') result=startTopicIntake(options.topic,options.target);
if(cmd==='plan'){
  result=proposeTopicScope({topic:options.topic,target:options.target,analysis:read(options.analysis),
    maxSeconds:options['max-seconds']==null?undefined:Number(options['max-seconds'])});
  if(options.out)write(options.out,result);
}
if(cmd==='approve'){
  result=approveTopicScope(read(options.proposal),{option:options.option,witness:options.fingerprint,approvedBy:options['approved-by']});
  write(options.out,result);
}
if(cmd==='prepare'){
  if(!formats.has(options.format)||options.sensitive&&!sensitivities.has(options.sensitive)) throw new Error('choose the format and sensitivity supported by the toolkit');
  const decision=read(options.decision);
  const {selected}=approvedEpisodes(decision);
  const index=Number(options.episode);
  const receipt=makeScopeReceipt(decision,{slug:options.slug,index});
  const e=selected.episodes[index-1],parts=selected.episodes.length;
  const title=parts===1?decision.proposal.topic:`${decision.proposal.topic}, часть ${index}: ${e.question}`;
  if(title.includes('\n'))throw new Error('use a one-line topic title');
  const launch=['scripts/new-topic.mjs',receipt.slug,title,'--format',options.format];
  if(options.sensitive)launch.push('--sensitive',options.sensitive);
  execFileSync(process.execPath,launch,{encoding:'utf8'});
  const dir=path.join('projects',receipt.slug,'content');
  const register=path.join(dir,'visual-register.json'), brief=path.join(dir,'brief.yaml');
  const reg=read(register);
  if(parts>1)reg.series=receipt.baseSlug;
  fs.writeFileSync(register,JSON.stringify(reg,null,2)+'\n');
  fs.writeFileSync(brief,fs.readFileSync(brief,'utf8').replace(/^duration_sec: .*$/m,`duration_sec: ${Math.ceil(e.seconds)} # approved estimate, not a rigid filler target`)
    .replace(/^series: .*$/m,`series: ${parts===1?'null':JSON.stringify(receipt.baseSlug)}`)
    .replace(/^audience: .*$/m,`audience: ${JSON.stringify(decision.proposal.audience)}`)
    +`platform_target: ${decision.proposal.target}\napproved_max_sec: ${e.approvedLimitSeconds}\nscope_receipt: scope-approval.json\n`);
  write(path.join(dir,'scope-approval.json'),receipt);
  result={status:'ready-for-authored-production',topic:receipt.slug,platform:decision.proposal.target,
    label:targetChoices.find(x=>x.id===decision.proposal.target)?.label,episode:e,
    next:'Author the chosen question and answer with the researcher, image architect, fact/metaphor checks, and independent exact-render review. Publishing is not included.'};
}
console.log(JSON.stringify(result,null,2));
