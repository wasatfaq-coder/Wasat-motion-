import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkSmokeMedia} from './doctor-wasat.mjs';
import {findBrowser} from './lib/browser.mjs';

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-doctor-test-'));
const doctor=fileURLToPath(new URL('./doctor-wasat.mjs',import.meta.url));
const call=args=>spawnSync(process.execPath,[doctor,...args],{encoding:'utf8',timeout:120_000});
const render=(name,src,n)=>{
 const file=path.join(tmp,name+'.mp4');
 execFileSync('ffmpeg',['-hide_banner','-v','error','-y','-f','lavfi','-i',src,
  '-frames:v',String(n),'-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-an',file],{timeout:10000});
 return file;
};
try{
 // Synthetic discovery fixtures: no fake render and no provider download.
 const browserRoot=path.join(tmp,'node_modules','.remotion','chrome-headless-shell');
 const mock=path.join(browserRoot,'158.0.0','linux64','chrome-headless-shell-linux64','chrome-headless-shell');
 fs.mkdirSync(path.dirname(mock),{recursive:true});fs.writeFileSync(mock,'fixture, not a browser',{mode:0o755});
 assert.equal(findBrowser({env:{WASAT_CHROME:mock},cwd:tmp,platform:'linux',arch:'x64'}),mock);
 assert.equal(findBrowser({env:{WASAT_CHROME:'missing'},cwd:tmp,platform:'linux',arch:'x64'}),path.join(tmp,'missing'));
 assert.equal(findBrowser({env:{},cwd:tmp,platform:'linux',arch:'x64',systemRoots:[]}),mock);
 assert.equal(findBrowser({env:{},cwd:tmp,platform:'linux',arch:'arm64',systemRoots:[]}),null);
 // Explicit Playwright directories take precedence; include a dangling entry and
 // an executable in the lower-numbered directory to guard first-entry selection.
 const playwright=path.join(tmp,'playwright'), pw=path.join(playwright,'chromium_headless_shell-123','chrome-linux','chrome-headless-shell');
 fs.mkdirSync(path.dirname(pw),{recursive:true});fs.writeFileSync(pw,'fixture',{mode:0o755});
 fs.mkdirSync(path.join(playwright,'chromium_headless_shell-999'),{recursive:true});
 assert.equal(findBrowser({env:{PLAYWRIGHT_BROWSERS_PATH:playwright},cwd:tmp,platform:'linux',arch:'x64'}),pw);
 const before=call([]);
 assert.equal(before.status,0,before.stderr);
 const pre=JSON.parse(before.stdout);
 assert.equal(pre.releaseApproval,false);
 assert.equal(pre.renderSmoke,undefined);
 const badArg=call(['--browser','anything']);
 assert.equal(badArg.status,2,badArg.stderr);
 assert.equal(JSON.parse(badArg.stdout).renderSmoke.phase,'arguments');
 const missing=call(['--smoke','--browser',path.join(tmp,'not-a-browser')]);
 assert.equal(missing.status,1,missing.stderr);
 const bad=JSON.parse(missing.stdout);
 assert.equal(bad.renderSmoke.status,'blocked');
 assert.equal(bad.renderSmoke.phase,'browser');
 assert.equal(bad.releaseApproval,false);
 const moving='testsrc2=s=180x320:r=60';
 assert.equal(checkSmokeMedia(render('moving',moving,6)).decodedFrames,6);
 assert.throws(()=>checkSmokeMedia(render('short',moving,5)),/six H.264 frames/);
 assert.throws(()=>checkSmokeMedia(render('static','color=c=red:s=180x320:r=60',6)),/six distinct pictures/);
 const chromium=process.env.WASAT_DOCTOR_TEST_BROWSER;
 if(chromium){
  const live=call(['--smoke','--browser',chromium]);
  assert.equal(live.status,0,live.stdout+'\n'+live.stderr);
  const proof=JSON.parse(live.stdout);
  assert.equal(proof.renderSmoke.status,'passed');
  assert.equal(proof.renderSmoke.media.decodedFrames,6);
  assert.equal(proof.releaseApproval,false);
 }
 console.log('Doctor: default diagnosis, explicit blocked state and real FFmpeg shape/decode checks passed.'+
  (chromium?' Actual Remotion Chromium smoke passed.':' Live Chromium not run in this fixture.'));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
