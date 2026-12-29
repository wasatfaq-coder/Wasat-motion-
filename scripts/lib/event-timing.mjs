import {execFileSync} from 'node:child_process';
import {normalizeSpeechWord as norm, speechWords} from './speech-tokens.mjs';

// The same occurrence of the same word must exist both on screen and in speech.
export function anchorIndices(beats, words) {
  const used = new Map();
  return beats.map(({word}) => {
    const key = norm(word);
    const i = key ? words.findIndex((w, j) => j >= (used.get(key) ?? 0) && norm(w) === key) : -1;
    if (i >= 0) used.set(key, i + 1);
    return i;
  });
}

export function anchorProblems(scene) {
  const beats = scene.beats ?? [];
  const printed = scene.fragments.flatMap((f) => speechWords(f.display));
  const spoken = scene.fragments.flatMap((f) => speechWords(f.tts ?? f.display));
  const problems = [];
  if (!beats.length) problems.push('missing action anchors');
  for (const [name, words] of [
    ['speech', spoken],
    ['captions', printed],
  ]) {
    const indices = anchorIndices(beats, words);
    indices.forEach((v, i) => {
      if (v < 0 || (i > 0 && v <= indices[i - 1]))
        problems.push(`${name}: missing or unordered anchor ${beats[i].word}`);
    });
  }
  return problems;
}

export function motionTrack(reference, beats, duration) {
  const knots = [[0, 0]];
  if (!reference.beats?.length || reference.beats.length !== beats.length) throw Error('Missing motion anchors');
  for (const [i, b] of beats.entries()) {
    if (b.id !== reference.beats[i].id || b.status !== 'verified') throw Error('Unverified motion anchor ' + b.id);
    knots.push([b.frame, reference.beats[i].frame]);
  }
  knots.push([duration - 1, reference.durationInFrames - 1]);
  knots.forEach((point, i) => {
    if (!point.every((v, k) => Number.isSafeInteger(v) && (!i || v > knots[i - 1][k])))
      throw Error('Motion anchors must strictly increase inside the scene');
  });
  return {duration: reference.durationInFrames, knots};
}

// Measure the decoded transient, not the file start. Only opt-in local cues
// use peak alignment; the established onset table remains the default.
export function peakFrame(file, fps) {
  const pcm = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-xerror',
    '-i',
    file,
    '-ac',
    '1',
    '-ar',
    '48000',
    '-f',
    's16le',
    '-',
  ]);
  let peak = 0,
    index = 0;
  for (let i = 0; i < pcm.length; i += 2) {
    const a = Math.abs(pcm.readInt16LE(i));
    if (a > peak) {
      peak = a;
      index = i / 2;
    }
  }
  if (!peak) throw Error('No audible peak in ' + file);
  return Math.round((index * fps) / 48000);
}

export function soundCue(e, beatFrame, lead, duration, voiced) {
  const target = beatFrame + e.offset;
  if (!Number.isSafeInteger(target) || target < 0 || target >= duration) throw Error('Invalid SFX cue ' + e.beat);
  const frame = target - lead;
  if (e.align === 'peak' && frame < 0) throw Error('SFX peak would be clipped at scene start: ' + e.beat);
  return {
    file: e.file,
    frame: Math.max(0, frame),
    volume: e.volume,
    reason: e.reason,
    ...(e.align === 'peak' ? {peakFrame: target} : {}),
    ...(voiced && e.duck === true ? {duck: true} : {}),
  };
}

