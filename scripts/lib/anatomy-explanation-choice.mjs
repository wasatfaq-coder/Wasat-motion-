const text = (x) => typeof x === 'string' && x.trim().length >= 8;
const norm = (x) =>
  String(x ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const legacy = ['literal', 'comparison', 'metaphor'];
export const approaches = [...legacy, 'mechanism', 'combined'];
export const criteria = [
  'clarity',
  'accuracy',
  'causality',
  'action',
  'originality',
  'appeal',
  'motion',
  'retention',
  'phone',
  'anatomy',
  'economy',
];
// Editorial evidence, never measured quality. A vivid lie cannot win on style.
export function merit(marks) {
  if (!criteria.every((k) => [0, 1, 2].includes(marks?.[k]))) return null;
  if (!marks.clarity || marks.accuracy !== 2 || !marks.causality || !marks.phone) return -1;
  return criteria.reduce((s, k) => s + marks[k] * (['clarity', 'causality', 'phone'].includes(k) ? 2 : 1), 0);
}
const label = {
  mechanism: 'механизм',
  combined: 'комбинированная постановка',
  literal: 'прямой показ',
  comparison: 'сравнение',
  metaphor: 'метафора',
};
const decisions = new Set(['visible', 'misleading', 'needs-narration', 'not-applicable']);

export function explanationChoiceProblems(scene, required = false) {
  const modern =
    required || scene?.explanation?.domain !== undefined || scene?.explanation?.options?.mechanism !== undefined;
  const order = modern ? approaches : legacy;
  const plan = scene?.explanation;
  if (
    !text(plan?.question) ||
    !text(plan?.why) ||
    !order.includes(plan?.choice) ||
    !plan.options ||
    typeof plan.options !== 'object' ||
    Array.isArray(plan.options)
  )
    return ['до постановки заполните вопрос, варианты, выбор и его причину (explanation)'];
  const issues = [],
    seen = new Set(),
    viable = [];
  if (Object.keys(plan.options).some((k) => !order.includes(k))) issues.push('укажите только известные подходы');
  for (const kind of order) {
    const option = plan.options[kind];
    const fail = (note) => issues.push(label[kind] + ': ' + note);
    if (!option || !text(option.idea) || !decisions.has(option.verdict)) {
      fail(
        'укажите отдельную идею и решение: видно без звука, вводит в заблуждение, нужна речь или подход неприменим',
      );
      continue;
    }
    const signature = norm(option.idea);
    if (seen.has(signature)) fail('этот вариант повторяет другую идею');
    seen.add(signature);
    if (option.verdict !== 'visible') {
      if (!text(option.why)) fail('объясните, почему вариант не подходит');
      continue;
    }
    const {action, result, newConcepts} = option;
    const distinct =
      Array.isArray(newConcepts) &&
      newConcepts.every((x) => typeof x === 'string' && norm(x)) &&
      new Set(newConcepts.map(norm)).size === newConcepts.length;
    if (!text(action) || !text(result) || norm(action) === norm(result) || !distinct) {
      fail('нужны видимое действие, отличный от него результат и список дополнительных понятий');
      continue;
    }
    if (modern && kind === 'combined' && (typeof option.usesMechanism !== 'boolean' || !text(option.bridge)))
      fail('укажите переход и участие устройства');
    if (kind === 'metaphor' || kind === 'mechanism' || kind === 'combined') {
      const {mapping, limit} = option;
      if (
        !text(limit) ||
        !Array.isArray(mapping) ||
        !mapping.length ||
        mapping.some(
          (pair) => !text(pair?.image) || !text(pair?.meaning) || norm(pair.image) === norm(pair.meaning),
        ) ||
        new Set(mapping.map((pair) => norm(pair.image))).size !== mapping.length
      ) {
        fail('укажите, какая деталь что означает и где аналогия перестаёт работать');
        continue;
      }
    }
    const value = modern ? merit(option.marks) : 0;
    if (value === null || (modern && !text(option.evidence))) fail('нужны 11 критериев и наблюдаемое обоснование');
    else if (value >= 0) viable.push({kind, value, action, result});
  }
  const selected = viable.find((v) => v.kind === plan.choice);
  if (!selected) {
    issues.push('выбранный вариант не объясняет действие и результат без озвучки');
    return issues;
  }
  if (viable.some((v) => v.value > selected.value)) issues.push('другой вариант лучше по обоснованным критериям');
  if (modern && viable.filter((v) => v.value === selected.value).length > 1 && !text(plan.tieBreak))
    issues.push('при равенстве объясните выбор через видимую деталь');
  if (norm(selected.action) !== norm(scene?.action?.what) || norm(selected.result) !== norm(scene?.result))
    issues.push('видимые действие и результат выбранного варианта должны совпасть с постановочной карточкой');
  return issues;
}
