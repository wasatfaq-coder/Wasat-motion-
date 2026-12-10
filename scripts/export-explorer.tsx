import React from 'react';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {renderToStaticMarkup} from 'react-dom/server';
import {ExplorerPage} from '../src/explorer/Explorer';
import {gpuExplorer} from '../src/explorer/GpuExplorer';

const examples = new Map([['gpu',gpuExplorer]]);

async function main() {
  const [topic, out, ...rest] = process.argv.slice(2);
  const build = examples.get(topic);
  if (!build || rest.length || (out && !out.endsWith('.html'))) {
    console.error('Usage: npm run export:explorer -- '+[...examples.keys()].join('|')+' [output.html]');
    process.exitCode = 1;
    return;
  }
  const destination = resolve(out ?? 'out/explorer/'+topic+'.html');
  const script = await readFile(resolve(__dirname,'../src/explorer/client.mjs'),'utf8');
  const doc = '<!doctype html>\n'+renderToStaticMarkup(<ExplorerPage model={build()} script={script}/>);
  await mkdir(dirname(destination),{recursive:true});
  await writeFile(destination,doc);
  console.log(destination);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
