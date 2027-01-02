// Register at spawn time so child closure cannot be missed, even on startup failure.
// Wait for the actual close event (including pipes), not merely delivery of SIGTERM.
export function createBrowserShutdown(child,{requestClose,graceMs=5000,termMs=5000,killMs=5000}={}){
 let closed=false,shutdown;
 const done=new Promise(resolve=>child.once('close',()=>{closed=true;resolve(true);}));
 const wait=async(ms)=>{
  if(closed)return true;
  let timer;
  try{return await Promise.race([done,new Promise(resolve=>{timer=setTimeout(()=>resolve(false),ms);})]);}
  finally{clearTimeout(timer);}
 };
 const signal=name=>{if(child.exitCode===null&&child.signalCode===null)child.kill(name);};
 return ()=>shutdown??=(async()=>{
  if(closed)return;
  if(requestClose){
   // CDP is allowed to disconnect instead of acknowledging Browser.close.
   // The child close event, not the CDP response, decides success.
   void Promise.resolve().then(requestClose).catch(()=>{});
   if(await wait(graceMs))return;
  }
  signal('SIGTERM');
  if(await wait(termMs))return;
  signal('SIGKILL');
  if(!await wait(killMs))throw Error('Chromium subprocess did not close; cannot safely remove its profile');
 })();
}
