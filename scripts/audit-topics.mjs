#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {runAuditBatch} from './lib/audit-batch.mjs';

// A red topic must never prevent discovery of defects in the remaining topics.
// A failed, killed or unstarted audit keeps the overall exit status nonzero.
export const auditTopics = (dirs, run, log = console.log) => {
  if (!dirs.length) log('No topic directories in this checkout; shared core is audited separately.');
  const result = runAuditBatch([...dirs].sort().map(slug => ({id: slug})), item => run(item.id), 'Topic audits', log);
  return {...result, failures: result.failures.map(({id, reason}) => ({slug: id, reason}))};
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dirs = fs.existsSync('projects') ? fs.readdirSync('projects', {withFileTypes: true})
    .filter(d => d.isDirectory()).map(d => d.name) : [];
  const result = auditTopics(dirs, slug => spawnSync(process.execPath,
    ['scripts/audit.mjs', '--topic', slug], {stdio: 'inherit'}));
  process.exitCode = result.exitCode;
}
