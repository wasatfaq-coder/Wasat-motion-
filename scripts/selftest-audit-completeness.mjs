import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {auditTopics} from './audit-topics.mjs';
import {REGRESSION_COMMANDS, FULL_COMMANDS, runSuite} from './run-audit-suite.mjs';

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
  assert.equal(FULL_COMMANDS.length, 5);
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
