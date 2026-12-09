const present = (value) => typeof value === 'string' && value.trim().length > 0;
const normalize = (value) => value.trim().toLowerCase().replace(/\s+/g, ' ');
const fields = ['question', 'input', 'visibleAction', 'result', 'subject', 'takeaway'];

export function checkProgression(register, order, add) {
  const plan = register.progression;
  const scenes = register.scenes ?? {};
  const mechanismsByChapter = new Map();
  for (const [index, id] of order.entries()) {
    const current = scenes[id];
    if (!current) continue;
    const previousId = order[index - 1];
    const step = plan?.scenes?.[id];
    const priorStep = plan?.scenes?.[previousId];
    const priorMechanism = mechanismsByChapter.get(current.chapter);
    const mechanism = current.mode === 'mechanism' && present(current.mechanism) ? current.mechanism : null;
    const changesMechanism = Boolean(mechanism && priorMechanism && priorMechanism.mechanism !== mechanism);
    if (mechanism) mechanismsByChapter.set(current.chapter, {id, mechanism});
    if ((plan?.required || step) && fields.some((field) => !present(step?.[field]))) {
      add('error', `progression: ${id} requires ${fields.join(', ')}`);
      continue;
    }
    if (((plan?.required && index > 0) || changesMechanism)
      && (!present(step?.bridge) || !present(current.transition))) {
      const context = changesMechanism && priorMechanism.id !== previousId ? ` (mechanism change from ${priorMechanism.id})` : '';
      add('error', `progression: ${id} requires a causal bridge and a transition from ${previousId}${context}`);
    }
    if (step && priorStep && ['visibleAction', 'result', 'takeaway'].every((field) =>
      present(step[field]) && present(priorStep[field]) && normalize(step[field]) === normalize(priorStep[field]))) {
      add('error', `progression: ${id} repeats the action, result and takeaway of ${previousId}`);
    }
  }
}
