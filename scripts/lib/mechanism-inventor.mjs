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
export function inventionProblems(scene, register, history) {
  const {explanation: e} = scene;
  if (!e) return [];
  const selected = e.options?.[e.choice];
  const use = e.choice === 'mechanism' || (e.choice === 'combined' && selected?.usesMechanism === true);
  const sc = register?.scenes?.[scene.id];
  const errors = [];
  if (!['visible', 'invisible', 'digital', 'abstract', 'psychological', 'social'].includes(e.domain))
    errors.push('укажите класс процесса domain');
  if (sc && (sc.mode === 'mechanism' || !!sc.mechanism) !== use) errors.push('выбор и режим механизма расходятся');
  if (e.domain === 'visible' && !use && !e.invention) return errors;
  const inv = e.invention;
  const bad = taskIssues(inv?.task, !!inv?.alternatives);
  if (bad.length) return [...errors, ...bad];
  if (inv.task.question !== e.question) errors.push('устройство отвечает на другой вопрос');
  let variants;
  if (inv.alternatives !== undefined) {
    variants = inv.alternatives;
    if (
      !Array.isArray(variants) ||
      variants.length < 3 ||
      variants.length > 5 ||
      variants.some(
        (v) =>
          !v ||
          !['principle', 'drive', 'risk', 'effect', 'support'].every((k) => meaningful(v[k])) ||
          !Array.isArray(v.transmission) ||
          v.transmission.length < 2 ||
          !v.transmission.every((x) => typeof x === 'string' && /^[a-z][a-z-]+$/.test(x)) ||
          v.signature !== v.transmission.join('/'),
      ) ||
      !['signature', 'drive', 'principle', 'effect'].every((k) => unique(variants.map((v) => v[k])))
    )
      return [...errors, 'нужны 3–5 разных принципов, опоры, передача движения, эффект и риск'];
  } else
    try {
      variants = invent(inv.task);
    } catch (err) {
      return [...errors, err.message];
    }
  const winner = variants.find((c) => c.signature === inv.pick);
  if (
    !winner ||
    !meaningful(inv.why) ||
    !Array.isArray(inv.tradeoffs) ||
    inv.tradeoffs.length !== variants.length ||
    !inv.tradeoffs.every(meaningful) ||
    !unique(inv.tradeoffs)
  )
    return [...errors, 'сравните разные принципы, обоснуйте выбор и риски каждого'];
  if (!use) return errors;
  if (
    !scene.reuse &&
    (scene.result !== inv.task.output || !inv.task.steps.some((s) => s.action === scene.action?.what))
  )
    errors.push('действие и результат должны следовать из задания изобретателя');
  const card = register?.mechanisms?.[scene.hero];
  if (
    !card ||
    sc?.mechanism !== scene.hero ||
    !card.craft?.model?.endsWith?.('.parts.ts') ||
    card.invention !== winner.signature ||
    card.simplifies !== inv.task.limit ||
    selected?.limit !== inv.task.limit ||
    card.idea !== inv.task.question ||
    !meaningful(card.misread)
  )
    errors.push('привяжите выбранный проект к карточке, её границе и модели Assembly');
  if (
    !Array.isArray(selected?.mapping) ||
    ![inv.task.input, inv.task.output].every((value) => selected.mapping.some((p) => p?.meaning === value))
  )
    errors.push('нет соответствия входа и выхода деталям');
  if (
    !Array.isArray(card?.parts) ||
    !Array.isArray(selected?.mapping) ||
    selected.mapping.some(
      (m) =>
        !m?.part ||
        !card.parts.some(
          (p) => p?.part === m.part && meaningful(p?.claim) && typeof p.source === 'string' && p.source.trim(),
        ),
    )
  )
    errors.push('свяжите значения с именованными деталями и источниками');
  const earlier = history.get(winner.signature);
  if (
    earlier &&
    !(earlier.hero === scene.hero && scene.reuse?.from === earlier.id && earlier.result !== scene.result)
  )
    errors.push('повтор конструктивного принципа без нового действия той же сборки');
  if (!earlier) history.set(winner.signature, scene);
  return errors;
}
