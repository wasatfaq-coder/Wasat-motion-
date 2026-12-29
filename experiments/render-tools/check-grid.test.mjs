import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkGridPixels} from './check-grid.mjs';

test('pixel oracle accepts correct state and rejects missing, stale and incorrect state',()=>{
 const rgb=Buffer.alloc(360*640*3,245);
 const cell=(col,row,color)=>{const x=Math.floor((124+col*18+7)/3),y=Math.floor((720+row*18+7)/3);rgb.set(color,(y*360+x)*3);};
 for(let r=0;r<30;r++)for(let c=0;c<40;c++)cell(c,r,c===11?[232,96,76]:c<11?[227,218,205]:[252,250,246]);
 checkGridPixels(rgb,33);
 assert.throws(()=>checkGridPixels(rgb,36));
 cell(11,2,[252,250,246]);assert.throws(()=>checkGridPixels(rgb,33));
 cell(11,2,[232,96,76]);cell(0,0,[252,250,246]);assert.throws(()=>checkGridPixels(rgb,33));
});

test('experimental engines remain outside the SVG release source tree',async()=>{
 const {readdirSync,readFileSync}=await import('node:fs');
 const {join}=await import('node:path');
 const visit=dir=>{
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const file=join(dir,entry.name);
   if(entry.isDirectory())visit(file);
   else if(/\.[cm]?[jt]sx?$/.test(entry.name)){
    const source=readFileSync(file,'utf8');
    assert.doesNotMatch(source,/(?:from\s*|import\s*\(\s*|require\s*\(\s*|import\s*)['\"](?:three(?:\/[^'\"]*)?|@remotion\/three|@react-three\/fiber|[^'\"]*experiments\/(?:render-tools|drive-depth)[^'\"]*)['\"]/,
      `experimental import in ${file}`);
   }
  }
 };
 visit('src');
});
