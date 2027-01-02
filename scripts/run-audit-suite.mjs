#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import {runAuditBatch} from './lib/audit-batch.mjs';

// The original regression commands, in the same order. No shell chaining that skips later failures.
export const REGRESSION_COMMANDS = [
  ["npm", "run", "test:invent"],
  ["npm", "run", "test:render-tools"],
  ["npm", "run", "test:modeling-stack"],
  ["npm", "run", "test:modeling-direction"],
  ["node", "--test", "scripts/selftest-audit-completeness.mjs"],
  ["npm", "run", "test:events"],
  ["node", "scripts/selftest-anatomy-technique-catalog.mjs"],
  ["node", "--test", "scripts/selftest-event-sfx-proposals.mjs"],
  ["node", "--test", "scripts/selftest-audio-provider.mjs"],
  ["node", "--test", "scripts/selftest-spatial-ab-benchmark.mjs"],
  ["node", "--test", "scripts/selftest-spatial-proof-batch.mjs"],
  ["node", "scripts/selftest-control-production.mjs"],
  ["node", "--import", "tsx", "--test", "scripts/selftest-claude-how.test.ts", "scripts/selftest-stage5-mechanisms.test.ts", "scripts/selftest-stage5-prep.test.ts"],
  ["node", "scripts/selftest-art-core.mjs"],
  ["node", "scripts/selftest-time-study.mjs"],
  ["node", "scripts/selftest-projection-signals.mjs"],
  ["node", "scripts/selftest-early-result.mjs"],
  ["node", "scripts/selftest-code-only-visuals.mjs"],
  ["node", "scripts/selftest-screen-copy.mjs"],
  ["node", "scripts/selftest-svg-copy-audit.mjs"],
  ["node", "scripts/selftest-reference-fidelity.mjs"],
  ["node", "scripts/selftest-mechanism-craft.mjs"],
  ["node", "--test", "scripts/selftest-mechanism-evidence.mjs"],
  ["node", "scripts/selftest-mechanism-invention.mjs"],
  ["node", "--import", "tsx", "--test", "scripts/selftest-anatomy-mechanical-nodes.test.ts"],
  ["node", "--import", "tsx", "--test", "scripts/selftest-invention-pilots.test.ts"],
  ["node", "scripts/selftest-mechanical-joints.mjs"],
  ["node", "scripts/selftest-anatomy-cutaway.mjs"],
  ["node", "scripts/selftest-anatomy-cascade.mjs"],
  ["node", "scripts/selftest-anatomy-actor-mechanism.mjs"],
  ["node", "scripts/selftest-anatomy-directing-audit.mjs"],
  ["node", "scripts/selftest-gpu-continuity.mjs"],
  ["node", "scripts/selftest-gpu-mute.mjs"],
  ["node", "scripts/selftest-gpu-branding.mjs"],
  ["node", "scripts/selftest-anatomy-style.mjs"],
  ["node", "scripts/selftest-gpu-event.mjs"],
  ["node", "scripts/selftest-causal-payoff.mjs"],
  ["node", "scripts/selftest-anatomy-demonstrations.mjs"],
  ["node", "scripts/selftest-anatomy-presentation.mjs"],
  ["node", "scripts/selftest-anatomy-track-sync.mjs"],
  ["node", "scripts/selftest-anatomy-reference-gate.mjs"],
  ["node", "scripts/selftest-gpu-lighthouse.mjs"],
  ["node", "scripts/selftest-anatomy-pixel.mjs"],
  ["node", "scripts/selftest-scene-motion.mjs"],
  ["node", "scripts/selftest-anatomy-story-series.mjs"],
  ["node", "scripts/selftest-anatomy-cue-graph.mjs"],
  ["node", "scripts/selftest-anatomy-animatic.mjs"],
  ["node", "scripts/selftest-anatomy-faceless-actions.mjs"],
  ["node", "scripts/selftest-anatomy-faceless-qa.mjs"],
  ["node", "scripts/selftest-anatomy-grip-solid.mjs"],
  ["node", "scripts/selftest-anatomy-painted-grip.mjs"],
  ["node", "scripts/selftest-anatomy-pose-contact-qa.mjs"],
  ["node", "scripts/selftest-anatomy-ground-contact.mjs"],
  ["node", "scripts/regress-checks.mjs"],
  ["node", "scripts/selftest-release-pipeline.mjs"],
  ["node", "scripts/check-production-scenes.mjs", "--selftest"],
  ["node", "scripts/selftest-anatomy-release-proof.mjs"],
  ["node", "scripts/selftest-anatomy-beat-preview.mjs"],
  ["node", "scripts/selftest-audio-coverage.mjs"],
  ["node", "scripts/selftest-short-platforms.mjs"],
  ["node", "scripts/selftest-topic-episode-planner.mjs"],
  ["node", "scripts/selftest-topic-intake.mjs"],
  ["node", "scripts/selftest-anatomy-semantic-transition.mjs"],
  ["node", "scripts/selftest-anatomy-mediapipe-reference.mjs"],
  ["node", "scripts/selftest-anatomy-director-card.mjs"],
  ["node", "scripts/selftest-anatomy-preproduction.mjs"],
  ["node", "scripts/selftest-anatomy-hand-foot-shapes.mjs"],
  ["node", "scripts/selftest-anatomy-pick-carry-place.mjs"],
  ["node", "--import", "tsx", "scripts/selftest-anatomy-explanation-score.mjs"],
  ["node", "scripts/selftest-anatomy-physical-motion.mjs"],
  ["node", "scripts/selftest-anatomy-metaphor-motion.mjs"],
  ["node", "scripts/selftest-anatomy-construction-detail.mjs"],
  ["node", "--import", "tsx", "scripts/selftest-anatomy-staging-proof.mjs"],
  ["node", "scripts/selftest-pedestrian-shoulder.mjs"],
  ["node", "--import", "tsx", "scripts/selftest-anatomy-street-baker.mjs"],
  ["node", "scripts/selftest-anatomy-motion-auto-review.mjs"],
  ["npm", "run", "test:explorer"],
  ["node", "scripts/selftest-phone-audio-review.mjs"],
  ["node", "scripts/selftest-scene-render-cache.mjs"],
  ["node", "scripts/selftest-production-pilot.mjs"],
  ["node", "scripts/selftest-frame-determinism.mjs"],
  ["node", "scripts/selftest-ordered-evidence.mjs"],
  ["node", "scripts/selftest-defect-evidence.mjs"],
  ["node", "scripts/selftest-appearance-preflight.mjs"],
  ["node", "scripts/selftest-production-readiness.mjs"],
  ["node", "scripts/selftest-independent-role-review.mjs"],
  ["node", "scripts/selftest-anatomy-agent-contract.mjs"],
  ["node", "scripts/selftest-vo-cache.mjs"],
  ["node", "scripts/selftest-doctor-wasat.mjs"],
  ["node", "scripts/selftest-cover-release.mjs"],
];
export const FULL_COMMANDS = [
  ["npm", "run", "test:regressions"],
  ["node", "scripts/audit.mjs"],
  ["node", "scripts/audit-topics.mjs", "--kit-ci"],
  ["node", "scripts/doctor-wasat.mjs", "--smoke"],
  ["node", "scripts/selftest-control-production.mjs", "--live"],
  ["node", "--import", "tsx", "scripts/render-invention-pilots.mjs"],
  ["npm", "run", "test:render-tools:live"],
  ["npm", "run", "test:modeling-stack:live"],
  ["npm", "run", "test:modeling-direction:live"],
  ["node", "scripts/lines-check.mjs", "--selftest"],
  ["node", "scripts/motion-check.mjs", "--selftest"],
  ["node", "scripts/object-audit.mjs", "--selftest"],
  ["node", "scripts/style-check.mjs"],
  ["node", "scripts/handed-check.mjs"],
  ["node", "scripts/rules-split.mjs", "--selftest"],
  ["node", "scripts/rules-split.mjs", "--check"],
  ["node", "scripts/selftest-new-topic.mjs"],
];
export const runSuite = (commands, run, log = console.log) => runAuditBatch(
  commands.map(argv => ({id: argv.join(' '), argv})), item => run(item.argv), 'Suite', log);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (!['regressions', 'full'].includes(mode)) throw Error('Expected regressions or full');
  const result = runSuite(mode === 'full' ? FULL_COMMANDS : REGRESSION_COMMANDS, ([bin, ...args]) => {
    if (bin === 'node') return spawnSync(process.execPath, args, {stdio: 'inherit'});
    if (bin === 'npm') {
      // npm run exports its JS entrypoint. Reuse it to avoid a Windows .cmd shell and a different Node runtime.
      const npmCli = process.env.npm_execpath || path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
      if (fs.existsSync(npmCli)) return spawnSync(process.execPath, [npmCli, ...args], {stdio: 'inherit'});
      if (process.platform !== 'win32') return spawnSync('npm', args, {stdio: 'inherit'});
      throw Error('Cannot locate npm-cli.js; start through npm run test:regressions');
    }
    throw Error('Unexpected executable: ' + bin);
  });
  if (mode === 'full') console.log('Kit checks only. Release NOT evaluated: no approved production, independent viewing, listening or handoff.');
  process.exitCode = result.exitCode;
}
