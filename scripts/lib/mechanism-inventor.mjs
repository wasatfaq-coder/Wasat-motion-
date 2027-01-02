import {createHash} from 'node:crypto';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
// The host supplies the meaning. No network, topic IDs or unverified factual claims.
const families = {
  compact: [
    'обжатие',
    'Толкатель последовательно выбирает люфты между пластинами',
    'пластины сходятся в пакет',
    'непрерывное давление не означает потерю данных',
  ],
  lift: [
    'разность ходов',
    'Независимые мерные штоки поднимают шкальные головки',
    'концы штоков расходятся по высоте',
    'высота задаёт порядок, а не измеренную величину',
  ],
  gate: [
    'блокировка',
    'Запорная рама выходит из паза перед проходом ползуна',
    'ползун проходит за створку',
    'проход не обозначает абсолютную гарантию',
  ],
  reveal: [
    'маскирование',
    'Две шторки расходятся от общей линии стыка',
    'между створками открывается скрытая метка',
    'открытие не создаёт новый объект',
  ],
};
const verbs = {
  accumulate: ['compact', /накоп|накапл|скаплив|собира|accumul/i],
  sort: ['lift', /сортир|упорядоч|sort/i],
  filter: ['gate', /фильтр|отсеив|filter/i],
  compare: ['lift', /сравн|сопостав|разниц|compar/i],
  weigh: ['lift', /взвеш|весит|weigh/i],
  compress: ['compact', /сжат|сжима|уплотн|compress/i],
  stretch: ['reveal', /растяж|растяг|stretch/i],
  measure: ['lift', /измер|measur/i],
  transfer: ['gate', /переда|перенос|transfer/i],
  transform: ['compact', /преобраз|transform/i],
  copy: ['lift', /копир|дублир|copy/i],
  split: ['reveal', /раздел|раздвиг|split/i],
  merge: ['compact', /объедин|слияни|merge/i],
  remember: ['reveal', /запомин|памят|вспом|remember/i],
  evict: ['compact', /вытесн|выталк|evict/i],
  verify: ['reveal', /проверк|проверя|verify/i],
  block: ['gate', /блокир|запир|block/i],
  unlock: ['gate', /разблок|отпир|разреш|unlock/i],
  choose: ['gate', /выбор|выбира|choos/i],
  repeat: ['lift', /повтор|repeat/i],
  amplify: ['lift', /усил|amplif/i],
  decay: ['lift', /затух|угас|ослаб|decay/i],
  sync: ['lift', /синхрон|sync/i],
  compete: ['lift', /конкур|соревн|compete/i],
  feedback: ['compact', /обратн\S* связ|feedback/i],
  decide: ['gate', /решени|решает|decid/i],
};
export const operations = Object.keys(verbs);
export function inferOperations(sentence) {
  const hits = operations
    .map((id) => [id, String(sentence).search(verbs[id][1])])
    .filter(([, at]) => at >= 0)
    .sort((a, b) => a[1] - b[1]);
  return hits
    .filter(([id, at]) => !(id === 'block' && hits.some(([v, i]) => v === 'unlock' && at >= i && at - i <= 3)))
    .map(([id]) => id);
}
export const meaningful = (x) =>
  typeof x === 'string' &&
  x.trim().length >= 8 &&
  !/^(?:test|todo|placeholder|заглушка|заменить|пример|описание|х+|x+|\d+)(?:\s|$)/iu.test(x.trim());
const unique = (xs) =>
  new Set(
    xs.map((x) =>
      String(x)
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, ''),
    ),
  ).size === xs.length;
