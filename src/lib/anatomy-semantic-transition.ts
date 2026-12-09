/** Pure SVG transition: matches authored semantic IDs, never text or path resemblance. */
export type SemanticTerm = Readonly<{id: string; value: string; x: number; y: number}>;
export type SemanticTrack = {
  id: string;
  kind: 'retained' | 'changed' | 'entering' | 'leaving';
  before?: SemanticTerm;
  after?: SemanticTerm;
};
export type SemanticState = Readonly<{
  id: string;
  kind: SemanticTrack['kind'];
  x: number;
  y: number;
  emphasis: number;
  layers: readonly Readonly<{key: 'stable' | 'old' | 'new'; value: string; opacity: number; lift: number}>[];
}>;
export type SemanticTransitionPlan = Readonly<{
  start: number;
  end: number;
  tracks: readonly Readonly<SemanticTrack>[];
}>;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {const t = clamp(x); return t * t * (3 - 2 * t);};
const ramp = (t: number, start: number, end: number) => smooth((t - start) / (end - start));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const table = (terms: readonly SemanticTerm[]) => {
  const m = new Map<string, SemanticTerm>();
  for (const t of terms) {
    if (!/^[a-z][a-z0-9-]*$/.test(t.id) || m.has(t.id) || !t.value.trim() || !Number.isFinite(t.x) || !Number.isFinite(t.y))
      throw new Error('Terms require unique stable IDs per endpoint, nonempty values, and finite anchors');
    m.set(t.id, Object.freeze({...t}));
  }
  return m;
};

/** Compile once outside the frame component. Same text under different IDs is intentionally not matched. */
export function compileSemanticTransition({
  before, after, start, end,
}: {before: readonly SemanticTerm[]; after: readonly SemanticTerm[]; start: number; end: number}): SemanticTransitionPlan {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= end)
    throw new Error('Expected finite 0 ≤ start < end');
  const a = table(before), b = table(after);
  if (!a.size && !b.size) throw new Error('Specify at least one visible term');
  const tracks = [...new Set([...a.keys(), ...b.keys()])].map((id) => {
    const former = a.get(id), next = b.get(id);
    const kind = !former ? 'entering' : !next ? 'leaving' : former.value === next.value ? 'retained' : 'changed';
    return Object.freeze({id, kind, before: former, after: next});
  });
  return Object.freeze({start, end, tracks: Object.freeze(tracks)});
}

/** Explicit before/reveal/after states, independent of render order and frame rate.
 * Lift uses nominal label heights: old value travels up, new value starts below. */
export function semanticTransitionAt(plan: SemanticTransitionPlan, seconds: number): readonly SemanticState[] {
  if (!Number.isFinite(seconds)) throw new Error('Expected finite composition seconds');
  const p = clamp((seconds - plan.start) / (plan.end - plan.start));
  const position = ramp(p, 0.12, 0.88);
  const replace = ramp(p, 0.3, 0.7);
  const output = ramp(p, 0.43, 0.8);
  const input = 1 - ramp(p, 0.2, 0.57);
  const notice = ramp(p, 0.47, 0.79);
  return plan.tracks.map(({id, kind, before, after}) => {
    const from = (before ?? after)!;
    const to = (after ?? before)!;
    const state = {id, kind, x: mix(from.x, to.x, position), y: mix(from.y, to.y, position),
      emphasis: kind === 'changed' || kind === 'entering' ? notice : 0};
    switch (kind) {
      case 'retained': return {...state, layers: [{key: 'stable', value: from.value, opacity: 1, lift: 0}]};
      case 'leaving': return {...state, layers: input > 0 ? [{key: 'old', value: from.value, opacity: input, lift: 0}] : []};
      case 'entering': return {...state, layers: output > 0 ? [{key: 'new', value: to.value, opacity: output, lift: 0}] : []};
      case 'changed': return {...state, layers: [
        ...(replace < 1 ? [{key: 'old', value: from.value, opacity: 1 - replace, lift: -replace} as const] : []),
        ...(replace > 0 ? [{key: 'new', value: to.value, opacity: replace, lift: 1 - replace} as const] : []),
      ]};
    }
  });
}
