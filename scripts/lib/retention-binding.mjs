const text = x => typeof x === 'string' && x.trim().length > 0;
const techniques = new Set(['question', 'show-outcome', 'one-variable', 'unexpected-result']);
const normalized = x => String(x ?? '').trim().toLowerCase().replace(/\s+/gu, ' ');

// Connect engagement advice to the same timed visual work staged in the scene, not a second fake timeline.
export function retentionBindingProblems(plan, register, timeline) {
  const {scenes = [], fps} = timeline ?? {};
  if (register?.releasePolicyVersion !== 1 || !scenes.length) return [];
  if (!plan || !Array.isArray(plan.events) || !Number.isFinite(fps) || fps <= 0)
    return ['make a retention plan with visible events bound to the scene timeline'];
  const issues = [], byId = new Map(), witnessed = new Set(), used = new Set();
  const shots = new Map(scenes.map(s => [s.id,s]));
  if (!techniques.has(plan.hook?.technique)) issues.push('choose a visual hook: question, show-outcome, one-variable or unexpected-result');
  if (normalized(plan.hook?.promise) === normalized(plan.payoff?.answer)) issues.push('the payoff must answer rather than repeat the opening promise');
  for (const mark of plan.events) {
    const s = shots.get(mark?.scene);
    const events = register?.eventDirection?.scenes?.[mark?.scene]?.events;
    const beat = Array.isArray(events) ? events.find(e => e?.id === mark?.event) : null;
    const phase = mark?.phase;
    const frame = phase === 'action' ? beat?.frame : phase === 'result' ? beat?.resultFrame : null;
    if (!s || !text(mark?.event) || !Number.isSafeInteger(frame) || frame < 0 || frame >= s.durationInFrames || !Number.isSafeInteger(s.from)) {
      issues.push(`${mark?.id ?? 'beat'}: bind to a known scene's action or result frame`);
      continue;
    }
    const key = `${s.id}/${mark.event}/${phase}`;
    if (used.has(key)) issues.push(`${mark.id}: same visual beat already used for retention`);
    used.add(key);
    const seconds = (s.from + frame) / fps;
    if (!Number.isFinite(mark.at) || Math.abs(mark.at - seconds) > (1/fps + 1e-8))
      issues.push(`${mark.id}: time must match ${key} at ${seconds.toFixed(3)} s`);
    byId.set(mark.id,{scene:s.id,phase,seconds});
    if (phase === 'result') witnessed.add(s.id);
  }
  if (byId.get(plan.hook?.event)?.scene !== scenes[0].id) issues.push('show the hook in the opening scene');
  const end = byId.get(plan.payoff?.event);
  if (!end || end.phase !== 'result' || end.scene !== scenes.at(-1).id)
    issues.push('bind the payoff to a visible result in the final scene');
  for (const s of scenes) if (!witnessed.has(s.id)) issues.push(`${s.id}: show a timed visible result, not just an action or camera move`);
  return issues;
}
