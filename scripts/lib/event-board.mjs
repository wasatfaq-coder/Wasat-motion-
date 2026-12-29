import {execFileSync} from 'node:child_process';
import {partitionEvents} from './event-partitions.mjs';
import {scaleBoxToPhone} from './anatomy-directing-audit.mjs';
import {windowsFromTimeline, GRAPHICS_BAND_360} from './anatomy-qa-extended.mjs';
import {normalizeSpeechWord as norm, speechWords} from './speech-tokens.mjs';

// build-timeline.mjs authors frame counts using the fixed 60 fps production clock.
// A different fps could preserve frame counts but silently change author-approved duration.
const PRODUCTION_FPS = 60;

// Compare against the authored inventory, not just whatever survived the build.
export function checkInventory(timeline, script) {
  if (timeline.fps !== PRODUCTION_FPS || (script.fps != null && script.fps !== timeline.fps))
    throw Error('Timeline frame rate differs from authored production clock');
  if (
    !script.scenes?.length ||
    timeline.scenes.length !== script.scenes.length ||
    !['silent', 'voiced'].includes(timeline.audioMode) ||
    (script.audioMode ?? 'voiced') !== timeline.audioMode
  )
    throw Error('Incomplete script coverage or conflicting audio mode');
  for (const [i, s] of timeline.scenes.entries()) {
    const src = script.scenes[i];
    const voiced = (src.audioMode ?? timeline.audioMode) === 'voiced';
    if (!voiced && (!Number.isSafeInteger(src.durationInFrames) || src.durationInFrames <= 0 ||
      s.durationInFrames !== src.durationInFrames))
      throw Error('Missing or changed authored silent duration: ' + s.id);
    const pages = src.fragments.filter((f) => speechWords(f.display).length);
    if (
      src.id !== s.id ||
      Boolean(s.audio) !== voiced ||
      s.beats.length !== src.beats.length ||
      s.beats.some(
        (b, j) =>
          b.id !== src.beats[j].id ||
          (voiced ? norm(b.word) !== norm(src.beats[j].word) : b.frame !== src.beats[j].frame),
      )
    )
      throw Error('Missing or changed event: ' + s.id);
    if (
      !pages.length ||
      pages.length !== s.pages.length ||
      pages.some((p, j) => {
        const actual = s.pages[j];
        return (
          p.display !== actual.text ||
          speechWords(p.display).join(' ') !== actual.words.map((w) => w.text).join(' ') ||
          (!voiced &&
            (p.startFrame !== actual.startFrame ||
              actual.endFrame !== (pages[j + 1]?.startFrame ?? s.durationInFrames)))
        );
      })
    )
      throw Error('Missing or changed caption: ' + s.id);
  }
}

