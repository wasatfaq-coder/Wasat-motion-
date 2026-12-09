// Estimates an already assessed learning chain; does not research claims or test viewer understanding.
const WORDS_PER_MINUTE = 120;
const EPISODE_SETUP_SECONDS = 4;
const TIMING_MARGIN = 1.10;
const MAX_BRIDGE_SECONDS = 12;

const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
const validSeconds = (value) => Number.isFinite(value) && value >= 0;
const textList = (value) => Array.isArray(value) && Array.from(value).every(hasText) &&
  new Set(value).size === value.length;
const requireInput = (valid, message) => {
  if (!valid) throw new TypeError(message);
};

function readUnits(analysis) {
  requireInput(hasText(analysis?.question) && hasText(analysis?.answer),
    'analysis.question and analysis.answer are required');
  requireInput(Array.isArray(analysis.units) && analysis.units.length > 0, 'analysis.units must be nonempty');
  const seen = new Set();
  return Array.from(analysis.units, (unit, index) => {
    const path = `units[${index}]`;
    requireInput(hasText(unit?.id) && unit.id.trim() === unit.id && !seen.has(unit.id),
      `${path}.id must be a unique, stable ID`);
    requireInput(hasText(unit.question) && hasText(unit.outcome), `${path} requires a question and outcome`);
    requireInput(textList(unit.sourceRefs) && unit.sourceRefs.length > 0, `${path} requires sourceRefs`);
    requireInput(textList(unit.dependsOn) && unit.dependsOn.every(id => seen.has(id)),
      `${path}.dependsOn must name unique earlier unit IDs`);
    requireInput(unit.narratedSeconds !== undefined || unit.wordCount !== undefined,
      `${path} requires narratedSeconds or wordCount (0 for explicitly non-narrated)`);
    if (unit.narratedSeconds !== undefined) requireInput(validSeconds(unit.narratedSeconds), `${path}.narratedSeconds is invalid`);
    if (unit.wordCount !== undefined) requireInput(Number.isSafeInteger(unit.wordCount) && unit.wordCount >= 0, `${path}.wordCount is invalid`);
    requireInput(validSeconds(unit.visualSeconds) && unit.visualSeconds > 0 && validSeconds(unit.readHoldSeconds),
      `${path} requires positive visualSeconds and nonnegative readHoldSeconds`);
    for (const key of ['breakAfter', 'keepWithNext']) {
      requireInput(unit[key] === undefined || typeof unit[key] === 'boolean', `${path}.${key} must be boolean`);
    }
    const bridge = unit.entryBridge;
    if (bridge !== undefined) {
      requireInput(hasText(bridge?.question) && hasText(bridge?.recap) &&
        validSeconds(bridge?.seconds) && bridge.seconds > 0 && bridge.seconds <= MAX_BRIDGE_SECONDS &&
        textList(bridge?.covers) && bridge.covers.every(id => seen.has(id)),
      `${path}.entryBridge requires question, recap, 0 < seconds <= ${MAX_BRIDGE_SECONDS}, and earlier covered IDs`);
    }
    seen.add(unit.id);
    // Narration and animation may overlap, but the result-read hold is reserved separately.
    // Measured/timed narration is authoritative if both estimates are present.
    const speech = unit.narratedSeconds ?? unit.wordCount * 60 / WORDS_PER_MINUTE;
    const seconds = Math.max(speech, unit.visualSeconds) + unit.readHoldSeconds;
    requireInput(Number.isSafeInteger(Math.ceil(seconds)), `${path} timing is too large`);
    return {...unit, seconds};
  });
}