// The authored scene remains one video asset. Explicit event partitions are
// retimed against measured anchors and whole words, not nominal durations.
function retimeMultiple(s,b,d,fps) {
  const fail=()=>{throw Error('Cannot retime all action/result pairs: '+s.id);};
  const items=b.events,words=s.pages.flatMap(p=>p.words),last=s.durationInFrames-1;
  if(!Array.isArray(items)||items.length<2||d?.events?.length!==items.length||
    d.referenceBeats?.length!==items.length||s.beats.length!==2*items.length||
    s.beats.some(k=>k.status!=='verified'||words[k.wordIndex]?.startFrame!==k.frame))fail();
  const cues=items.map((item,j)=>{
    const [a,z]=s.beats.slice(j*2,j*2+2);
    if(item.id!==d.events[j]?.id||a.id!==item.actionCue||z.id!==item.resultCue||
      !Number.isSafeInteger(a.frame)||!Number.isSafeInteger(z.frame)||a.frame>=z.frame)fail();
    return [a,z];
  });
  const starts=[0];
  for(let j=1;j<items.length;j++){
    const earliest=cues[j-1][1].frame+Math.ceil(fps*.36)+1,latest=cues[j][0].frame-1;
    // Do not split words or let an adjacent event borrow motion around a cue.
    let boundary=earliest;
    while(boundary<=latest&&words.some(w=>w.startFrame<boundary&&w.endFrame>boundary))boundary++;
    if(boundary>latest)fail();
    starts.push(boundary);
  }
  starts.push(last+1);
  const receipts=[];
  for(const [j,item] of items.entries()){
    const [a,z]=cues[j],e=d.events[j],from=starts[j],through=starts[j+1]-1;
    if(a.frame<=from||z.frame+Math.ceil(fps*.36)>through)fail();
    const oldAction=e.frame,oldResult=e.resultFrame,oldArrival=e.resultWitness?.notBefore;
    if(!Number.isSafeInteger(oldArrival)||oldArrival<=oldAction||oldArrival>oldResult)fail();
    const fraction=(oldArrival-oldAction)/(oldResult-oldAction);
    e.frame=a.frame;e.resultFrame=z.frame;e.change.visibleThrough=through;
    e.resultWitness.notBefore=Math.max(a.frame+1,Math.min(z.frame,Math.round(a.frame+fraction*(z.frame-a.frame))));
    if(e.change.before)e.change.before.frame=from;
    if(e.change.after)e.change.after.frame=z.frame;
    const r=d.referenceBeats[j];
    if(r?.event!==e.id||r.kind!=='change')fail();
    Object.assign(r,{from,through,clause:words.filter(w=>w.startFrame>=from&&w.startFrame<=through).map(w=>w.text).join(' ')});
    receipts.push(...[a,z].map((k,index)=>({event:e.id,phase:index?'result':'action',frame:k.frame,through,
      words:k.word,spokenFrom:k.frame,spokenThrough:Math.min(through,words[k.wordIndex].endFrame),
      silentCue:index?e.result:e.action})));
    Object.assign(item,{startSeconds:(s.from+from)/fps,endSeconds:(s.from+through+1)/fps,
      actionSeconds:(s.from+a.frame)/fps,resultSeconds:(s.from+z.frame)/fps,
      frames:[s.from+from,s.from+Math.floor((a.frame+z.frame)/2),s.from+z.frame],holdFrame:s.from+through});
    if(d.directorCard?.event===e.id){
      Object.assign(d.directorCard,{actionFrame:a.frame,resultFrame:z.frame,holdThrough:through});
      if(d.directorCard.leadIn)d.directorCard.leadIn.frame=from;
    }
  }
  d.speechCues=receipts;
  if(d.causal?.asks)d.causal.asks.frame=last;
  b.startSeconds=s.from/fps;b.endSeconds=(s.from+s.durationInFrames)/fps;
  // Keep the optional scene-level summary synchronized; event records are
  // authoritative for the extended review.
  const first=items[0],final=items.at(-1);
  Object.assign(b,{actionSeconds:first.actionSeconds,resultSeconds:final.resultSeconds,
    frames:[first.frames[0],first.frames[1],final.frames[2]],holdFrame:final.holdFrame});
  return {a:cues[0][0],z:cues.at(-1)[1]};
}

// The old single-event format stays unchanged.

