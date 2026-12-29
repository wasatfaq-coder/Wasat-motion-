// Run independent checks in declared order and retain every failure in the final exit code.
// A crashed check is a failure, never a successful skip.
export function runAuditBatch(items, run, label = 'Checks', log = console.log) {
  const failures = [];
  for (const item of items) {
    log(`== ${item.id} ==`);
    let result;
    try { result = run(item); }
    catch (error) { result = {error}; }
    if (result?.status !== 0 || result.error || result.signal) {
      const reason = result?.error?.message ?? result?.signal ?? `exit ${result?.status ?? 'unknown'}`;
      failures.push({id: item.id, reason});
      log(`FAILED ${item.id}: ${reason}`);
    }
  }
  log(`${label}: ${items.length - failures.length} passed, ${failures.length} failed, ${items.length} total`);
  for (const {id, reason} of failures) log(`  ${id}: ${reason}`);
  return {failures, exitCode: failures.length ? 1 : 0};
}
