#!/usr/bin/env node
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {auditDirectingPlan, auditDirectingVideo} from './lib/anatomy-directing-audit.mjs';

const {values} = parseArgs({
  options: {
    video: {type: 'string'},
    plan: {type: 'string'},
    profile: {type: 'string', default: 'default'},
    out: {type: 'string'},
    strict: {type: 'boolean', default: false},
  },
});

if (!values.plan) {
  console.error(
    'Usage: node scripts/review-directing.mjs --plan PLAN.json [--video MASTER.mp4] [--profile default|technical|social|abstract] [--out REPORT.json] [--strict]',
  );
  process.exit(2);
}

try {
  const plan = JSON.parse(readFileSync(resolve(values.plan), 'utf8'));
  const report = values.video
    ? await auditDirectingVideo(resolve(values.video), plan, {profile: values.profile, strict: values.strict})
    : auditDirectingPlan(plan, {profile: values.profile, strict: values.strict});

  if (values.out) {
    writeFileSync(resolve(values.out), JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
  }

  console.log(
    `Directing audit (${report.mode}, ${report.benchmark.profile}): ${report.status.toUpperCase()} | montage=${report.benchmark.score==null?"not-scored":report.benchmark.score+"/100"} | defects=${report.defects.length} | warnings=${report.warnings.length}`,
  );
  for (const d of report.defects) {
    console.log(`  [DEFECT:${d.code}] ${d.message}`);
  }
  for (const w of report.warnings) {
    console.log(`  [WARN:${w.code}] ${w.message}`);
  }
  console.log('  Примечание: автоматическая диагностика не заменяет независимый просмотр готового MP4.');
  process.exitCode = report.status === 'pass' ? 0 : 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