export function retimeDirection(timeline, plan, register) {
  const {fps, scenes} = timeline;
  if (plan.fps !== fps || plan.beats.length !== scenes.length) throw Error('Wrong directing plan');
  for (const [i, s] of scenes.entries()) {
    const b = plan.beats[i],
      d = register.eventDirection.scenes[s.id];
    if (b.id !== s.id)throw Error('Wrong directing scene: '+s.id);
    if(Object.hasOwn(b,'events')){
      const {a,z}=retimeMultiple(s,b,d,fps);
      if(i===0&&register.eventDirection.storySeries?.opening){
        const opening=register.eventDirection.storySeries.opening;
        opening.askFrame=Math.min(a.frame,fps*2);opening.revealFrame=z.frame;
        register.eventDirection.questionChain.hook.frame=opening.askFrame;
      }
      continue;
    }
    const [a, z] = s.beats,
      last = s.durationInFrames - 1;
    const words = s.pages.flatMap((p) => p.words);
    if (
      b.id !== s.id ||
      d?.events?.length !== 1 ||
      d.referenceBeats?.length !== 1 ||
      s.beats.length !== 2 ||
      a.frame >= z.frame ||
      z.frame + Math.ceil(fps * 0.36) > last ||
      s.beats.some((k) => k.status !== 'verified' || words[k.wordIndex]?.startFrame !== k.frame)
    )
      throw Error('Cannot retime action and result: ' + s.id);
    const e = d.events[0];
    e.frame = a.frame;
    e.resultFrame = z.frame;
    e.change.visibleThrough = last;
    if (e.change.after) e.change.after.frame = z.frame;
    if (d.directorCard) Object.assign(d.directorCard, {
      actionFrame: a.frame, resultFrame: z.frame, holdThrough: last,
    });
    if (d.causal?.asks) d.causal.asks.frame = last;
    if (i === 0) {
      const opening = register.eventDirection.storySeries?.opening;
      if (opening) {
        opening.askFrame = Math.min(a.frame, fps * 2);
        opening.revealFrame = z.frame;
        register.eventDirection.questionChain.hook.frame = opening.askFrame;
      }
    }
    d.referenceBeats[0].from = 0;
    d.referenceBeats[0].through = last;
    d.speechCues = s.beats.map((k, j) => ({
      event: e.id,
      phase: j ? 'result' : 'action',
      frame: k.frame,
      through: last,
      words: k.word,
      spokenFrom: k.frame,
      spokenThrough: Math.min(last, words[k.wordIndex].endFrame),
      silentCue: j ? e.result : e.action,
    }));
    b.startSeconds = s.from / fps;
    b.endSeconds = (s.from + s.durationInFrames) / fps;
    b.actionSeconds = (s.from + a.frame) / fps;
    b.resultSeconds = (s.from + z.frame) / fps;
    b.frames = [s.from, s.from + Math.floor((a.frame + z.frame) / 2), s.from + z.frame];
    b.holdFrame = s.from + last;
  }
}

// Both silent and narrated builds use the same local event IDs and global times.
export function retentionFromEvents(timeline, register) {
  const {fps, totalFrames, scenes} = timeline;
  const dir = register.eventDirection;
  const events = scenes.flatMap(({id, from}, i) => {
    const {events: local, focalSubject: subject} = dir.scenes[id];
    if(!Array.isArray(local)||!local.length)throw Error('Missing retention event: '+id);
    return local.flatMap((e,j)=>{
    const mark = (phase, kind, frame, action, result) => ({
      id: e.id + '-' + phase, scene: id, event: e.id, phase, kind, subject,
      at: (from + frame) / fps, action, result,
    });
    return [
      mark('action', i === 0 && j === 0 ? 'hook' : 'cause', e.frame, e.input, e.action),
      mark('result', i === scenes.length - 1 && j === local.length-1 ? 'payoff' : 'effect', e.resultFrame, e.action, e.result),
    ];
    });
  });
  const duration = totalFrames / fps;
  const holds = events.flatMap((e, i) => {
    const to = events[i+1]?.at ?? duration;
    if (to - e.at <= 3.5) return [];
    const why = e.phase === 'action' ? 'Проследить движение. ' + e.result : 'Сопоставить результат с началом. ' + e.result;
    return [{from: e.at, to, why}];
  });
  return {duration, hook: {event: events[0].id, technique: 'question', promise: dir.presentation.mainQuestion},
    payoff: {event: events.at(-1).id, answer: dir.presentation.visualAnswer}, events, holds};
}
