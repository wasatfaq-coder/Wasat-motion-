import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {auditKitTopics, auditTopics} from './audit-topics.mjs';
import {assertTopicNotDeferred, DRAFT_MANIFEST, DRAFT_RELEASE_BLOCK, EMPTY_TIMELINE, loadDraftManifest} from './lib/topic-draft-policy.mjs';
import {REGRESSION_COMMANDS, FULL_COMMANDS, runSuite} from './run-audit-suite.mjs';
import {videoHandoff} from './lib/release-handoff.mjs';

const cacheUrl = new URL('./lib-cache.mjs', import.meta.url).href;
const write = (dir, rel, bytes) => {
  const file = path.join(dir, rel); fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, bytes);
};
test('all topics are audited after a failed, crashed or killed child; no red outcome is hidden', () => {
  const calls = [];
  const messages = [];
  const result = auditTopics(['d', 'a', 'c', 'b'], slug => {
    calls.push(slug);
    if (slug === 'a') return {status: 1};
    if (slug === 'b') throw Error('spawn failed');
    if (slug === 'c') return {status: null, signal: 'SIGTERM'};
    return {status: 0};
  }, msg => messages.push(msg));
  assert.deepEqual(calls, ['a', 'b', 'c', 'd']);
  assert.deepEqual(result.failures.map(x => x.slug), ['a', 'b', 'c']);
  assert.equal(result.exitCode, 1);
  assert.ok(messages.some(x => x.includes('1 passed, 3 failed, 4 total')));
  assert.equal(auditTopics(['a', 'b'], () => ({status: 0}), () => {}).exitCode, 0);
});
test('a failed regression leaves all later independent checks scheduled', () => {
  assert.ok(REGRESSION_COMMANDS.length >= 76);
  const seen = [];
  const result = runSuite(REGRESSION_COMMANDS, argv => {
    seen.push(argv); return {status: seen.length === 2 ? 1 : 0};
  }, () => {});
  assert.deepEqual(seen, REGRESSION_COMMANDS);
  assert.equal(result.exitCode, 1);
  assert.equal(result.failures.length, 1);
  const full = FULL_COMMANDS.map(argv=>argv.join(' '));
  assert.equal(new Set(full).size, full.length);
  const ci = fs.readFileSync(new URL('../.github/workflows/audit.yml',import.meta.url),'utf8');
  for(const [,line] of ci.matchAll(/^ +run: ((?:node scripts|npm run test:regressions).*)$/gm))
    for (const command of line.split(' && ')) assert.ok(full.includes(command),command);
});
test('required audit aggregator cannot pass if either independent mandatory job failed or skipped', () => {
  const ci=fs.readFileSync(new URL('../.github/workflows/audit.yml',import.meta.url),'utf8');
  assert.match(ci,/^  core:\s*$/m);assert.match(ci,/^  modeling:\s*$/m);
  assert.match(ci,/^  audit:\n\s+name: audit\n\s+needs: \[core, modeling\]/m);
  assert.match(ci,/CORE_RESULT: \$\{\{ needs\.core\.result \}\}/);
  assert.match(ci,/MODELING_RESULT: \$\{\{ needs\.modeling\.result \}\}/);
  assert.match(ci,/test "\$CORE_RESULT" = success/);
  assert.match(ci,/test "\$MODELING_RESULT" = success/);
  assert.doesNotMatch(ci,/continue-on-error:\s*true/);
});
test('every existing selftest file is scheduled directly or by a known suite entrypoint', () => {
  const root = new URL('../', import.meta.url);
  const pkg = JSON.parse(fs.readFileSync(new URL('package.json', root), 'utf8'));
  const reachable = new Set();
  const visit = filename => {
    if (reachable.has(filename)) return;
    reachable.add(filename);
    const source = fs.readFileSync(new URL(filename, root), 'utf8');
    // Existing nested selftests use side-effect imports; include them without double-running.
    for (const match of source.matchAll(/import\s+['"]\.\/(selftest[^'"]+)['"]/g)) visit('scripts/' + match[1]);
  };
  const collect = command => {
    for (const filename of command.match(/scripts\/selftest[\w.-]+\.(?:mjs|ts)/g) ?? []) visit(filename);
  };
  for (const argv of [...REGRESSION_COMMANDS, ...FULL_COMMANDS]) {
    collect(argv.join(' '));
    if (argv[0] === 'npm' && argv[1] === 'run' && argv[2] !== 'test:regressions') collect(pkg.scripts[argv[2]] ?? '');
  }
  const all = fs.readdirSync(new URL('scripts/', root)).filter(name => /^selftest.*\.(mjs|ts)$/.test(name));
  assert.deepEqual(all.filter(name => !reachable.has('scripts/' + name)), [], 'Unscheduled selftest files');
});
test('whole audit dependency fingerprint rejects stale, corrupt, unsafe or concurrently changed evidence', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasat-check-cache-'));
  try {
    for (const [file, value] of Object.entries({'src/lib/helper.ts': 'a', 'src/projects/demo/a.parts.ts': 'object',
      'scripts/check.mjs': 'check', 'package.json': '{}', 'package-lock.json': 'lock',
      'tsconfig.json': '{}', 'node_modules/.package-lock.json': 'installed'})) write(root, file, value);
    const child = String.raw`
      import assert from 'node:assert/strict';
      import fs from 'node:fs';
      import {AUDIT_INPUTS, hashInputs, passedBefore, markPassed} from ${JSON.stringify(cacheUrl)};
      const args=[...AUDIT_INPUTS, 'src/projects/demo/a.parts.ts', 'src/projects/demo/a.parts.keys.json'];
      const cmd='node scripts/check.mjs';
      const hash=()=>hashInputs(args,cmd);
      let before=hash(); assert.match(before,/^[a-f0-9]{64}$/);
      assert.equal(hashInputs([...args].reverse(),cmd),before);
      assert.equal(hashInputs(args,cmd+' --other')===before,false);
      assert.equal(passedBefore('object',before),false);
      assert.equal(markPassed('object',args,cmd,before),true);
      assert.equal(passedBefore('object',before),true);
      for(const [file,value] of [['src/lib/helper.ts','b'],['scripts/check.mjs','new checker'],['package-lock.json','next'],['node_modules/.package-lock.json','next'],['src/projects/demo/a.parts.keys.json','{}']]) {
        fs.writeFileSync(file,value); const after=hash();
        assert.notEqual(after,before); assert.equal(passedBefore('object',after),false);
        assert.equal(markPassed('object',args,cmd,before),false);
        assert.equal(markPassed('object',args,cmd,after),true); before=after;
      }
      fs.rmSync('src/projects/demo/a.parts.keys.json'); assert.notEqual(hash(),before);
      fs.writeFileSync('.cache/checks.json','null'); assert.equal(passedBefore('object',before),false);
      fs.writeFileSync('.cache/checks.json',JSON.stringify({object:before.slice(0,16)}));
      assert.equal(passedBefore('object',before.slice(0,16)),false);
      fs.symlinkSync('helper.ts','src/lib/alias.ts'); assert.equal(hash(),null);
      assert.equal(markPassed('object',args,cmd,null),false);
    `;
    execFileSync(process.execPath, ['--input-type=module','-e',child], {cwd:root,stdio:'pipe'});
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});


