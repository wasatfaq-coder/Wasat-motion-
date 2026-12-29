#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {runAuditBatch} from './lib/audit-batch.mjs';
import {AUDIT_REPORT_PREFIX, classifyTopicAudit, loadDraftManifest} from './lib/topic-draft-policy.mjs';

// A red topic must never prevent discovery of defects in the remaining topics.
// A failed, killed or unstarted audit keeps the overall exit status nonzero.
export const auditTopics = (dirs, run, log = console.log) => {
  if (!dirs.length) log('No topic directories in this checkout; shared core is audited separately.');
  const result = runAuditBatch([...dirs].sort().map(slug => ({id: slug})), item => run(item.id), 'Topic audits', log);
  return {...result, failures: result.failures.map(({id, reason}) => ({slug: id, reason}))};
};
// Explicit kit integration mode: run the same strict audit on every topic. A
// declared empty draft can remain blocked only for its recorded editorial debt.
// A blocked draft is never included in the passed count.
export function auditKitTopics(root, dirs, run, log = console.log) {
  const receipts = loadDraftManifest(root);
  const results = {archives: [], passed: [], blockedDrafts: [], failures: []};
  for (const slug of Object.keys(receipts)) if (!dirs.includes(slug))
    results.failures.push({slug, problems: ['Orphaned draft receipt: missing topic']});
  for (const slug of [...dirs].sort()) {
    log(`== ${slug} (strict audit) ==`);
    let child;
    try { child = run(slug); } catch (error) { child = {error}; }
    const result = classifyTopicAudit(root, slug, child, Object.hasOwn(receipts, slug) ? receipts[slug] : null);
    if (result.state === 'passed' && slug === '_intake') results.archives.push(slug);
    else if (result.state === 'passed') results.passed.push(slug);
    else if (result.state === 'blocked-draft') {
      results.blockedDrafts.push({slug, errors: result.errors, warnings: result.warnings});
      log(`BLOCKED DRAFT ${slug}: ${result.errors} errors, ${result.warnings} warnings; not approved for release`);
      if (process.env.GITHUB_ACTIONS === 'true')
        log(`::warning title=Unfinished topic (not released)::${slug}: ${result.errors} errors, ${result.warnings} warnings; strict release remains blocked`);
    } else {
      results.failures.push({slug, problems: result.problems});
      for (const problem of result.problems) log(`FAILED ${slug}: ${problem}`);
    }
  }
  log(`Kit integration: ${results.archives.length} intake archives, ${results.passed.length} topics passed, ${results.blockedDrafts.length} blocked drafts (NOT passed), ${results.failures.length} unexpected failures`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    '\n### Strict topic audit versus kit integration\n' +
    `Intake archives: ${results.archives.length}. Passed topics: ${results.passed.length}; blocked drafts: ${results.blockedDrafts.length}; unexpected failures: ${results.failures.length}.\n` +
    results.blockedDrafts.map(d => `- **${d.slug}: RELEASE BLOCKED** — ${d.errors} errors, ${d.warnings} warnings.\n`).join(''));
  return {...results, exitCode: results.failures.length ? 1 : 0};
}
function runStrictReport(slug) {
  const child = spawnSync(process.execPath, ['scripts/audit.mjs', '--topic', slug, '--report-json'],
    {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024});
  // Preserve all diagnostics, even those in a blocked draft. Only the machine
  // report marker is not echoed a second time.
  const lines = (child.stdout ?? '').split(/\r?\n/);
  const reports = lines.filter(line => line.startsWith(AUDIT_REPORT_PREFIX));
  console.log(lines.filter(line => !line.startsWith(AUDIT_REPORT_PREFIX)).join('\n'));
  if (child.stderr) console.error(child.stderr);
  try { if (reports.length === 1) child.report = JSON.parse(reports[0].slice(AUDIT_REPORT_PREFIX.length)); } catch { /* fail closed */ }
  return child;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dirs = fs.existsSync('projects') ? fs.readdirSync('projects', {withFileTypes: true})
    .filter(d => d.isDirectory()).map(d => d.name) : [];
  const flags = process.argv.slice(2);
  if (flags.length && (flags.length !== 1 || flags[0] !== '--kit-ci')) throw Error('Expected no options (strict) or --kit-ci');
  const result = flags.length ? auditKitTopics(process.cwd(), dirs, runStrictReport) : auditTopics(dirs, slug => spawnSync(process.execPath,
    ['scripts/audit.mjs', '--topic', slug], {stdio: 'inherit'}));
  process.exitCode = result.exitCode;
}
