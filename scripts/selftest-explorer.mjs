import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir = mkdtempSync(join(tmpdir(),'wasat-explorer-'));
try {
  const file = join(dir,'gpu.html');
  execFileSync(process.execPath,['--import','tsx','scripts/export-explorer.tsx','gpu',file],{stdio:'pipe'});
  const html = readFileSync(file,'utf8');
  const find = (regex,label) => {
    const m = regex.exec(html);
    assert.ok(m,label);
    return m[1];
  };
  assert.deepEqual([...html.matchAll(/data-part="([^"]+)"/g)].map(m=>m[1]),['cover','data','light']);
  assert.ok(!/<(?:img|audio|video|iframe)\b|(?:src|href)="https?:/i.test(html),'no outside files or media');
  find(/data-cover="seated"/,'seated factory model');
  find(/data-cover="raised"/,'raised model');
  const signals = [...html.matchAll(/data-signal="" cx="([^"]+)" cy="([^"]+)"/g)].map(m=>m[1]+','+m[2]);
  assert.equal(new Set(signals).size,6,'the signal advances rather than flashing in place');
  const patches = find(/data-panel="light"[^>]*>(.*)<\/section>/s,'lighting panel').split('data-frame=').slice(1);
  assert.equal(patches.length,7);
  const pixels = (chunk)=>[...chunk.matchAll(/data-world-cell="([^"]+)" x="([^"]+)" y="([^"]+)"[^>]+fill="([^"]+)"/g)].map(m=>m.slice(1));
  assert.equal(new Set(pixels(patches[0]).map(c=>c[0])).size,9);
  for (const patch of patches) assert.deepEqual(pixels(patch).map(c=>c.slice(0,3)),pixels(patches[0]).map(c=>c.slice(0,3)));
  assert.notDeepEqual(pixels(patches[0]).map(c=>c[3]),pixels(patches.at(-1)).map(c=>c[3]));
  assert.throws(()=>execFileSync(process.execPath,['--import','tsx','scripts/export-explorer.tsx','not-a-topic',file],{stdio:'pipe'}));
  console.log('Explorer export: three independent controls; six positions; nine fixed pixels with changing colours; offline.');
} finally {
  rmSync(dir,{recursive:true,force:true});
}
