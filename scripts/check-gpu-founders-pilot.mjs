import {writeFileSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';

const {foundersAssembly, coverPart} = await tsImport('../src/samples/gpu-fe/Founders.parts.ts', import.meta.url);
const FOUNDERS = foundersAssembly();
const {A} = await tsImport('../src/lib/assembly.ts', import.meta.url);
const lint = FOUNDERS.lint();
const {loose, sunk} = A.supports(FOUNDERS.R.solids, FOUNDERS.R.tubes, {ground:FOUNDERS.R.ground});
console.log(JSON.stringify({parts:FOUNDERS.parts,lint,loose,sunk}));
if (lint.length || loose.length || sunk.length) process.exit(1);

// The removable cover is explicitly painted last in its own plane (all its unshifted
// geometry begins at or above the top of the carrier). Test order inside each render pass.
const settle = process.argv.includes('--settle-pilot');
const keyfile = {FOUNDERS:{}};
const states = [0,.33,.67,1].map((share)=>({shares:{cover:0,cooler:share},label: String(share)}));
const base = FOUNDERS.R.items.filter((item) => !coverPart(item.name));
const lid = FOUNDERS.R.items.filter((item) => coverPart(item.name));
for (const [label, items, poses] of [['carrier',base,states], ['shroud',lid,[0]]]) {
  const overlap = A.overlapsOf(items,FOUNDERS.P,{step:1.55,least:2.4,states:poses,skip:A.sameRun});
  const solved = A.orderKeys(items,overlap);
  for (const [i,item] of items.entries()) {
    keyfile.FOUNDERS[item.name]=Math.round(solved.keys[i]*1000)/1000;
    if (settle) item.key=keyfile.FOUNDERS[item.name];
  }
  const depth = A.depthOrder(items,FOUNDERS.P,{overlaps:overlap,solved});
  console.log(JSON.stringify({label,poses:poses.length,rules:solved.rules,dropped:solved.dropped.length,cycles:solved.cycles.length,depth:depth.problems.map(({label,front,back})=>({label,front,back}))}));
  if (depth.problems.length || solved.dropped.length || solved.cycles.length) process.exitCode = 1;
}
if (!settle && FOUNDERS.unsettled.length) process.exitCode = 1;
if (settle && !process.exitCode) writeFileSync(new URL('../src/samples/gpu-fe/Founders.parts.keys.json',import.meta.url),JSON.stringify(keyfile,null,2)+'\n');
