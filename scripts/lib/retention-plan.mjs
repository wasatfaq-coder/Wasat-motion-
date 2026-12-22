const text = (value) => typeof value === 'string' && value.trim().length > 0;
const number = (value) => Number.isFinite(value);
const kinds = new Set(['hook', 'cause', 'effect', 'reveal', 'compare', 'handoff', 'payoff']);
const normalize = (s) => s.trim().toLowerCase().replace(/\s+/g,' ');

/** Checks the plan, never the pictures or predicted view duration. Ordered releases require a reason for every long gap. */
export function retentionProblems(plan, {warnAfter = 3.5, strict = false} = {}) {
  const errors = [], warnings = [];
  if (!plan || !number(plan.duration) || plan.duration <= 0) return {errors: ['set a positive duration in seconds'], warnings};
  const {duration, hook, payoff, events = [], holds = []} = plan;
  if (!Array.isArray(events) || !Array.isArray(holds)) return {errors: ['events and holds must be arrays'], warnings};
  if (!text(hook?.promise)) errors.push('the opening hook needs a stated promise');
  const byId = new Map();
  const valid = [];
  let last = -1;
  for (const event of events) {
    if (!text(event?.id) || byId.has(event.id)) {errors.push('event IDs must be unique and nonempty'); continue;}
    byId.set(event.id,event);
    if (!number(event.at) || event.at < 0 || event.at >= duration || event.at <= last) {errors.push(`${event.id}: time must increase and stay inside the video`); continue;}
    last = event.at;
    if (!kinds.has(event.kind) || !text(event.action) || !text(event.result) || !text(event.subject)) {errors.push(`${event.id}: require a meaningful type, subject, visible action and result; camera/decoration alone do not count`); continue;}
    const prior = valid.at(-1);
    if (prior && normalize(prior.action) === normalize(event.action) && normalize(prior.result) === normalize(event.result)) errors.push(`${event.id}: repeats the prior action and result`);
    valid.push(event);
  }
  const opening = byId.get(hook?.event);
  const ending = byId.get(payoff?.event);
  if (!opening || opening.kind !== 'hook' || !number(opening.at) || opening.at > 2 || opening.at < 0) errors.push('show the opening promise as a visible hook within 0–2 s');
  if (!ending || ending.kind !== 'payoff' || !number(ending.at) || !opening || ending.at <= opening.at || !text(payoff?.answer)) errors.push('name a later visible payoff and the answer to the promise');
  const readableHolds = [];
  for (const hold of holds) {
    if (!number(hold?.from) || !number(hold?.to) || hold.from < 0 || hold.to > duration || hold.from >= hold.to || !text(hold.why)) errors.push('a planned pause needs start, end and a concrete reason');
    else readableHolds.push(hold);
  }
  const edges = [...new Set([0,...valid.map(e => e.at),duration])];
  for (let i=1;i<edges.length;i++) {
    const [from,to] = [edges[i-1],edges[i]];
    if (to-from > warnAfter && !readableHolds.some(h => h.from<=from && h.to>=to)) (strict?errors:warnings).push(`${from}–${to} s: review the long wait for a new visible result; a justified reading pause is allowed`);
  }
  return {errors,warnings};
}