// One named event per scene in the production plan. Smaller cues, captions,
// sounds and handoffs stay on the same local clock as the rendered artwork.
function compilePartitionBoard(timeline, plan, refs) {
  const {fps, scenes, totalFrames} = timeline;
  if (
    !Number.isInteger(fps) ||
    fps <= 0 ||
    fps !== plan.fps ||
    !scenes?.length ||
    scenes.length !== plan.beats?.length ||
    new Set(scenes.map((s) => s.id)).size !== scenes.length
  )
    throw Error('Incomplete scene plan or different frame rates');
  const regions = {},
    probes = new Set(),
    actions = [];
  let cursor = 0;
  const cards = scenes.map((scene, i) => {
    const {id, from, durationInFrames: duration} = scene;
    const b = plan.beats[i],
      end = from + duration;
    const fail = (reason) => {
      throw Error(id + ': ' + reason);
    };
    if (
      !id ||
      id !== b.id ||
      from !== cursor ||
      !Number.isSafeInteger(duration) ||
      duration < 4 ||
      Math.round(b.startSeconds * fps) !== from ||
      Math.round(b.endSeconds * fps) !== end
    )
      fail('plan/timeline mismatch');
    cursor = end;
    if (!b.action || !b.result || !b.anchor || !refs[id]?.ref || !scene.beats?.length)
      fail('missing event, anchor or reference');
    const witness =
      b.witnesses?.find((w) => w.part === b.actionPart) ?? (b.witnesses?.length === 1 ? b.witnesses[0] : null);
    if (!witness?.part || (b.actionPart && b.actionPart !== witness.part)) fail('choose a named action witness');
    const dims = {sourceWidth: plan.width, sourceHeight: plan.height};
    const box = scaleBoxToPhone(b.actionBox ?? witness.box, dims);
    const witnessBox = scaleBoxToPhone(witness.box, dims);
    // Reject a detached ROI or whole-screen motion proxy. A small margin accommodates
    // registration and rounding around the moving witness; it does not prove semantics.
    const overlap = Math.max(0, Math.min(box[2], witnessBox[2]) - Math.max(box[0], witnessBox[0])) *
      Math.max(0, Math.min(box[3], witnessBox[3]) - Math.max(box[1], witnessBox[1]));
    const area = (box[2] - box[0]) * (box[3] - box[1]);
    if (overlap / area < 0.9) fail('action region is detached from named witness');
    if (box.some((v, k) => (k < 2 ? v < GRAPHICS_BAND_360[k] : v > GRAPHICS_BAND_360[k])))
      fail('action outside graphics band');
    regions[id] = box;
    const frames = [...(b.frames ?? []), b.holdFrame];
    if (
      frames.length !== 4 ||
      frames.some((f, j) => !Number.isSafeInteger(f) || f < from || f >= end || (j && f <= frames[j - 1]))
    )
      fail('invalid before/action/result/hold frames');
    frames.forEach((f) => probes.add(f));
    const seen = new Set();
    const cues = scene.beats.map((beat) => {
      if (
        !beat.id ||
        seen.has(beat.id) ||
        !Number.isSafeInteger(beat.frame) ||
        beat.frame < 0 ||
        beat.frame >= duration
      )
        fail('missing or duplicate cue ' + beat.id);
      seen.add(beat.id);
      const frame = from + beat.frame;
      probes.add(frame);
      const tolerance = Math.floor(fps / 4);
      probes.add(Math.max(from, frame - tolerance));
      probes.add(Math.min(end - 1, frame + tolerance));
      const voiced = Boolean(scene.audio);
      const word = voiced ? scene.pages.flatMap((p) => p.words)[beat.wordIndex] : null;
      if (
        voiced
          ? beat.status !== 'verified' ||
            word?.status !== 'verified' ||
            word.startFrame !== beat.frame ||
            !norm(beat.word) ||
            norm(word.text) !== norm(beat.word)
          : beat.status !== 'visual'
      )
        fail('unverified cue ' + beat.id);
      actions.push({
        id: id + '/' + beat.id,
        scene: id,
        mode: voiced ? 'spoken-anchor' : 'visual-anchor',
        text: beat.word || beat.id,
        region: box,
        sceneStart: from / fps,
        sceneEnd: end / fps,
        frameSeconds: 1 / fps,
        startSeconds: frame / fps,
        endSeconds: (frame + 1) / fps,
      });
      return {id: beat.id, frame, word: beat.word || null};
    });
    const sounds = (scene.sfx ?? []).map((s) => {
      if (!Number.isSafeInteger(s.frame) || s.frame < 0 || s.frame >= duration) fail('invalid sound timing');
      return {
        file: s.file,
        start: from + s.frame,
        peak: s.peakFrame == null ? null : from + s.peakFrame,
        reason: s.reason,
      };
    });
    return {
      id,
      frames,
      from,
      end,
      part: witness.part,
      box,
      action: b.action,
      result: b.result,
      handoff: b.handoff ?? null,
      anchor: b.anchor,
      reference: refs[id].ref,
      camera: b.viewCut ?? null,
      cues,
      sounds,
      captions: scene.pages.map((p) => p.text),
    };
  });
  if (cursor !== totalFrames) throw Error('Missing timeline tail');
  if (timeline.audioMode === 'voiced' && !scenes.some((s) => s.audio)) throw Error('No voiced scene');
  const windows = windowsFromTimeline(timeline, regions);
  return {cards, probes: [...probes], windows, actions};
}

