import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fingerprintFrameSource} from './frame-determinism.mjs';
import {pascalOf} from './topic.mjs';

const reject=(yes,message)=>{if(!yes)throw new Error('cover release: '+message);};
const text=s=>typeof s==='string'&&s.trim().length>0;
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const sha=value=>createHash('sha256').update(value).digest('hex');
const pngMagic=Buffer.from('89504e470d0a1a0a','hex');
const pngEnd=Buffer.from('0000000049454e44ae426082','hex');
const PNG_BYTES_LIMIT=32*1024*1024;
const WIDTH=1080, HEIGHT=1920;
const receiptFile=cover=>path.join(path.dirname(cover),'cover-render.json');
const sameReceipt=(a,b)=>a?.version===b.version&&a.topic===b.topic&&a.variant===b.variant&&
  a.selectionSha256===b.selectionSha256&&a.sourceSha256===b.sourceSha256&&a.sha256===b.sha256&&
  a.bytes===b.bytes&&a.width===b.width&&a.height===b.height;

export function coverReleaseInputs(root,topic,{checkDesign=true}={}){
  reject(typeof topic==='string'&&/^[a-z0-9][a-z0-9-]*$/.test(topic),'a canonical topic is required');
  const selection=path.resolve(root,'projects',topic,'content','cover.json');
  reject(fs.existsSync(selection),'cover.json must record the selected variant');
  const selected=read(selection), choice=selected?.approval;
  reject(['a','b','c'].includes(selected?.variant)&&selected.chosen===true&&
    choice?.variant===selected.variant&&text(choice?.by)&&text(choice?.reference),
    'record the actual cover choice in cover.json: chosen:true and approval:{variant,by,reference}; a default does not count');
  const covers=path.resolve(root,'src','projects',topic,'covers.ts');
  reject(fs.existsSync(covers),'topic needs its actual authored covers.ts (not a fallback)');
  const composition=pascalOf(topic)+'Cover';
  if(checkDesign){
    const command=path.resolve(root,'scripts','cover-check.mjs');
    try{
      const out=execFileSync(process.execPath,[command,covers],{
        cwd:root,encoding:'utf8',timeout:45000,maxBuffer:2**20,stdio:['ignore','pipe','pipe']});
      reject(!/\bplaceholder cover:|\(placeholder\)/i.test(out),'replace the scaffolded placeholder cover art and copy');
      const checked=out.split('\n').filter(line=>/^ok\s+/.test(line)).map(line=>line.match(/\s([abc]):\s/)?.[1]);
      reject(checked.length===3&&new Set(checked).size===3&&checked.includes(selected.variant),'cover-check must confirm the authored a, b and c variants');
    }catch(error){
      if(error.message.startsWith('cover release: '))throw error;
      throw new Error('cover release: cover-check failed: '+(String(error.stdout??'')+String(error.stderr??'')).trim().slice(-1800));
    }
  }
  return {
    version:1,topic,variant:selected.variant,composition,
    selectionSha256:sha(JSON.stringify({variant:selected.variant,by:choice.by,reference:choice.reference})),
    sourceSha256:fingerprintFrameSource({root,composition,timeline:null,witnesses:[]}),
  };
}

function readCover(file){
  const stat=fs.lstatSync(file);
  reject(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>=64&&stat.size<=PNG_BYTES_LIMIT,'expected a regular, bounded PNG cover');
  const b=fs.readFileSync(file);
  reject(b.length===stat.size&&b.subarray(0,8).equals(pngMagic)&&b.toString('ascii',12,16)==='IHDR'&&
    b.readUInt32BE(16)===WIDTH&&b.readUInt32BE(20)===HEIGHT&&b.subarray(-12).equals(pngEnd),'cover must be a complete 1080×1920 PNG');
  let pixels;
  try{
    pixels=execFileSync('ffmpeg',['-hide_banner','-v','error','-xerror','-threads','1','-f','png_pipe','-i','pipe:0',
      '-frames:v','1','-pix_fmt','rgba','-c:v','rawvideo','-threads:v','1','-f','rawvideo','pipe:1'],
      {input:b,timeout:15000,maxBuffer:WIDTH*HEIGHT*4+65536,stdio:['pipe','pipe','pipe']});
  }catch{throw new Error('cover release: the PNG did not decode');}
  reject(pixels.length===WIDTH*HEIGHT*4,'cover pixels do not match the output format');
  // Structural sanity only: this is not an art review.
  const color=pixels.readUInt32LE(0);
  let someOpaque=false, distinct=false;
  for(let i=0;i<pixels.length&&!(someOpaque&&distinct);i+=4){
    someOpaque ||= pixels[i+3]>0;
    distinct ||= pixels.readUInt32LE(i)!==color;
  }
  reject(someOpaque&&distinct,'cover cannot be a blank or fully transparent image');
  return {sha256:sha(b),bytes:b.length,width:WIDTH,height:HEIGHT};
}

function coverReceipt(inputs,png){
  const {version,topic,variant,selectionSha256,sourceSha256}=inputs;
  return {version,topic,variant,selectionSha256,sourceSha256,...png};
}

// Invoked only by the actual master still-render path, not by verification of an existing PNG.
export function renderReleaseCover({root,topic,file,render}){
  const inputs=coverReleaseInputs(root,topic);
  const nonce=randomUUID(),dir=path.dirname(file);
  const still=path.join(dir,'.cover-'+nonce+'.png'), pending=path.join(dir,'.cover-render-'+nonce+'.json');
  try{
    render(still,inputs.composition,{variant:inputs.variant});
    const receipt=coverReceipt(inputs,readCover(still));
    const current=coverReleaseInputs(root,topic,{checkDesign:false});
    reject(current.selectionSha256===inputs.selectionSha256&&current.sourceSha256===inputs.sourceSha256,
      'cover sources or approved choice changed during the render');
    fs.writeFileSync(pending,JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
    fs.renameSync(still,file);
    fs.renameSync(pending,receiptFile(file));
    return receipt;
  }finally{fs.rmSync(still,{force:true});fs.rmSync(pending,{force:true});}
}

export function verifyReleaseCover({root,topic,file,expected,checkDesign=false}){
  const inputs=coverReleaseInputs(root,topic,{checkDesign});
  reject(fs.existsSync(receiptFile(file)),'missing cover render receipt; render the selected variant with master before verifying');
  reject(fs.existsSync(file),'missing rendered cover.png');
  const current=coverReceipt(inputs,readCover(file)), record=read(receiptFile(file));
  reject(sameReceipt(record,current),'cover PNG, choice or design changed after its render; render the current approved cover again');
  if(expected!==undefined)reject(sameReceipt(expected,current),'cover does not match the exact passed master receipt');
  return current;
}