export function taskIssues(t, authored = false) {
  if (
    !t ||
    !['input', 'condition', 'output', 'limit', 'question'].every((k) => meaningful(t[k])) ||
    !unique([t.input, t.condition, t.output, t.limit, t.question])
  )
    return ['разделите вопрос, вход, условие, результат и границу аналогии'];
  if (
    !Array.isArray(t.steps) ||
    !t.steps.length ||
    t.steps.some(
      (s) =>
        !s ||
        typeof s.op !== 'string' ||
        !meaningful(s.action) ||
        !(
          Object.hasOwn(verbs, s.op) ||
          (/^[a-z][a-z-]+$/.test(s.op) && (authored || Object.hasOwn(families, s.analogue)) && meaningful(s.law))
        ),
    )
  )
    return ['нужна цепочка операций, для новой операции укажите analogue и закон law'];
  if (t.count != null && (!Number.isInteger(t.count) || t.count < 3 || t.count > 5)) return ['count: 3..5'];
  if (
    t.steps.some(
      (s) =>
        s.levels !== undefined &&
        (!Array.isArray(s.levels) ||
          s.levels.length !== (t.count ?? 3) ||
          !s.levels.every((v) => Number.isFinite(v) && v > 0 && v <= 1)),
    )
  )
    return ['levels: задайте по одному ходу (0,1] на каждый канал'];
  return [];
}
export function invent(task) {
  const bad = taskIssues(task);
  if (bad.length) throw Error(bad.join('; '));
  const count = task.count ?? 3;
  const units = task.steps.map((s) => s.analogue ?? verbs[s.op]?.[0]);
  if (units.some((u) => !Object.hasOwn(families, u))) throw Error('unknown analogue');
  const kinds = Object.keys(families);
  // Vary the transduction itself, keeping the order of the causal steps.
  return kinds.map((_, shift) => {
    const cells = units.map((u, i) => {
      const kind = kinds[(kinds.indexOf(u) + shift) % kinds.length];
      let [principle, drive, effect, risk] = families[kind];
      const {op, action, law, levels} = task.steps[i];
      if (kind === 'gate' && op === 'block') {
        drive = 'Рама входит в паз до подхода каретки к проходу';
        effect = 'Каретка остаётся перед запором';
      }
      if (kind === 'lift' && !levels && ['copy', 'sync', 'repeat'].includes(op))
        effect = 'Головки достигают одной отметки';
      return {
        kind,
        count,
        op,
        principle,
        drive,
        effect,
        risk,
        action,
        ...(kind === 'lift' && levels ? {levels} : {}),
        ...(law ? {law} : {}),
        input: i ? task.steps[i - 1].action : task.input,
        output: i === units.length - 1 ? task.output : action,
        trigger: i ? 'end-' + (i - 1) : task.condition,
      };
    });
    const signature = cells.map((c) => c.kind).join('/');
    return {
      signature,
      cells,
      reason: cells.map((c) => c.action + ' → ' + c.drive + ' → ' + c.effect).join('. '),
      risks: cells.map((c) => c.risk),
      fit: cells.filter((c, i) => c.kind === units[i]).length,
    };
  });
}
// Optional engineering recipe inside a v3 authored candidate. This is not a
// second choice/authoring schema: the actual Mechanism Inventor still supplies
// the complete distinct candidate designs and evaluates their explanatory fit.
const stable=value=>value!==null&&typeof value==='object'?(Array.isArray(value)?value.map(stable):Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]))):value;
function textKey(x){return String(x??'').normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
export function generatedDesignFor(candidate,question){
  const b=candidate?.builder;
  if(b===undefined)return null;
  if(!b||b.version!==1||typeof b.signature!=='string')throw Error('invalid generated builder recipe version/signature');
  const t=b.task;
  const problems=taskIssues(t);
  if(problems.length)throw Error(problems.join('; '));
  for(const [a,expected,label] of [[t.question,question,'viewer question'],[t.input,candidate.input,'input'],[t.output,candidate.output,'output'],[t.limit,candidate.limit,'analogy limit']])
    if(textKey(a)!==textKey(expected))throw Error('generated recipe changed '+label);
  if(!candidate.conditions?.some(c=>textKey(c)===textKey(t.condition)))throw Error('generated recipe condition is absent from authored design');
  let last=-1;
  for(const s of t.steps){
    const at=candidate.steps?.findIndex((m,i)=>i>last&&textKey(m.action)===textKey(s.action))??-1;
    if(at<0)throw Error('generated recipe operation must identify an ordered authored causal action');
    last=at;
  }
  const design=invent(t).find(v=>v.signature===b.signature);
  if(!design)throw Error('unknown generated physical principle');
  return design;
}
export function generatedBinding(candidate,question,azimuth){
  const design=generatedDesignFor(candidate,question);
  if(!design)return null;
  if(!Number.isFinite(azimuth))throw Error('generated recipe needs a finite view angle');
  return {version:1,kind:'generated-cells',candidateId:candidate.id,candidateSha256:hash(stable(candidate)),signature:design.signature,azimuth};
}
export function generatedDimensionsMatch(candidate,model){
  const d=candidate?.dimensions,e=model?.dimensions;
  return d?.unit==='kit-unit'&&e?.unit==='kit-unit'&&['width','height','depth'].every(k=>Number.isFinite(d[k])&&Number.isFinite(e[k])&&Math.abs(d[k]-e[k])<=1e-6);
}
const semanticIds=candidate=>candidate.parts.filter(p=>p.role==='semantic').map(p=>p.id);
export const generatedSemanticParts=semanticIds;
