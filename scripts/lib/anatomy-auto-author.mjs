import {spawnSync} from 'node:child_process';
import {releaseScope} from './topic-intake.mjs';

/** A transport-neutral author request for the agent that already has permission to use this topic. */
export function createAuthorRequest(receipt,example,{now}={}){
 const {episode,approvedUnits,target,approval}=releaseScope(receipt,{slug:receipt?.slug,now});
 const maker='anatomy-auto-draft-author';
 const audience=receipt.decision.proposal.audience,limitSeconds=episode.approvedLimitSeconds;
 const brief={topic:receipt.decision.proposal.topic,slug:receipt.slug,episode,approvedUnits,target,audience,limitSeconds};
 const instructions=[
  'Собери черновик Anatomy из утверждённого плана. Сам подбери видимый якорь, сформируй детали SVG и действия.',
  'Не подменяй причины титрами. Поддержи действие проверенными первичными источниками. Ссылки и кадры из референсов не вставляй.',
  'Каждый шаг меняет свой focus. Следующие шаги отвечают предыдущим; handoff описывает, как передаётся внимание.',
  'Заполни постановку по структуре примера. Пример — только схема, не копируй крышку, координаты или источники из него.',
  'Если не можешь подтвердить факт или достичь нужной детализации с грамматикой, верни { "error": "причина" }, не заполняй пробелы.',
 ];
 return {version:1,kind:'wasat-anatomy-author',scopeFingerprint:approval,brief,maker,instructions,example,
   responseShape:{version:1,scopeFingerprint:approval,draft:'JSON object matching example'}};
}

function scopedDraft(request,produced){
 if(!produced||typeof produced!=='object'||Array.isArray(produced)||produced.error)
  throw Error('draft needs research/custom art: '+String(produced?.error??'no draft'));
 return {...produced,maker:request.maker,audience:request.brief.audience,limitSeconds:request.brief.limitSeconds};
}

export function draftFromHostResponse(receipt,example,response,{now}={}){
 const request=createAuthorRequest(receipt,example,{now});
 if(response?.version!==1||response.scopeFingerprint!==request.scopeFingerprint)
   throw Error('host response does not match the approved scope fingerprint; prepare the request again');
 return scopedDraft(request,response.draft);
}

/** Optional Claude CLI adapter; the host path never needs this executable. */
export function createDraftFromScope(receipt,example,{now,runner=spawnSync}={}){
 const request=createAuthorRequest(receipt,example,{now});
 const prompt=[...request.instructions,'Верни только объект постановки JSON без оболочки.',JSON.stringify({...request.brief,maker:request.maker}),JSON.stringify(example)].join('\n');
 const maker=request.maker;
 const launched=runner('claude',['-p','--agent',maker,'--output-format','json','--tools','WebSearch,WebFetch',
  '--allowedTools','WebSearch,WebFetch','--max-turns','16',prompt],{encoding:'utf8',timeout:240000,maxBuffer:1<<22});
 if(launched.error?.code==='ENOENT')throw Error('automatic author needs the installed Claude Code CLI; the in-session wasat-auto-stage skill can prepare the same input');
 if(launched.status!==0||launched.error)throw Error('automatic author failed: '+(launched.error?.message??'check the configured agent session'));
 const env=JSON.parse(launched.stdout);
 if(env.is_error===true)throw Error('automatic author did not supply valid staging input');
 let produced=env.structured_output??env.result??env;
 if(typeof produced==='string')produced=JSON.parse(produced.replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,''));
 return scopedDraft(request,produced);
}
