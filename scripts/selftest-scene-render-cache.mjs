import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {inspectCachedVideo,localSceneRendererIdentity,masterVideoFlags,renderSceneCache,sceneRenderKeys} from './lib/scene-render-cache.mjs';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-render-cache-test-'));
const repo=process.cwd();
const slug='cached-demo';
const leaf='src/projects/'+slug+'/';
const timeline={fps:60,totalFrames:25,scenes:[{id:'first',from:0,durationInFrames:11},{id:'second',from:11,durationInFrames:14}]};
const browser=process.env.WASAT_CACHE_TEST_BROWSER;
const runtime=browser?localSceneRendererIdentity(browser):{browserHash:'fixture',nodeVersion:process.version,ffmpegVersion:'fixture'};
const opts={root,slug,timeline,runtime};
const put=(rel,body)=>{fs.mkdirSync(path.dirname(path.join(root,rel)),{recursive:true});fs.writeFileSync(path.join(root,rel),body);};
const main=`import React from 'react';
import timelineJson from './data/timeline.json';
import {Timeline} from '../../lib/timeline';
import {Episode, EpisodeProps, SceneMap, selectScenes} from '../../components/Episode';
import {First} from './scenes/Scene-first';
import {Second} from './scenes/Scene-second';
export const CachedDemoTimeline = timelineJson as Timeline;
const SCENES: SceneMap = {first:First, second:Second};
export const CachedDemoSelected = (only: string[]) => selectScenes(CachedDemoTimeline,SCENES,only);
export const CachedDemoMain: React.FC<EpisodeProps> = (props) => <Episode {...props} timeline={CachedDemoTimeline} scenes={SCENES} />;`;
const first=`export const First = () => <div style={{width:'100%',height:'100%',background:'#7b4232'}}/>;\n`;
const second=`export const Second = () => <div style={{width:'100%',height:'100%',background:'#40536a'}}/>;\n`;
const width=64,height=64;
const invoke=(program,args)=>execFileSync(program,args,{cwd:root,stdio:'pipe'});
let renderCalls=[];
const renderScene=(s,dest)=>{
 renderCalls.push(s.id);
 if(browser){
  invoke(path.join(repo,'node_modules/.bin/remotion'),['render','src/index.ts','CachedDemoMain',dest,
   ...masterVideoFlags,`--browser-executable=${browser}`,`--frames=${s.from}-${s.from+s.durationInFrames-1}`,
   '--concurrency=1','--log=error']);
 }else{
  invoke('ffmpeg',['-v','error','-f','lavfi','-i',`color=c=${s.id==='first'?'red':'blue'}:size=${width}x${height}:rate=60`,
   '-frames:v',String(s.durationInFrames),'-c:v','libx264','-pix_fmt','yuv420p','-colorspace','bt709','-an',dest]);
 }
};
function frameDigests(filename){
 return invoke('ffmpeg',['-v','error','-i',filename,'-f','framemd5','-']).toString().split('\n').filter(l=>/^\d/.test(l))
  .map(l=>l.split(',').at(-1).trim());
}
let observedScenes=[];
const run=()=>{renderCalls=[];observedScenes=[];return renderSceneCache({...opts,renderScene,out:'out/full.mp4',width,height,observeScene:s=>observedScenes.push(s)});};
try{
 put('package.json','{"private":true}');
 put('package-lock.json','{}');
 put('tsconfig.json','{"compilerOptions":{"jsx":"react-jsx"}}');
 put(leaf+'data/timeline.json',JSON.stringify(timeline));
 put(leaf+'Main.tsx',main);
 put(leaf+'scenes/Scene-first.tsx',first);
 put(leaf+'scenes/Scene-second.tsx',second);
 put('src/lib/timeline.ts','export type Timeline = {fps:number; totalFrames:number; scenes:{id:string;from:number;durationInFrames:number}[]};\n');
 put('src/components/Episode.tsx',`import React from 'react';
 import {AbsoluteFill,Sequence} from 'remotion';
 import type {Timeline} from '../lib/timeline';
 export type EpisodeProps={onlyScenes:string[]};
 export type SceneMap=Record<string, React.FC>;
 export const selectScenes=(t:Timeline,scenes:SceneMap,only:string[])=>t.scenes.filter(s=>scenes[s.id]&&(!only.length||only.includes(s.id)));
 export const Episode=({timeline,scenes,onlyScenes}:EpisodeProps&{timeline:Timeline;scenes:SceneMap})=><AbsoluteFill>
 {selectScenes(timeline,scenes,onlyScenes).map(s=>{const C=scenes[s.id];return <Sequence key={s.id} from={s.from} durationInFrames={s.durationInFrames}><C/></Sequence>})}</AbsoluteFill>;`);
 put('src/index.ts',`import {registerRoot} from 'remotion';import {Root} from './Root';registerRoot(Root);`);
 put('src/Root.tsx',`import React from 'react';import {Composition} from 'remotion';
 import {CachedDemoMain} from './projects/cached-demo/Main';
 export const Root=()=> <Composition id="CachedDemoMain" component={CachedDemoMain} width={64} height={64} durationInFrames={25} fps={60} defaultProps={{onlyScenes:[]}}/>;`);
 if(browser)fs.symlinkSync(path.join(repo,'node_modules'),path.join(root,'node_modules'),'dir');
 const before=sceneRenderKeys(opts).map(s=>s.key);
 put(leaf+'Main.tsx',main.replace('as Timeline;', 'as unknown as Timeline;').replace('=> <Episode', '=> (<Episode').replace('/>;', '/>);'));
 assert.equal(sceneRenderKeys(opts).length,2);
 put(leaf+'Main.tsx',main);
 assert.equal(before.length,2);
 put(leaf+'scenes/first/settings.json','{}');
 const ownedEdit=sceneRenderKeys(opts).map(s=>s.key);
 assert.notEqual(ownedEdit[0],before[0]);assert.equal(ownedEdit[1],before[1]);
 fs.unlinkSync(path.join(root,leaf+'scenes/first/settings.json'));
 assert.deepEqual(run(),{reused:0,rendered:2});
 assert.deepEqual(renderCalls,['first','second']);
 const original=frameDigests('out/full.mp4');
 assert.equal(original.length,25);
 assert.notEqual(original[10],original[11],'scene boundary keeps both frames');
 assert.deepEqual(run(),{reused:2,rendered:0});
 assert.equal(renderCalls.length,0);
 assert.deepEqual(frameDigests('out/full.mp4'),original);
 put(leaf+'scenes/Scene-second.tsx',second.replace('#40536a','#294638'));
 const changed=sceneRenderKeys(opts).map(s=>s.key);
 const retimed={...timeline,scenes:[{...timeline.scenes[0],durationInFrames:12},{...timeline.scenes[1],from:12,durationInFrames:13}]};
 assert.ok(sceneRenderKeys({...opts,timeline:retimed}).every((s,i)=>s.key!==changed[i]));
 assert.ok(sceneRenderKeys({...opts,runtime:{...runtime,browserHash:'another browser'}}).every((s,i)=>s.key!==changed[i]));
 assert.equal(changed[0],before[0]);assert.notEqual(changed[1],before[1]);
 assert.deepEqual(run(),{reused:1,rendered:1});
 assert.deepEqual(renderCalls,['second']);
 assert.deepEqual(observedScenes,[{id:'first',reused:true},{id:'second',reused:false}]);
 const revised=frameDigests('out/full.mp4');
 assert.deepEqual(revised.slice(0,11),original.slice(0,11));
 if(browser)assert.notEqual(revised[24],original[24],'the edited real scene appears in the full assembled file');
 fs.writeFileSync(path.join(root,'.cache/scene-video-v1',before[0]+'.mp4'),'corrupt');
 assert.deepEqual(run(),{reused:1,rendered:1});
 assert.deepEqual(renderCalls,['first']);
 put('public/shared.txt','changed shared asset');
 assert.deepEqual(run(),{reused:0,rendered:2});
 assert.doesNotThrow(()=>inspectCachedVideo(path.join(root,'out/full.mp4'),{frames:25,width,height}));
 assert.throws(()=>sceneRenderKeys({...opts,timeline:{...timeline,scenes:[timeline.scenes[0],{...timeline.scenes[1],from:10}]}}),/contiguous/);
 put(leaf+'scenes/Scene-second.tsx',second+"import {First} from './Scene-first';\n");
 assert.throws(()=>sceneRenderKeys(opts),/boundary crossed/);
 put(leaf+'scenes/Scene-second.tsx',second+'const nonDeterministic=Date.now();\n');
 assert.throws(()=>sceneRenderKeys(opts),/not a deterministic/);
 put(leaf+'scenes/Scene-second.tsx',second);
 put(leaf+'Main.tsx',main.replace('timeline={CachedDemoTimeline}','timeline={CachedDemoTimeline} hideCaptions'));
 assert.throws(()=>sceneRenderKeys(opts),/standard Episode/);
 console.log(`Scene render cache: ${browser?'real Remotion/Chromium plus FFmpeg':'real FFmpeg'}; exact 25-frame join, cold/warm reuse, one-scene invalidation, shared invalidation, corruption recovery and unsafe input rejection passed.`);
}finally{fs.rmSync(root,{recursive:true,force:true});}