test('kit CI distinguishes known editorial debt from passed audits without relaxing strict release', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasat-draft-policy-'));
  const known = 'reference fidelity: scene «scene-01» needs realObjects (use [] when none)';
  const receipt = {status: 'deferred-unfinished', reason: 'User postponed topic; code audit only.', knownBlockers: [EMPTY_TIMELINE, known]};
  const put = (file, value) => write(root, file, JSON.stringify(value));
  const save = r => put(DRAFT_MANIFEST, {version: 1, topics: {draft: r}});
  const scriptPath = 'projects/draft/content/script.json';
  const timelinePath = 'src/projects/draft/data/timeline.json';
  const script = {mainClaim: null, scenes: []};
  const timeline = {scenes: [], totalFrames: 0};
  const result = (slug, errors, extra = {}) => ({status: errors.length ? 1 : 0, report: {version: 1, full: true, slug, errors, warnings: ['cover pending'], ...extra}});
  const draftErrors = [EMPTY_TIMELINE, known, DRAFT_RELEASE_BLOCK];
  const silence = () => {};
  const check = (errors, extra) => auditKitTopics(root, ['topic', 'draft'], slug => result(slug, slug === 'draft' ? errors : [], slug === 'draft' ? extra : {}), silence);
  try {
    save(receipt); put(scriptPath, script); put(timelinePath, timeline);
    put('projects/draft/content/visual-register.json', {scopePolicyVersion: 1, releasePolicyVersion: 1, productionFlowVersion: 1});
    const intake = auditKitTopics(root, ['draft','_intake'], slug => result(slug, slug==='draft'?draftErrors:[]), silence);
    assert.deepEqual(intake.archives, ['_intake']);
    assert.deepEqual(intake.passed, []);
    const good = check(draftErrors);
    assert.deepEqual(good.passed, ['topic']);
    assert.deepEqual(good.blockedDrafts, [{slug: 'draft', errors: 3, warnings: 1}]);
    assert.equal(good.exitCode, 0);
    assert.throws(() => assertTopicNotDeferred(root, 'draft'), /explicitly deferred/);
    // Even a claimed old passing receipt cannot release a deferred topic.
    const final = path.join(root, 'out/draft/final.mp4');
    write(root, 'out/draft/final.mp4', 'fixture (release must stop before media read)');
    put('out/draft/master-report.json', {version: 2, topic: 'draft', disposition: 'passed', audioMode: 'silent', hasAudio: false});
    await assert.rejects(videoHandoff(final, {root}), /explicitly deferred/);
    assert.doesNotThrow(() => assertTopicNotDeferred(root, 'topic'));
    assert.equal(auditTopics(['topic', 'draft'], slug => result(slug, slug === 'draft' ? draftErrors : []), silence).exitCode, 1);
    for (const bad of [
      [...draftErrors, 'object-audit: damaged geometry'],
      [...draftErrors, 'reference fidelity: scene «scene-02» needs realObjects (use [] when none)'],
      [...draftErrors, known], [EMPTY_TIMELINE], [DRAFT_RELEASE_BLOCK], [],
    ]) assert.equal(check(bad).exitCode, 1);
    assert.equal(check(draftErrors, {full: false}).exitCode, 1);
    assert.equal(check(draftErrors, {slug: 'wrong'}).exitCode, 1);
    const calls = [];
    const broken = auditKitTopics(root, ['draft', 'topic'], slug => {calls.push(slug); return slug === 'draft' ? {status: null, signal: 'SIGTERM'} : result(slug, []);}, silence);
    assert.deepEqual(calls, ['draft','topic']); assert.equal(broken.exitCode, 1);
    assert.equal(auditKitTopics(root, ['topic'], slug => result(slug, []), silence).exitCode, 1);
    put(scriptPath, {mainClaim: 'fake', scenes: [{id: 'scene-01'}]}); assert.equal(check(draftErrors).exitCode, 1);
    put(scriptPath, script); put(timelinePath, {scenes: [{id: 'scene-01'}], totalFrames: 1}); assert.equal(check(draftErrors).exitCode, 1);
    put(timelinePath, timeline);
    save({...receipt, knownBlockers: [...receipt.knownBlockers, 'eslint: error']});
    assert.throws(() => loadDraftManifest(root), /non-editorial/);
    fs.rmSync(path.join(root, DRAFT_MANIFEST)); assert.equal(check(draftErrors).exitCode, 1);
  } finally { fs.rmSync(root,{recursive: true, force: true}); }
});
