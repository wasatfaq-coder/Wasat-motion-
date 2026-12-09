#!/usr/bin/env node
// Browser-free witness of the exact storyboard SVG, NOT a release path.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MandelaEffectBoard,MANDELA_DRAFT_FRAMES} from '../src/projects/mandela-effect/Animatic.tsx';

const {values}=parseArgs({options:{out:{type:'string'},start:{type:'string',default:'0'},seconds:{type:'string'}}});
const first=Math.round(Number(values.start)*60);
const count=values.seconds===undefined?MANDELA_DRAFT_FRAMES-first:Math.round(Number(values.seconds)*60);
if(!values.out?.endsWith('.preview.mp4')||!Number.isSafeInteger(first)||first<0||!Number.isSafeInteger(count)||count<1||first+count>MANDELA_DRAFT_FRAMES)
 throw Error('usage: node --import tsx scripts/render-mandela-animatic.mjs --out path.preview.mp4 [--start N --seconds N]');
const out=path.resolve(values.out);
if(fs.existsSync(out))throw Error('refusing to overwrite an existing preview');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-mandela-'));
try{
 const frames=new Map();
 for(let i=0;i<count;i++){
  const markup=renderToStaticMarkup(React.createElement(MandelaEffectBoard,{frame:first+i}));
  const file=path.join(tmp,'f-'+String(i).padStart(5,'0')+'.svg');
  const existing=frames.get(markup);
  if(existing)fs.linkSync(existing,file);
  else{fs.writeFileSync(file,markup);frames.set(markup,file);}
 }
 const candidate=path.join(tmp,'candidate.mp4');
 execFileSync('ffmpeg',['-v','error','-nostdin','-framerate','60','-c:v','librsvg','-width','360','-height','640',
  '-i',path.join(tmp,'f-%05d.svg'),'-frames:v',String(count),'-an','-c:v','libx264','-preset','veryfast','-threads','3',
  '-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',candidate],{stdio:'inherit'});
 const p=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',candidate],{encoding:'utf8'}));
 const s=p.streams[0];
 if(p.streams.length!==1||s.codec_type!=='video'||s.width!==360||s.height!==640||s.r_frame_rate!=='60/1'||+s.nb_frames!==count)
  throw Error('the rendered file does not match the technical preview contract');
 fs.mkdirSync(path.dirname(out),{recursive:true});
 fs.copyFileSync(candidate,out,fs.constants.COPYFILE_EXCL);
 console.log(JSON.stringify({status:'silent-technical-animatic',file:out,width:360,height:640,fps:60,frames:count,releaseApproval:false},null,2));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
