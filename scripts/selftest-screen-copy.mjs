import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkScreenCopy} from './lib/screen-copy.mjs';

const dir = mkdtempSync(join(tmpdir(),'wasat-screen-copy-'));
try {
  const file=join(dir,'Scene.tsx');
  const data=join(dir,'titles.json');
  writeFileSync(file, `// Вымышленный механизм
const A = () => <text>Аналогия</text>;
const B = () => <text>Вымышленный механизм</text>;
const C = () => <text>Кристалл под радиатором</text>;
const D = () => <text>{'Две задачи одновременно'}</text>;
const E = () => <text>Вымышленная модель, не схема GPU</text>;`);
  writeFileSync(data, '{"kicker":"условная метафора","title":"Два пути"}');
  const issues = [];
  const add = (level, message) => issues.push({level,message});
  checkScreenCopy({},[file,data],add);
  assert.equal(issues.length,0);
  checkScreenCopy({screenCopy:{noMetaLabels:true}},[file,data],add);
  assert.equal(issues.length,4,JSON.stringify(issues));
  assert.ok(issues.every((x)=>x.level==='error'&&/screen copy:/.test(x.message)));
} finally {
  rmSync(dir,{recursive:true,force:true});
}
console.log('screen copy: meta-labels blocked; technical labels and action titles accepted');