/** Plans a full, ordered partition without truncating, reordering, or inventing material. */
export function planTopicEpisodes(analysis, {maxSeconds, preferredShortSeconds = 170} = {}) {
  requireInput(Number.isFinite(maxSeconds) && maxSeconds > 0, 'maxSeconds must be positive');
  requireInput(Number.isFinite(preferredShortSeconds) && preferredShortSeconds > 0, 'preferredShortSeconds must be positive');
  const units = readUnits(analysis);
  const target = Math.min(maxSeconds, preferredShortSeconds);
  const last = units.length;
  const cut = (end) => end === last || (units[end - 1].breakAfter === true && units[end - 1].keepWithNext !== true);

  const buildEpisode = (start, end) => {
    const group = units.slice(start, end);
    const ids = new Set(group.map(unit => unit.id));
    const needed = [...new Set(group.flatMap(unit => unit.dependsOn))].filter(id => !ids.has(id));
    const bridge = start > 0 ? units[start].entryBridge : undefined;
    if (needed.some(id => !bridge?.covers.includes(id))) return null;
    const seconds = Math.ceil(EPISODE_SETUP_SECONDS + TIMING_MARGIN *
      (group.reduce((sum, unit) => sum + unit.seconds, 0) + (bridge?.seconds ?? 0)));
    const full = start === 0 && end === last;
    // The question and final outcome describe this proposed episode; they are reviewed inputs.
    return {
      id: full ? 'episode-full' : `episode-${start + 1}-${end}`,
      seconds,
      question: full ? analysis.question : bridge?.question ?? group[0].question,
      answer: full ? analysis.answer : group.at(-1).outcome,
      unitIds: [...ids],
      sourceRefs: [...new Set([...group, ...units.filter(unit => bridge?.covers.includes(unit.id))]
        .flatMap(unit => unit.sourceRefs))],
      entryBridge: bridge ? {question: bridge.question, recap: bridge.recap, seconds: bridge.seconds,
        covers: [...bridge.covers]} : null,
    };
  };

  const full = buildEpisode(0, last);
  const asOption = (kind, episodes) => ({
    id: kind, kind, seconds: episodes.reduce((sum, episode) => sum + episode.seconds, 0), episodes,
  });
  const options = full.seconds <= maxSeconds ? [asOption('single', [full])] : [];

  // Backward DP considers all legal boundaries rather than greedily taking the largest prefix.
  // Prefer fewer episodes, then less time above the soft target, then less fragmentation/imbalance.
  const rank = ({episodes, over, spread, seconds}) => [episodes.length, over, spread, seconds];
  const better = (candidate, existing) => {
    if (!existing) return true;
    const rhs = rank(existing);
    for (const [i, value] of rank(candidate).entries()) {
      if (value !== rhs[i]) return value < rhs[i];
    }
    return false;
  };
  const best = Array(last + 1).fill(null);
  best[last] = {episodes: [], over: 0, spread: 0, seconds: 0};
  for (let start = last - 1; start >= 0; start--) {
    if (start > 0 && !cut(start)) continue;
    for (let end = start + 1; end <= last; end++) {
      if (!cut(end) || (start === 0 && end === last) || !best[end]) continue;
      const episode = buildEpisode(start, end);
      if (!episode || episode.seconds > maxSeconds) continue;
      const suffix = best[end];
      const candidate = {
        episodes: [episode, ...suffix.episodes],
        over: Math.max(0, episode.seconds - target) + suffix.over,
        spread: (target - episode.seconds) ** 2 + suffix.spread,
        seconds: episode.seconds + suffix.seconds,
      };
      if (better(candidate, best[start])) best[start] = candidate;
    }
  }
  if (best[0]) options.push(asOption('series', best[0].episodes));
  if (options.length) return {status:'ready',fullSeconds:full.seconds,recommendation: options[0].kind, options, issues: []};

  const issues = [`The complete chain needs ~${full.seconds}s; no standalone ordered partition fits the ${maxSeconds}s episode cap.`];
  let blockStart = 0;
  for (let end = 1; end <= last; end++) {
    if (!cut(end)) continue;
    const block = units.slice(blockStart, end);
    const lowerBound = Math.ceil(EPISODE_SETUP_SECONDS +
      TIMING_MARGIN * block.reduce((sum, unit) => sum + unit.seconds, 0));
    if (lowerBound > maxSeconds) issues.push(
      `Inseparable block ${block.map(unit => unit.id).join(' → ')} needs at least ~${lowerBound}s; restructure the explanation or raise the cap.`);
    const included = new Set(block.map(unit => unit.id));
    const uncovered = [...new Set(block.flatMap(unit => unit.dependsOn))]
      .filter(id => !included.has(id) && !block[0].entryBridge?.covers.includes(id));
    if (uncovered.length) issues.push(
      `Standalone start ${block[0].id} lacks a short recap for ${uncovered.join(', ')}; add a valid bridge or keep the prerequisite in the same episode.`);
    blockStart = end;
  }
  return {status:'needs-restructure',fullSeconds:full.seconds,recommendation: null, options, issues};
}
