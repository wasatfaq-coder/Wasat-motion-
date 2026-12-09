import {spawnSync} from 'node:child_process';
import {releaseScope} from './topic-intake.mjs';

/** The automatic author works from the same owner-approved scope as production. */
export function createDraftFromScope(receipt,example,{now,runner=spawnSync}={}){
 const {episode,approvedUnits,target}=releaseScope(receipt,{slug:receipt?.slug,now});
 const maker='anatomy-auto-draft-author';
 const prompt=[
  'Собери черновик Anatomy из утверждённого плана. Сам подбери видимый якорь, сформируй детали SVG и действия.',
  'Не подменяй причины титрами. Поддержи действие проверенными первичными источниками. Ссылки и кадры из референсов не вставляй.',
  'Каждый шаг меняет свой focus. Следующие шаги отвечают предыдущим; handoff описывает, как передаётся внимание.',
  'Верни только объект JSON структуры примера. Пример — только схема, не копируй крышку, координаты или источники из него.',
  'Если не можешь подтвердить факт или достичь нужной детализации с грамматикой, верни { "error": "причина" }, не заполняй пробелы.',
  JSON.stringify({episode,target,approvedUnits,maker,audience:receipt.decision.proposal.audience,limitSeconds:episode.approvedLimitSeconds}),
  JSON.stringify(example),
 ].join('\n');
 const launched=runner('claude',['-p','--agent',maker,'--output-format','json','--tools','WebSearch,WebFetch',
  '--allowedTools','WebSearch,WebFetch','--max-turns','16',prompt],{encoding:'utf8',timeout:240000,maxBuffer:1<<22});
 if(launched.error?.code==='ENOENT')throw Error('automatic author needs the installed Claude Code CLI; the in-session wasat-auto-stage skill can prepare the same input');
 if(launched.status!==0||launched.error)throw Error('automatic author failed: '+(launched.error?.message??'check the configured agent session'));
 const env=JSON.parse(launched.stdout);
 if(env.is_error===true)throw Error('automatic author did not supply valid staging input');
 let produced=env.structured_output??env.result??env;
 if(typeof produced==='string')produced=JSON.parse(produced.replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,''));
 if(!produced||typeof produced!=='object'||produced.error)throw Error('draft needs research/custom art: '+String(produced?.error??'no draft'));
 return {...produced,maker,audience:receipt.decision.proposal.audience,limitSeconds:episode.approvedLimitSeconds};
}
