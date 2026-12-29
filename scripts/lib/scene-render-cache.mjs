import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {sceneSourceId} from './scene-source.mjs';

const require=createRequire(import.meta.url);
const idOk=id=>typeof id==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
const slash=p=>p.split(path.sep).join('/');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function fileHash(p){
 const fd=fs.openSync(p,'r');
 try{
  const buffer=Buffer.allocUnsafe(256*1024),hash=createHash('sha256');
  for(let n;(n=fs.readSync(fd,buffer,0,buffer.length,null))>0;)hash.update(buffer.subarray(0,n));
  return hash.digest('hex');
 }finally{fs.closeSync(fd);}
}
const command=(bin,args)=>execFileSync(bin,args,{encoding:'utf8',maxBuffer:32*1024*1024});
export const masterVideoFlags=['--muted','--codec=h264','--crf=16','--pixel-format=yuv420p','--color-space=bt709','--image-format=png'];
const allowedPackages=new Set(['react','react/jsx-runtime','remotion','zod','@remotion/media','@remotion/shapes','@remotion/paths','@remotion/layout-utils','@remotion/transitions','@remotion/motion-blur','@remotion/noise']);
const codeFile=p=>/\.[cm]?[jt]sx?$/i.test(p);
function walk(root,rel){
 const abs=path.resolve(root,rel);
 if(!fs.existsSync(abs))return [];
 const st=fs.lstatSync(abs);
 if(st.isSymbolicLink())throw new Error('symbolic input is not cacheable: '+rel);
 if(!st.isDirectory()){
  if(!st.isFile())throw new Error('non-file cache input: '+rel);
  return [slash(rel)];
 }
 return fs.readdirSync(abs).sort().flatMap(n=>walk(root,path.join(rel,n)));
}

