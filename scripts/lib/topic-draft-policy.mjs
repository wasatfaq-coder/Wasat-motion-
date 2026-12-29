// Repository CI may carry known editorial debt in an explicitly deferred, empty
// topic. The full topic audit and final handoff always remain strict.
import fs from 'node:fs';
import path from 'node:path';

export const DRAFT_MANIFEST = 'docs/ci-topic-drafts.json';
export const DRAFT_RELEASE_BLOCK = 'draft readiness: this topic is explicitly deferred; remove its CI draft receipt only after production preparation';
export const AUDIT_REPORT_PREFIX = 'WASAT_TOPIC_AUDIT_JSON ';
export const EMPTY_TIMELINE = 'timeline: scoped topic has no authored timed scenes; motion, captions and release are not verified';
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Only these editorial findings may be recorded. Never defer lint, types,
// geometry, collisions, source integrity, sound, crashes or unknown failures.
const editorial = [
  /^timeline: scoped topic has no authored timed scenes; motion, captions and release are not verified$/,
  /^reference fidelity: scene «scene-[0-9]+» needs realObjects \(use \[\] when none\)$/,
  /^anatomy style: scene-[0-9]+ needs an inventory of visible layers$/,
  /^object build: scene-[0-9]+ must list objects, or \[\] for flat graphics without tangible objects$/,
  /^object build: scene-[0-9]+ \/ [a-z0-9-]+: use a unique id, tangible-object role and topic-owned \*\.parts\.ts$/,
  /^craft «[a-z0-9-]+»: link a topic-owned \*\.parts\.ts file in craft\.model$/,
  /^craft «[a-z0-9-]+»: missing content\/mechanisms\/[a-z0-9-]+\.craft\.json$/,
  /^progression: scene-[0-9]+ requires question, input, visibleAction, result, subject, takeaway$/,
  /^location: «[a-z0-9-]+» reused in scene [0-9]+ after scene [0-9]+ — design a new location or record the return in locationReuse$/,
];
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
export function loadDraftManifest(root = process.cwd()) {
  const file = path.join(root, DRAFT_MANIFEST);
  if (!fs.existsSync(file)) return {};
  const manifest = read(file);
  if (manifest?.version !== 1 || !manifest.topics || typeof manifest.topics !== 'object' || Array.isArray(manifest.topics))
    throw Error('Invalid CI topic draft manifest');
  for (const [slug, receipt] of Object.entries(manifest.topics)) {
    const blockers = receipt?.knownBlockers;
    if (!slugPattern.test(slug) || receipt?.status !== 'deferred-unfinished' || typeof receipt.reason !== 'string' || !receipt.reason.trim() ||
        !Array.isArray(blockers) || !blockers.length || new Set(blockers).size !== blockers.length ||
        blockers.some(issue => typeof issue !== 'string' || !editorial.some(rule => rule.test(issue))))
      throw Error('Invalid or non-editorial CI draft receipt: ' + slug);
  }
  return manifest.topics;
}
export function assertTopicNotDeferred(root, slug) {
  if (slug && Object.hasOwn(loadDraftManifest(root), slug)) throw Error(DRAFT_RELEASE_BLOCK + ': ' + slug);
}
export function draftInputProblems(root, slug) {
  // Only an empty, scoped pre-production draft may carry editorial debt.
  // Once a script or timeline exists, remove the receipt and use the strict audit.
  try {
    const content = path.join(root, 'projects', slug, 'content');
    const script = read(path.join(content, 'script.json'));
    const timeline = read(path.join(root, 'src', 'projects', slug, 'data', 'timeline.json'));
    const register = read(path.join(content, 'visual-register.json'));
    return script.mainClaim === null && Array.isArray(script.scenes) && script.scenes.length === 0 &&
      Array.isArray(timeline.scenes) && timeline.scenes.length === 0 && timeline.totalFrames === 0 &&
      register.scopePolicyVersion === 1 && register.releasePolicyVersion === 1 && register.productionFlowVersion === 1
      ? [] : ['Draft receipt is stale: authored script/timeline or missing strict production policy'];
  } catch (error) { return ['Cannot verify draft inputs: ' + error.message]; }
}
export function auditReportProblems(slug, child) {
  const report = child?.report;
  if (child?.error || child?.signal || ![0, 1].includes(child?.status) ||
      report?.version !== 1 || report.full !== true || report.slug !== slug || !Array.isArray(report.errors) || !Array.isArray(report.warnings) ||
      report.errors.some(e => typeof e !== 'string' || !e) || report.warnings.some(e => typeof e !== 'string' || !e) ||
      child.status !== (report.errors.length ? 1 : 0))
    return ['Missing, invalid or inconsistent full-audit result (or child crashed)'];
  return [];
}
export function classifyTopicAudit(root, slug, child, receipt) {
  const problems = auditReportProblems(slug, child);
  if (problems.length) return {state: 'failed', problems};
  if (!receipt) return child.status === 0 ? {state: 'passed'} : {state: 'failed', problems: child.report.errors};
  const errors = child.report.errors;
  const permitted = new Set([DRAFT_RELEASE_BLOCK, ...receipt.knownBlockers]);
  problems.push(...draftInputProblems(root, slug));
  if (!errors.includes(DRAFT_RELEASE_BLOCK) || !errors.includes(EMPTY_TIMELINE)) problems.push('Strict topic audit did not block the deferred release and empty timeline');
  // A repeated diagnostic can be a new failure too; tolerate no duplicate debt.
  if (new Set(errors).size !== errors.length) problems.push('Duplicate audit findings in deferred topic');
  problems.push(...errors.filter(e => !permitted.has(e)));
  if (problems.length) return {state: 'failed', problems};
  return {state: 'blocked-draft', errors: errors.length, warnings: child.report.warnings.length};
}
