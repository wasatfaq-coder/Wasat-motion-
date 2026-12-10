import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {coverReleaseInputs,renderReleaseCover,verifyReleaseCover} from './lib/cover-release.mjs';

const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'wasat-cover-release-')));
const cwd=process.cwd(),topic='cover-fixture';
const put=(rel,value)=>{
 const file=path.join(root,rel);fs.mkdirSync(path.dirname(file),{recursive:true});
 fs.writeFileSync(file,typeof value==='string'?value:JSON.stringify(value));return file;
};
const topicContent='projects/'+topic+'/content';
const design='src/projects/'+topic+'/covers.ts';
const authored='export {COVERS} from '+JSON.stringify(path.join(cwd,'src/samples/covers.ts'))+';\n';
const chosen={variant:'b',chosen:true,approval:{variant:'b',by:'Fixture scope owner',reference:'fixture-cover-choice-2'}};
const dir=path.join(root,'out',topic);fs.mkdirSync(dir,{recursive:true});
const file=path.join(dir,'cover.png'),args={root,topic,file};
const still=(target,{source='testsrc2',size='1080x1920'}={})=>execFileSync('ffmpeg',['-hide_banner','-v','error','-y',
 '-f','lavfi','-i',source+(source.includes('=')?':':'=')+'s='+size, '-frames:v','1','-c:v','png','-threads:v','1',target],{stdio:'pipe'});
try{
 fs.symlinkSync(path.join(cwd,'scripts'),path.join(root,'scripts'),'dir');
 put(design,authored);
 assert.throws(()=>coverReleaseInputs(root,topic),/cover.json must record/);
 put(topicContent+'/cover.json',{variant:'a',chosen:false});
 assert.throws(()=>coverReleaseInputs(root,topic),/default does not count/);
 put(topicContent+'/cover.json',{...chosen,approval:{...chosen.approval,variant:'a'}});
 assert.throws(()=>coverReleaseInputs(root,topic),/actual cover choice/);
 put(topicContent+'/cover.json',chosen);
 put(design,authored.replace('export {COVERS}','import {COVERS as clean}')+
   'export const COVERS={...clean,b:{...clean.b,placeholder:true}};\n');
 assert.throws(()=>coverReleaseInputs(root,topic),/scaffolded placeholder/);
 put(design,authored);
 still(file);
 assert.throws(()=>verifyReleaseCover(args),/missing cover render receipt/);
 assert.throws(()=>renderReleaseCover({...args,render:target=>still(target,{size:'360x640'})}),/1080×1920 PNG/);
 assert.throws(()=>renderReleaseCover({...args,render:target=>still(target,{source:'color=c=white'})}),/blank or fully transparent/);
 const rec=renderReleaseCover({...args,render:(target,composition,props)=>{
   assert.equal(composition,'CoverFixtureCover');
   assert.deepEqual(props,{variant:'b'});
   still(target);
 }});
 assert.deepEqual(verifyReleaseCover({...args,expected:rec,checkDesign:true}),rec);
 assert.throws(()=>verifyReleaseCover({...args,expected:{...rec,sha256:'f'.repeat(64)}}),/exact passed master/);
 const exact=fs.readFileSync(file);
 still(file,{source:'testsrc'});
 assert.throws(()=>verifyReleaseCover(args),/PNG, choice or design changed/);
 fs.writeFileSync(file,exact);
 fs.appendFileSync(file,'unexpected bytes after IEND');
 assert.throws(()=>verifyReleaseCover(args),/complete 1080×1920 PNG/);
 fs.writeFileSync(file,exact);
 put(topicContent+'/cover.json',{...chosen,approval:{...chosen.approval,reference:'another choice receipt'}});
 assert.throws(()=>verifyReleaseCover(args),/choice or design changed/);
 put(topicContent+'/cover.json',chosen);
 put(design,authored+'// updated cover design\n');
 assert.throws(()=>verifyReleaseCover(args),/choice or design changed/);
 put(design,authored);
 assert.throws(()=>renderReleaseCover({...args,render:target=>{
   still(target);put(design,authored+'// changed during render\n');
 }}),/changed during the render/);
 put(design,authored);
 assert.deepEqual(verifyReleaseCover(args),rec);
 fs.unlinkSync(file);
 assert.throws(()=>verifyReleaseCover(args),/missing rendered cover/);
 console.log('Cover release: approved variant, real cover-check, placeholder/blank/bad PNG rejection, source drift and exact master PNG binding passed.');
}finally{fs.rmSync(root,{recursive:true,force:true});}
