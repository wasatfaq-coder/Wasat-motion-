#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const profiles = readdirSync(new URL('../.claude/agents/', import.meta.url))
  .filter(name => name.endsWith('.md')).sort();
const manifest = new Map(profiles.map(file => {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(read('.claude/agents/' + file));
  assert.ok(match, file + ' needs profile metadata');
  const get = key => match[1].match(new RegExp('^' + key + ': *(.+)$', 'm'))?.[1].trim();
  assert.equal(get('name'), file.slice(0, -3));
  assert.match(get('model') ?? '', /^(opus|sonnet|haiku)$/);
  assert.ok(get('description')?.length > 20);
  assert.ok(get('tools')?.length);
  return [get('name'), file];
}));
const commandNames = Object.keys(JSON.parse(read('package.json')).scripts);
const stageRows = {
  scope:['required', ['scope-approval.json']],
  sources:['required', ['dossier.json','script.json']],
  staging:['required',['production-scenes.json','mechanism-invention.json','visual-register.json','plan:inventor','stage:check']],
  timing:['required',['timeline.json','transcripts/']],
  pilot:['required',['pilot.mp4','production-preflight.json','stage:pilot']],
  animatic:['required',['animatic.mp4','anatomy-animatic.json','review:animatic']],
  appearance:['required',['frames.json','appearance.json','stage:appearance']],
  'pose-contact':['conditional',['anatomy-style.json']],
  'motion-advisory':['advisory',['motion-expert-request.json','motion-expert.json','review:motion']],
  'phone-audio':['conditional',['phone-audio.json','review:phone-audio']],
  master:['required',['anatomy-style.json','master-report.json','release:anatomy']],
  handoff:['required',['final.mp4','master-report.json','preview-review.json','verify:handoff']],
};
const ids = cell => [...cell.matchAll(/`([a-z][a-z-]+)`/g)].map(m => m[1]);
const rows = s => s.split('\n').filter(line => /^\| `/.test(line))
  .map(line => line.split('|').slice(1,-1).map(s => s.trim()));
function validate(doc) {
  const table = rows(doc);
  const roles = table.filter(row => row.length === 2).flatMap(row => ids(row[0])).sort();
  assert.equal(roles.length, 14);
  assert.deepEqual(roles, [...manifest.keys()].sort(), 'profile and documented names must match');
  const stages = table.filter(row => row.length === 5);
  assert.deepEqual(stages.map(r => ids(r[0])[0]).sort(), Object.keys(stageRows).sort());
  for(const [idCell, mode, owner, verifier, handoff] of stages) {
    const id = ids(idCell)[0], [requiredMode, exact] = stageRows[id];
    assert.equal(mode, requiredMode, id);
    for(const key of exact) assert.ok(handoff.includes(key) || verifier.includes(key), id + ': ' + key);
    for(const role of [...ids(owner), ...ids(verifier)]) {
      assert.ok(manifest.has(role) || commandNames.includes(role), id + ': unknown role ' + role);
    }
    const rolesByAuthor = ids(owner);
    assert.ok(owner && verifier && owner !== verifier, id + ' needs distinct role assignments');
    assert.ok(!ids(verifier).some(role => rolesByAuthor.includes(role)), id + ' assigns self-review');
    if(!['scope','handoff'].includes(id)) assert.match(verifier,/Отдельн/);
  }
  for(const name of ['doctor:wasat','stage:status','intake','stage:check','stage:pilot','review:animatic',
    'stage:appearance','review:motion','release:anatomy','verify:handoff']) {
    assert.ok(doc.includes('`' + name + '`') && commandNames.includes(name), 'unknown public command: ' + name);
  }
}
const doc = read('docs/anatomy-agent-contract.md');
validate(doc);
assert.throws(() => validate(doc.replace(' | advisory |', ' | required |')));
assert.throws(() => validate(doc.replace('Отдельный `fact-checker` |', 'Отдельный `researcher` |')));
assert.throws(() => validate(doc.replace('pilot.mp4`', 'pilot.mov`')));
console.log('Wasat agent contract: all 14 profiles, stage applicability, exact receipt names and separate assignments verified');
