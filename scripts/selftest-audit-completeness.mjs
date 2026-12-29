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
  assert.equal(REGRESSION_COMMANDS.length, 75);
  const seen = [];
  const result = runSuite(REGRESSION_COMMANDS, argv => {
    seen.push(argv); return {status: seen.length === 2 ? 1 : 0};
  }, () => {});
  assert.deepEqual(seen, REGRESSION_COMMANDS);
  assert.equal(result.exitCode, 1);
  assert.equal(result.failures.length, 1);
  assert.equal(FULL_COMMANDS.length, 5);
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