const esc = (v) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export function storyboardHtml(report, byFrame) {
  const image = (f) =>
    execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgb24',
        '-s',
        '360x640',
        '-i',
        '-',
        '-frames:v',
        '1',
        '-c:v',
        'png',
        '-f',
        'image2pipe',
        '-',
      ],
      {input: byFrame.get(f).rgb},
    ).toString('base64');
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
  <title>Wasat Motion · ${esc(report.topic)}</title>
  <style>body{background:#f4efe6;color:#24242b;font:16px/1.45 system-ui;max-width:980px;margin:auto;padding:2vw}
  section{border-top:2px solid #222;padding-bottom:24px;break-inside:avoid}div{display:grid;grid-template-columns:repeat(4,1fr);gap:1vw}
  img{width:100%}figure{margin:0}small{overflow-wrap:anywhere}b{color:#94331c}h1{line-height:1.1}</style>
  <h1>${esc(report.topic)} · ${new Set(report.cards.map(c=>c.scene??c.id)).size} сцен · ${report.cards.length} событий</h1>
  <p>${report.audioMode === 'silent' ? 'Без диктора' : 'С диктором'} · ${report.fps} кадр/с · ${esc(report.status)}</p>
  <small>SHA-256 · ${report.sha256}</small>
  ${report.cards
    .map(
      (
        c,
      ) => `<section><h2>${esc(c.id)} · ${(c.from / report.fps).toFixed(2)}–${(c.end / report.fps).toFixed(2)} с</h2>
  <p>${esc(c.action)} → <b>${esc(c.result)}</b></p><div>${c.frames
    .map(
      (f, i) => `<figure>
  <img alt="${f}" src="data:image/png;base64,${image(f)}"><figcaption>${['Начало', 'Действие', 'Итог', 'Удержание'][i]} · № ${f}</figcaption></figure>`,
    )
    .join('')}</div>
  <p>${esc(c.captions.join(' '))}</p><p>${esc(c.cues.map((k) => (k.word ?? k.id) + ' · ' + k.frame).join(' → '))}</p>
  <small>${esc(c.reference)} · ${esc(c.part)} · ${esc(c.handoff?.transfer ?? c.handoff?.part ?? 'Открытие')}
  · ${esc(c.camera ? c.camera.fromAzimuth + '° → ' + c.camera.toAzimuth + '°' : 'Один ракурс')}
  · ${esc(c.sounds.map((s) => s.file + ' @ ' + (s.peak ?? s.start)).join(', ') || 'Без эффектов')}</small>
  ${report.defects
    .filter((d) => d.beat === c.id || d.id?.startsWith(c.id))
    .map((d) => `<p><b>${esc(d.message)}</b></p>`)
    .join('')}</section>`,
    )
    .join('')}</html>`;
}

// Do not let a footer lamp certify an unrelated action even if its ID was
// renamed to match the hero. All boxes below are 1080 x 1920 source pixels.
function checkPartitionTargets(timeline,plan,register,refs,{meta=new Map()}={}) {
  const board=compilePartitionBoard(timeline,plan,refs);
  if(plan.width!==1080 || plan.height!==1920) throw Error('Expected canonical event coordinates');
  for(const [i,card] of board.cards.entries()){
    const beat=plan.beats[i], scene=timeline.scenes[i];
    const events=register.eventDirection?.scenes?.[card.id]?.events;
    const event=events?.[0], patch=event?.resultWitness;
    const [left,top,right,bottom]=beat.actionBox??beat.witnesses.find(w=>w.part===card.part).box;
    const [x,y,r,b]=patch?.box??[];
    if(events?.length!==1 || event?.change?.focus?.part!==card.part || patch?.part!==card.part ||
      ![x,y,r,b].every(Number.isFinite) || x<left || y<top || r>right || b>bottom ||
      r-x<36 || b-y<36 || r-x>180 || b-y>180)
      throw Error(card.id+': result witness detached from named action');
    if (scene.beats.length!==2 || event.frame!==scene.beats[0].frame || event.resultFrame!==scene.beats[1].frame ||
        Math.round(beat.actionSeconds*timeline.fps)!==scene.from+event.frame ||
        Math.round(beat.resultSeconds*timeline.fps)!==scene.from+event.resultFrame ||
        !Number.isSafeInteger(event.change.visibleThrough) || event.change.visibleThrough>=scene.durationInFrames ||
        card.frames[1]<scene.from+event.frame || card.frames[2]!==scene.from+event.resultFrame ||
        card.frames[3]-card.frames[2]<12 || card.frames[3]>scene.from+event.change.visibleThrough)
      throw Error(card.id+': event, action and result clocks disagree');
    if(meta.has(card.id)){
      if(!['lighter','darker'].includes(patch.direction) || !Number.isSafeInteger(patch.notBefore) ||
        patch.notBefore<=event.frame||patch.notBefore>event.resultFrame ||
        JSON.stringify(event.evidenceBox)!==JSON.stringify(beat.actionBox??beat.witnesses.find(w=>w.part===card.part).box))
        throw Error(card.id+': require an exact signed result witness and declared arrival in named action area');
      card.resultWitness={part:patch.part,box:scaleBoxToPhone(patch.box),direction:patch.direction,
        notBefore:scene.from+patch.notBefore};
      board.probes.push(card.resultWitness.notBefore-1,card.resultWitness.notBefore);
    }
  }
  board.probes=[...new Set(board.probes)];
  return board;
}

function describePartitions(board,expanded){
  for(const card of board.cards){
    const info=expanded.meta.get(card.id);
    if(info)Object.assign(card,info);
  }
  return {...board,reviewPlan:expanded.plan};
}
export function compileEventBoard(timeline,plan,refs){
  const expanded=partitionEvents(timeline,plan,refs);
  return describePartitions(compilePartitionBoard(expanded.timeline,expanded.plan,expanded.refs),expanded);
}
export function checkEventTargets(timeline,plan,register,refs){
  const expanded=partitionEvents(timeline,plan,refs,register);
  return describePartitions(checkPartitionTargets(expanded.timeline,expanded.plan,expanded.register,expanded.refs,expanded),expanded);
}

// Every independent event uses its own four-frame evidence and a tight signed
// patch. Nearby movement or a later event in the same scene cannot satisfy it.
export function checkEventResultWitness(card,samples){
  const w=card.resultWitness;
  if(!w)return {defects:[],evidence:null};
  const fail=(message)=>({defects:[{code:'event-result-witness',beat:card.id,message:card.id+': '+message}],evidence:null});
  const byFrame=new Map(samples.map(s=>[s.frame,s.rgb]));
  const before=byFrame.get(card.frames[0]);
  const [x,y,r,b]=w.box,sign=w.direction==='lighter'?1:-1;
  if(!before||!byFrame.has(w.notBefore-1)||!byFrame.has(card.frames[2])||!byFrame.has(card.frames[3]))
    return fail('missing signed result samples');
  let pixels=[];
  for(let row=y;row<b;row++)for(let col=x;col<r;col++)pixels.push((row*360+col)*3);
  const minimum=Math.max(3,Math.ceil(pixels.length*.2));
  const luma=(buf,i)=>buf[i]*.299+buf[i+1]*.587+buf[i+2]*.114;
  const retained=(rgb,indices)=>indices.filter(i=>sign*(luma(rgb,i)-luma(before,i))>=18);
  const checkedFrames=[];
  for(const s of [...samples].sort((a,b)=>a.frame-b.frame)){
    if(s.frame<card.frames[0]||s.frame>card.frames[3])continue;
    checkedFrames.push(s.frame);
    if(s.frame<w.notBefore&&retained(s.rgb,pixels).length>=minimum)return fail('result changed before declared arrival');
    if(s.frame>=card.frames[2])pixels=retained(s.rgb,pixels);
  }
  if(pixels.length<minimum)return fail('signed result did not persist on the named part');
  return {defects:[],evidence:{part:w.part,direction:w.direction,box:w.box,notBefore:w.notBefore,checkedFrames,stablePixels:pixels.length,minimum}};
}
