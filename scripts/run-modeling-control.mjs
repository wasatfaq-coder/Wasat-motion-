import path from 'node:path';
import {renderControl} from './render-modeling-control.mjs';
import {verifyControlMedia} from './verify-modeling-control-media.mjs';
try{
 const args=process.argv.slice(2),take=name=>{const i=args.indexOf(name);return i<0?undefined:args[i+1];};
 const out=take('--out'),model=take('--model');
 if(!out)throw Error('usage: npm run model:control -- --out NEW_DIR [--browser PATH] [--model VERIFIED_DIR]');
 await renderControl(out,{full:true,browserPath:take('--browser'),modelPath:model});
 await verifyControlMedia(path.resolve(out),model?path.resolve(model):undefined);
 console.log('Full control technical proof complete; independent artistic review still required.');
}catch(error){console.error(error.stack);process.exitCode=1;}
