// The one place that finds a pre-installed browser for Remotion stills.
// Discovery never downloads a browser or treats a found binary as proof of a render.
import fs from 'node:fs';
import path from 'node:path';

const executable = file => {
  if (!file) return false;
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch { return false; }
};
const dirs = base => {
  try {
    return fs.readdirSync(base).filter(n => {
      try { return fs.statSync(path.join(base,n)).isDirectory(); } catch { return false; }
    }).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));
  } catch { return []; }
};

// Keep the explicit browser, normal Playwright installations, then the pinned
// Remotion package's local cache. Dot may have only the last of these available.
export const findBrowser = ({env=process.env,cwd=process.cwd(),platform=process.platform,arch=process.arch,systemRoots=['/opt/pw-browsers','/ms-playwright']}={}) => {
  for (const file of [env.WASAT_CHROME,env.REMOTION_BROWSER_EXECUTABLE]) {
    if (file) return path.resolve(cwd,file); // let callers fail on an invalid explicit selection
  }
  const roots = [env.PLAYWRIGHT_BROWSERS_PATH,...systemRoots].filter(Boolean);
  for (const base of new Set(roots)) {
    for (const d of dirs(base).filter(n=>n.startsWith('chromium_headless_shell'))) {
      for (const sub of dirs(path.join(base,d)).filter(n=>n.startsWith('chrome-'))) {
        for (const name of ['chrome-headless-shell','headless_shell','chrome-headless-shell.exe']) {
          const candidate=path.join(base,d,sub,name);
          if(executable(candidate))return candidate;
        }
      }
    }
  }
  const nativePlatform=platform==='linux'?(arch==='arm64'?'linux-arm64':'linux64'):
    platform==='darwin'?(arch==='arm64'?'mac-arm64':'mac-x64'):
      platform==='win32'?'win64':null;
  if(nativePlatform){
    const base=path.join(cwd,'node_modules','.remotion','chrome-headless-shell');
    for(const version of dirs(base)){
      const folder=path.join(base,version,nativePlatform,'chrome-headless-shell-'+nativePlatform);
      for(const name of ['headless_shell',platform==='win32'?'chrome-headless-shell.exe':'chrome-headless-shell']){
        const candidate=path.join(folder,name);
        if(executable(candidate))return candidate;
      }
    }
  }
  const names = platform === 'win32' ? ['chrome.exe','chromium.exe'] :
    ['google-chrome','google-chrome-stable','chromium','chromium-browser','chrome-headless-shell'];
  for (const dir of (env.PATH ?? '').split(path.delimiter).filter(Boolean)) {
    for (const name of names) {
      const file = path.resolve(cwd,dir,name);
      if (executable(file)) return file;
    }
  }
  return null;
};