/** Fail closed for projects without a strict independent-scenes partition. */
export function sceneRenderKeys({root,slug,timeline,runtime}){
 if(!idOk(slug)||!runtime?.browserHash||!runtime?.ffmpegVersion||!runtime?.nodeVersion)
  throw new Error('canonical topic and exact local renderer identity are required');
 if(timeline?.fps!==60||!Array.isArray(timeline.scenes)||!timeline.scenes.length)throw new Error('cache needs an authored 60fps timeline');
 let cursor=0;
 const sceneIds=new Set();
 for(const s of timeline.scenes){
  if(!idOk(s?.id)||sceneIds.has(s.id)||s.from!==cursor||
    !Number.isSafeInteger(s.durationInFrames)||s.durationInFrames<1||!Number.isSafeInteger(cursor+s.durationInFrames))
    throw new Error('scene ranges must be unique, contiguous and in canonical order');
  sceneIds.add(s.id);
  cursor+=s.durationInFrames;
 }
 if(cursor!==timeline.totalFrames)throw new Error('scene ranges do not fill the timeline');
 const ts=require('typescript');
 const prefix='src/projects/'+slug+'/scenes/';
 const main='src/projects/'+slug+'/Main.tsx';
 const mainFile=path.join(root,main);
 // A custom wrapper can inspect sibling exports or change absolute-frame
 // drawing and cannot assert this particular Episode cache contract.
 if(!fs.existsSync(mainFile)||!isStandardMain(ts,mainFile,prefix,sceneIds))
  throw new Error('use the standard Episode main and one static scene import per ID');
 const input=[...walk(root,'src'),...walk(root,'public'),
  ...['package.json','package-lock.json','tsconfig.json','remotion.config.ts'].flatMap(x=>walk(root,x))];
 const owned=new Map([...sceneIds].map(id=>[id,[]]));
 const shared=[];
 const ownerOf=p=>{
  if(!p.startsWith(prefix))return undefined;
  const first=p.slice(prefix.length).split('/');
  const flat=first.length===1?(sceneSourceId(first[0])??sceneSourceId(first[0]+'.tsx')):undefined;
  return sceneIds.has(flat)?flat:(sceneIds.has(first[0])?first[0]:undefined);
 };
 for(const rel of input){
  const abs=path.join(root,rel);
  const owner=ownerOf(rel);
  if(rel.startsWith(prefix)&&!owner&&path.basename(rel)!=='.gitkeep')
   throw new Error('use a named scene entry or put each helper in its owning ID folder: '+rel);
  if(owner&&(!codeFile(rel)&&!/\.json$/i.test(rel)))throw new Error('scene assets belong in public and must be hashed as shared inputs: '+rel);
  if(codeFile(rel)&&rel.startsWith('src/')){
   const source=fs.readFileSync(abs,'utf8');
   if(owner&&/\b(?:Date|performance|fetch|XMLHttpRequest|Worker|localStorage|sessionStorage|setTimeout|setInterval|useEffect|useLayoutEffect|process|globalThis|window|document)\b|\bMath\s*\.\s*random\b|\bimport\s*\(|\brequire\s*\(/u.test(source))
    throw new Error('scene runtime input is not a deterministic local frame function: '+rel);
   for(const imp of ts.preProcessFile(source,true,true).importedFiles){
    const spec=imp.fileName;
    if(owner&&!spec.startsWith('.')&&!allowedPackages.has(spec))
     throw new Error('unsupported scene dependency: '+rel+' → '+spec);
    if(!spec.startsWith('.'))continue;
    const target=slash(path.relative(root,path.resolve(path.dirname(abs),spec)));
    if(owner&&!target.startsWith('src/'))throw new Error('scene dependency outside hashed source: '+spec);
    const other=ownerOf(target);
    if(other&&other!==owner&&rel!==main)throw new Error('scene boundary crossed by '+rel+' → '+spec);
   }
  }
  const pair=[rel,fileHash(abs)];
  if(owner)owned.get(owner).push(pair);
  else shared.push(pair);
 }
 if([...owned].some(([id,files])=>files.filter(([rel])=>sceneSourceId(rel.slice(prefix.length))===id).length!==1))
  throw new Error('each ID needs its own flat entry file accepted by the topic audit');
 const sharedKey=sha(JSON.stringify({version:1,flags:masterVideoFlags,runtime,timeline,shared}));
 return timeline.scenes.map(s=>({...s,key:sha(JSON.stringify([sharedKey,s.id,owned.get(s.id)]))}));
}

function isStandardMain(ts,file,prefix,sceneIds){
 const source=fs.readFileSync(file,'utf8');
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 if(ast.parseDiagnostics.length)return false;
 const relative='./'+prefix.split('/').slice(3).join('/');
 const byExport=new Map();
 const standardImports=new Set(['react','./data/timeline.json','../../lib/timeline','../../components/Episode']);
 const foundStandard=new Set();
 const vars=[];
 for(const stmt of ast.statements){
  if(ts.isImportDeclaration(stmt)&&!stmt.attributes&&ts.isStringLiteral(stmt.moduleSpecifier)){
   const spec=stmt.moduleSpecifier.text;
   if(standardImports.has(spec)){foundStandard.add(spec);continue;}
   const parts=spec.startsWith(relative)?spec.slice(relative.length).split('/'):[];
   const entryId=parts.length===1?sceneSourceId(parts[0]+'.tsx'):null;
   const binding=stmt.importClause?.namedBindings;
   if(!sceneIds.has(entryId)||!binding||!ts.isNamedImports(binding)||
     binding.elements.length!==1||stmt.importClause.name||
     byExport.has(binding.elements[0].name.text))return false;
   byExport.set(binding.elements[0].name.text,entryId);
  }else if(ts.isVariableStatement(stmt))vars.push(stmt);
  else return false;
 }
 if(foundStandard.size!==standardImports.size||vars.length!==4||byExport.size!==sceneIds.size)return false;
 const sceneMap=vars[1].declarationList.declarations[0];
 if(!sceneMap?.initializer||!ts.isObjectLiteralExpression(sceneMap.initializer))return false;
 const props=sceneMap.initializer.properties;
 if(props.length!==sceneIds.size)return false;
 for(const p of props)
  if(!ts.isPropertyAssignment(p)||(!ts.isStringLiteral(p.name)&&!ts.isIdentifier(p.name))||
    !ts.isIdentifier(p.initializer)||byExport.get(p.initializer.text)!==p.name.text)return false;
 if(new Set(props.map(p=>p.name.text)).size!==sceneIds.size)return false;
 const plain=node=>{const p=ts.createPrinter({removeComments:true});return p.printNode(ts.EmitHint.Unspecified,node,ast).replace(/\s+/g,'');};
 const slug=prefix.split('/')[2];
 const plainName=slug.split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join('');
 const name=/^\d/.test(plainName)?'Topic'+plainName:plainName;
 // Type-only casts and outer JSX parentheses preserve the same runtime tree.
 const timelineDecl=plain(vars[0]).replace('timelineJsonasunknownasTimeline;', 'timelineJsonasTimeline;');
 const mainDecl=plain(vars[3]).replace('=>(<Episode','=><Episode').replace('/>);','/>;');
 return timelineDecl===`exportconst${name}Timeline=timelineJsonasTimeline;`&&
  plain(sceneMap.name)==='SCENES'&&sceneMap.type&&plain(sceneMap.type)==='SceneMap'&&
  vars[1].declarationList.declarations.length===1&&
  plain(vars[2])===`exportconst${name}Selected=(only:string[])=>selectScenes(${name}Timeline,SCENES,only);`&&
  mainDecl===`exportconst${name}Main:React.FC<EpisodeProps>=(props)=><Episode{...props}timeline={${name}Timeline}scenes={SCENES}/>;`;
}

export function inspectCachedVideo(file,{frames,width=1080,height=1920}){
 const probe=JSON.parse(command('ffprobe',['-v','error','-show_frames','-show_streams','-show_entries',
  'stream=codec_name,codec_type,pix_fmt,width,height,color_space,r_frame_rate,avg_frame_rate,time_base:frame=media_type,best_effort_timestamp,key_frame',
  '-of','json',file]));
 const streams=probe.streams??[];
 const v=streams[0];
 if(streams.length!==1||v.codec_type!=='video'||v.codec_name!=='h264'||v.width!==width||v.height!==height||
  v.pix_fmt!=='yuv420p'||v.color_space!=='bt709'||v.r_frame_rate!=='60/1'||v.avg_frame_rate!=='60/1')
  throw new Error('cache video stream does not match the native master format');
 const [num,den]=v.time_base.split('/').map(Number);
 if(!num||!den||probe.frames?.length!==frames||probe.frames[0]?.key_frame!==1||
  probe.frames.some((frame,i)=>frame.media_type!=='video'||frame.best_effort_timestamp*num*60!==i*den))
  throw new Error('cache video is not an exact uninterrupted 60fps range');
 return v;
}

/** A full exact output is assembled atomically; cached video is never a QC receipt. */
export function renderSceneCache({root,slug,timeline,runtime,out,renderScene,report=()=>{},observeScene=()=>{},width=1080,height=1920}){
 const scenes=sceneRenderKeys({root,slug,timeline,runtime});
 const pathname=path.join(root,'.cache','scene-video-v1');
 fs.mkdirSync(pathname,{recursive:true});
 const tmp=fs.mkdtempSync(path.join(pathname,'job-'));
 const dest=path.resolve(root,out);
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 const joined=fs.mkdtempSync(path.join(path.dirname(dest),'.scene-join-'));
 const working=path.join(joined,'master.mp4');
 const stats={reused:0,rendered:0};
 try{
  for(const [idx,scene] of scenes.entries()){
   const {key,durationInFrames:frames}=scene;
   const entry=path.join(pathname,key+'.mp4'),metadata=path.join(pathname,key+'.json');
   const segment=path.join(tmp,String(idx)+'.mp4');
   let cached=false;
   try{
    const m=JSON.parse(fs.readFileSync(metadata,'utf8'));
    if(m.key!==key)throw new Error('stale cache key');
    // Link first, then hash the exact inode we will assemble (another
    // renderer can replace the entry atomically while this process runs).
    fs.linkSync(entry,segment);
    if(m.sha256!==fileHash(segment))throw new Error('stale or corrupt cache entry');
    inspectCachedVideo(segment,{frames,width,height});
    cached=true;
   }catch{fs.rmSync(segment,{force:true});}
   if(cached){stats.reused++;observeScene({id:scene.id,reused:true});report('reuse '+scene.id);continue;}
   report('render '+scene.id);
   renderScene(scene,segment);
   inspectCachedVideo(segment,{frames,width,height});
   const pending=path.join(tmp,key+'.json');
   fs.writeFileSync(pending,JSON.stringify({key,sha256:fileHash(segment)})+'\n');
   // Copies, rather than shared writable links, separate cache from the renderer.
   const staged=path.join(tmp,key+'.mp4');
   fs.copyFileSync(segment,staged);
   fs.renameSync(staged,entry);
   fs.renameSync(pending,metadata);
   stats.rendered++;
   observeScene({id:scene.id,reused:false});
  }
  const concat=path.join(tmp,'concat.txt');
  fs.writeFileSync(concat,'ffconcat version 1.0\n'+scenes.map((s,i)=>
   `file '${i}.mp4'\nduration ${(s.durationInFrames/60).toFixed(9)}\n`).join(''));
  command('ffmpeg',['-v','error','-xerror','-f','concat','-safe','1','-i',concat,'-map','0:v:0','-an','-c:v','copy',
   '-video_track_timescale','60000','-movflags','+faststart',working]);
  inspectCachedVideo(working,{frames:timeline.totalFrames,width,height});
  const recheck=sceneRenderKeys({root,slug,timeline,runtime});
  if(recheck.some((s,i)=>s.key!==scenes[i].key))throw new Error('render inputs changed during this run; retry without cached intermediates');
  fs.renameSync(working,dest);
  return stats;
 }finally{
  fs.rmSync(tmp,{recursive:true,force:true});fs.rmSync(joined,{recursive:true,force:true});
 }
}

export function localSceneRendererIdentity(browser){
 const resolved=fs.realpathSync(browser);
 const directory=path.dirname(resolved);
 const files=walk(directory,'.').map(rel=>[rel,fileHash(path.resolve(directory,rel))]);
 return {browserHash:sha(JSON.stringify(files)),nodeVersion:process.version,platform:process.platform,
  arch:process.arch,environment:Object.fromEntries(['LANG','LC_ALL','TZ','FONTCONFIG_FILE','FONTCONFIG_PATH'].map(k=>[k,process.env[k]??''])),
  ffmpegVersion:command('ffmpeg',['-version']),ffprobeVersion:command('ffprobe',['-version']),
  remotionVersion:require('@remotion/renderer/package.json').version};
}
