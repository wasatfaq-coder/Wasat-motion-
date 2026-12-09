#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import os from 'node:os';

const checkTool=(cmd)=>spawnSync(cmd,['-version'],{stdio:'ignore',timeout:5000}).status===0;
const require=createRequire(import.meta.url);
let dependencies=false;
try{require.resolve('remotion');require.resolve('tsx');dependencies=true;}catch{}
const ffmpeg=checkTool('ffmpeg'),ffprobe=checkTool('ffprobe');
let localServerProbe=true;
try{os.networkInterfaces();}catch{localServerProbe=false;}
const provider=process.env.WASAT_AGENT_PROVIDER??'host';
const claude=provider==='claude'?spawnSync('claude',['--version'],{stdio:'ignore',timeout:5000}).status===0:null;
console.log(JSON.stringify({node:process.version,dependencies,ffmpeg,ffprobe,localServerProbe,provider,claude,
 authoringReady:dependencies&&(provider==='host'||claude===true),
 renderPreflight:dependencies&&localServerProbe?'browser-and-render-still-unverified':'blocked-in-this-environment',
 mediaReviewPreflight:ffmpeg&&ffprobe?'requires-actual-mp4-and-separate-reviewer':'media-tools-missing',
 releaseApproval:false},null,2));
