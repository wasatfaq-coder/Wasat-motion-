#!/usr/bin/env node
// Review selected draft SVG stills before rendering an MP4. No quality verdict.
import {createHash} from 'node:crypto';
import {mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {isAbsolute, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {findBrowser} from './lib/browser.mjs';

export const SCHEMA = 'wasat.anatomy-preproduction.v1';
const MAX_STILLS = 120;
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const arr = (value, label) => {if (!Array.isArray(value)) throw new TypeError(label+' must be an array'); return value;};
const good = (value, label) => {if (!value) throw new TypeError(label);};
const signature = a => a.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').trim();
const sameText = (a,b) => signature(a) === signature(b);
const hash = data => createHash('sha256').update(data).digest('hex');
const png = data => data.length >= 24 && data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
const frameNumber = n => Number.isSafeInteger(n) && n >= 0;
const roles = new Set(['key','full-actor','contact-before','contact-loaded','contact-result','detail','camera-before','camera-after']);
const h = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

function byId(values, label, predicate) {
  const found = new Map();
  for (const value of arr(values,label)) {
    good(id(value?.id) && !found.has(value.id) && predicate(value),label+' needs complete records with distinct IDs');
    found.set(value.id,value);
  }
  return found;
}

export function validatePreproductionManifest(manifest, comp) {
  good(manifest?.schema === SCHEMA && typeof manifest.composition === 'string' &&
    /^[A-Za-z0-9-]+$/.test(manifest.composition), 'expected a v1 manifest with a valid Remotion composition ID');
  good(text(manifest.title), 'manifest title is required');
  const scenes = arr(manifest.scenes,'scenes');
  good(scenes.length, 'manifest needs at least one scene');
  const sceneIds = new Set(), selected = [];
  let previousEnd = 0;
  if (comp) {
    good(comp.id === manifest.composition && frameNumber(comp.durationInFrames) &&
      Number.isFinite(comp.fps) && comp.fps > 0 && frameNumber(comp.width) && comp.width > 0 &&
      frameNumber(comp.height) && comp.height*9 === comp.width*16, 'selected composition must be timed and 9:16');
  }
  for (const scene of scenes) {
    good(id(scene?.id) && !sceneIds.has(scene.id) && frameNumber(scene.from) &&
      frameNumber(scene.durationInFrames) && scene.durationInFrames > 0 && scene.from >= previousEnd &&
      frameNumber(scene.from + scene.durationInFrames), 'scenes need unique, ordered, non-overlapping frame ranges');
    sceneIds.add(scene.id);
    const end = scene.from + scene.durationInFrames;
    const label = 'scene '+scene.id;
    good(!comp || end <= comp.durationInFrames,label+' runs beyond the composition');
    previousEnd = end;
    const actors = byId(scene.actors,label+' actors',a=>text(a.silhouette) && typeof a.contact === 'boolean' &&
      (a.contact ? text(a.contactWith) : a.contactWith === undefined));
    const signatures = [...actors.values()].map(a=>signature(a.silhouette));
    good(new Set(signatures).size===signatures.length,label+' needs individually distinguishable silhouette descriptions');
    const subjects = byId(scene.subjects,label+' subjects',s=>Array.isArray(s.details) && s.details.length >= 2);
    const zooms = byId(scene.zooms,label+' zooms',z=>text(z.reveals));
    const details = new Map([...subjects].map(([key,s])=>{
      const records = byId(s.details,label+' details of '+key,d=>text(d.feature) && signature(d.feature));
      good(new Set([...records.values()].map(d=>signature(d.feature))).size===records.size,
        label+' needs distinct construction/working details for '+key+'; do not rename a repeated feature');
      return [key,records];
    }));
    const witnessed = new Map();
    const seenFrames = new Set();
    for (const pick of arr(scene.frames,label+' frames')) {
      good(frameNumber(pick?.frame) && pick.frame >= scene.from && pick.frame < end &&
        !seenFrames.has(pick.frame),label+' needs distinct absolute frames inside the scene');
      seenFrames.add(pick.frame);
      const checks = arr(pick.checks,label+' frame checks');
      good(checks.length,label+' frame needs a stated review purpose');
      for (const check of checks) {
        const {kind, target, detail, inspect} = check ?? {};
        good(roles.has(kind) && text(inspect),label+' frame check needs a supported kind and review instruction');
        if (kind === 'key') {
          good(target === undefined && detail === undefined,label+' key check uses only inspect');
        } else if (kind === 'full-actor' || kind.startsWith('contact-')) {
          good(actors.has(target) && detail === undefined &&
            (!kind.startsWith('contact-') || actors.get(target).contact),label+' actor check must name a declared actor/contact');
        } else if (kind === 'detail') {
          good(details.get(target)?.has(detail),label+' detail check must name a declared subject and detail');
        } else {
          good(zooms.has(target) && detail === undefined,label+' camera check must name a declared zoom');
        }
        const key = [kind,target,detail].join(':');
        good(kind==='key' || !witnessed.has(key),label+' repeats review purpose '+key);
        witnessed.set(key,{frame:pick.frame,inspect});
      }
      selected.push({scene:scene.id,frame:pick.frame,checks});
      good(selected.length <= MAX_STILLS,`choose no more than ${MAX_STILLS} targeted stills; use the separate animatic for motion`);
    }
    const witness = (kind,target='',detail='') => witnessed.get([kind,target,detail].join(':'));
    good(witness('key'),label+' needs a key composition frame');
    for (const [actor,a] of actors) {
      good(witness('full-actor',actor),label+' needs the full silhouette of '+actor);
      if (a.contact) {
        const before = witness('contact-before',actor), loaded = witness('contact-loaded',actor), result = witness('contact-result',actor);
        good(before && loaded && result && before.frame < loaded.frame && loaded.frame < result.frame,label+' needs ordered approach, actual loaded contact and result for '+actor);
      }
    }
    for (const [subject, records] of details) {
      for (const detail of records.keys()) good(witness('detail',subject,detail),label+' needs a frame for '+subject+'/'+detail);
    }
    for (const zoom of zooms.keys()) {
      const before = witness('camera-before',zoom), after = witness('camera-after',zoom);
      good(before && after && before.frame < after.frame && !sameText(before.inspect,after.inspect),
        label+' needs before/after frames for '+zoom+' and what the closer shot reveals');
    }
  }
  return selected.sort((a,b)=>a.frame-b.frame);
}

export function buildPreproductionPage(manifest,report) {
  const metadata = new Map(manifest.scenes.map(s=>[s.id,s]));
  const reviewLabel = check => [check.kind,check.target,check.detail].filter(Boolean).join(' / ');
  const card = row => `<article><h3>Кадр ${row.frame} · ${row.timeSeconds.toFixed(2)} с</h3>
<a href="${h(row.native.file)}" title="Открыть PNG в размере композиции"><img loading="lazy" src="${h(row.phone.file)}" width="360" height="640" alt="${h('Кадр '+row.frame)}"></a>
<p><a href="${h(row.native.file)}">Оригинальный размер</a> · <a href="${h(row.phone.file)}">360×640</a></p>
<ul>${row.checks.map(check=>`<li><strong>${h(reviewLabel(check))}:</strong> ${h(check.inspect)}</li>`).join('')}</ul></article>`;
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(manifest.title)} | Предпродакшн-лист</title><style>
body{background:#121820;color:#eee;font:16px/1.45 system-ui;margin:clamp(12px,4vw,36px)}a{color:#abd9ff}li{margin:0 0 .4rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),360px));gap:20px}article{background:#1b2532;padding:12px;border-radius:8px}article h3{margin:0 0 .45rem}img{display:block;width:100%;height:auto;background:black}section{border-top:1px solid #596877;margin:32px 0}
</style><main><h1>${h(manifest.title)}</h1><p>Предпродакшн · ${h(report.composition.id)} · ${report.frames.length} выбранных стоп-кадров.</p>
<p>Статус: ждёт ручной проверки. Сравните силуэты, хват и конструктивные детали, открыв PNG 360×640 в масштабе 1:1. По картинкам нельзя подтвердить непрерывность движения, положение руки между кадрами или то, что зритель понял объяснение.</p>
${[...metadata].map(([id,s])=>`<section><h2>${h(id)}</h2>
${s.actors.length?`<p><b>Силуэты:</b> ${s.actors.map(x=>h(x.id+': '+x.silhouette+(x.contact?' · контакт: '+x.contactWith:''))).join(' · ')}</p>`:''}
${s.subjects.length?`<p><b>Детали:</b> ${s.subjects.map(x=>h(x.id+': '+x.details.map(d=>d.feature).join(', '))).join(' · ')}</p>`:''}
${s.zooms.length?`<p><b>Приближение открывает:</b> ${s.zooms.map(z=>h(z.id+': '+z.reveals)).join(' · ')}</p>`:''}
<div class="grid">${report.frames.filter(x=>x.scene===id).map(card).join('')}</div></section>`).join('')}
<p><a href="report.json">JSON: кадры, наблюдения ещё не заполнены</a></p></main></html>\n`;
}

async function receipt(file, dir, width, height) {
  const bytes = await readFile(join(dir,file));
  good(png(bytes) && bytes.readUInt32BE(16)===width && bytes.readUInt32BE(20)===height,
    'unexpected PNG dimensions: '+file);
  return {file,width,height,sha256:hash(bytes)};
}

const HELP = 'Usage: node scripts/review-anatomy-preproduction.mjs --manifest FILE [--entry src/index.ts] (--out NEW_DIR | --validate)';
async function main(args) {
  if (args.length === 1 && args[0] === '--help') {console.log(HELP);return;}
  const options = {};
  for (let i=0;i<args.length;i++) {
    const key=args[i];
    good(['--manifest','--entry','--out','--validate'].includes(key) && !(key in options),HELP);
    if (key === '--validate') options[key]=true;
    else {
      good(args[i+1] && !args[i+1].startsWith('--'),HELP);
      options[key]=args[++i];
    }
  }
  good(options['--manifest'] && !!options['--out'] !== !!options['--validate'],HELP);
  const bytes = await readFile(options['--manifest']);
  const manifest = JSON.parse(bytes.toString('utf8'));
  const selected = validatePreproductionManifest(manifest);
  if (options['--validate']) {
    console.log(`Manifest valid: ${manifest.scenes.length} scenes, ${selected.length} selected stills. Composition bounds not checked without rendering.`);
    return;
  }
  const cwd = process.cwd();
  const entry = resolve(cwd,options['--entry']??'src/index.ts');
  const entryRel = relative(cwd,entry);
  good(entryRel && !entryRel.startsWith('..') && !isAbsolute(entryRel),'entry must be local to this checkout');
  const dir = resolve(options['--out']);
  await mkdir(dir);
  const [{bundle},{openBrowser,renderStill,selectComposition}] = await Promise.all([
    import('@remotion/bundler'),import('@remotion/renderer'),
  ]).catch(async error=>{await rm(dir,{recursive:true,force:true});throw error;});
  let browser,serveUrl;
  try {
    serveUrl = await bundle({entryPoint:entry,onProgress:()=>{}});
    browser = await openBrowser('chrome',{browserExecutable:process.env.REMOTION_BROWSER_EXECUTABLE || findBrowser()});
    const comp = await selectComposition({serveUrl,id:manifest.composition,puppeteerInstance:browser});
    validatePreproductionManifest(manifest,comp);
    await mkdir(join(dir,'stills'));
    const overview = {
      schema:'wasat.anatomy-preproduction-report.v1', status:'awaiting-manual-review',
      coverage:'selected-stills-only', manifestSha256:hash(bytes),
      composition:{id:comp.id,fps:comp.fps,width:comp.width,height:comp.height,durationInFrames:comp.durationInFrames},
      frames:[],
    };
    for (const pick of selected) {
      const name = `stills/${pick.scene}--f${pick.frame}`;
      const native=name+'--native.png',phone=name+'--phone.png';
      const still=(file,scale)=>renderStill({composition:comp,serveUrl,output:join(dir,file),frame:pick.frame,
        scale,imageFormat:'png',puppeteerInstance:browser,logLevel:'error'});
      await still(native,1);
      await still(phone,360/comp.width);
      overview.frames.push({...pick,timeSeconds:pick.frame/comp.fps,observation:null,
        native:await receipt(native,dir,comp.width,comp.height),phone:await receipt(phone,dir,360,640)});
    }
    await writeFile(join(dir,'report.json'),JSON.stringify(overview,null,2)+'\n');
    await writeFile(join(dir,'index.html'),buildPreproductionPage(manifest,overview));
    console.log(`${selected.length} selected stills; open ${join(dir,'index.html')} for manual review.`);
  } catch (error) {
    await rm(dir,{recursive:true,force:true});
    throw error;
  } finally {
    try {await browser?.close({silent:true});}
    finally {if (serveUrl) await rm(serveUrl,{recursive:true,force:true});}
  }
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
}
