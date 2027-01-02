import {createHash} from 'node:crypto';

const text = s => typeof s === 'string' && s.trim().length >= 8;
const key = s => typeof s === 'string' && /^[a-z][a-z0-9-]*$/.test(s);
const hash = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
const frame = n => Number.isSafeInteger(n) && n >= 0;
const finite = n => typeof n === 'number' && Number.isFinite(n);
const stable = value => Array.isArray(value) ? value.map(stable) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k])])) : value;
const normalize = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/ё/g, 'е')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export const pilotSourceFingerprint = ({slug, scene, scriptScene, mode, geometryMode, mechanism, model, geometryVersion}) =>
  createHash('sha256').update(JSON.stringify(stable({
    schema: 2, slug, mode, geometryMode, mechanism, model, geometryVersion, scene, scriptScene: mode === 'voiced' ? scriptScene : null,
  }))).digest('hex');

export const pilotScene = ({slug, working, script, register, id, timeline}) => {
  const planned = (working?.scenes ?? []).filter?.(s => s?.id === id) ?? [];
  const spoken = (script?.scenes ?? []).filter?.(s => s?.id === id) ?? [];
  const mode = timeline?.audioMode ?? script?.audioMode;
  const record=register?.scenes?.[id];
  const craft=register?.mechanisms?.[record?.mechanism]?.craft;
  return {slug, mode, model:craft?.model, geometryVersion:record?.geometryVersion, scriptMode:script?.audioMode,
    scene: planned.length === 1 ? planned[0] : null, scriptScene: spoken.length === 1 ? spoken[0] : null,
    geometryMode: register?.scenes?.[id]?.mode ?? null, mechanism: register?.scenes?.[id]?.mechanism};
};

export function productionPilotProblems(plan, report, clip, {identityOnly=false}={}) {
  const errors = [];
  const fail = s => errors.push(s);
  const clipOK = clip && [clip.width, clip.height, clip.frames].every(frame) && finite(clip.fps) && clip.fps > 0;
  if (!clipOK || clip.width !== 360 || clip.height !== 640 || clip.frames / clip.fps < 3 || clip.frames / clip.fps > 45)
    fail('pilot needs a decoded vertical 360×640 MP4 of 3–45 seconds');
  if (!plan?.scene || !key(plan.scene.id) || !text(plan.scene.action?.what) || !text(plan.scene.result))
    fail('pilot must identify exactly one separately staged scene with a visible action and result');
  if (!['literal','schematic','mechanism','symbol'].includes(plan?.geometryMode))
    fail('register the pilot scene visual mode before checking the clip');
  if (!['voiced','silent'].includes(plan?.mode) || (plan.scriptMode && plan.mode !== plan.scriptMode))
    fail('declare a consistent voiced/silent mode in the script and production timeline');
  if (clip && plan?.mode === 'voiced' && clip.audioStreams !== 1)
    fail('voiced pilot needs exactly one real audio track');
  if (clip && plan?.mode === 'silent' && clip.audioStreams !== 0)
    fail('silent pilot must not invent or carry an audio track');
  const phrases = plan?.scriptScene?.fragments;
  if (plan?.mode === 'voiced' && (!Array.isArray(phrases) || !phrases.some(p=>text(p?.tts))))
    fail('voiced pilot needs the actual scene narration in the script');
  if (identityOnly) return errors;
  if (report?.version !== 1) return [...errors, 'fill the version 1 pilot observations, not just the identity or empty scaffold'];
  if (report.scene !== plan?.scene?.id) fail('report scene does not match the staged pilot scene');
  if (!hash(report.sha256) || report.sha256 !== clip?.sha256) fail('observations must match the exact decoded pilot MP4');
  if (!hash(report.sourceSha256) || !plan?.scene || report.sourceSha256 !== pilotSourceFingerprint(plan))
    fail('pilot action, wording, mode or source scene changed since the review');
  if (!text(report.hardestBecause)) fail('explain why this is the hardest or riskiest scene');
  const {before, action, result} = report.witness ?? {};
  if (![before,action,result].every(w => frame(w?.frame) && w.frame < (clip?.frames ?? 0) && text(w.observed)) ||
      !(before.frame < action.frame && action.frame < result.frame) ||
      new Set([before?.observed,action?.observed,result?.observed].map(normalize)).size !== 3)
    fail('record three ordered pilot frames showing distinct before/action/result states');
  if (clip?.witnessChanges && clip.witnessChanges.some(change => !change))
    fail('the selected pilot witness frames decode to the same picture; prove a visible action and result');
  if (!text(report.muteResult) || !text(report.mobileReadability) || !text(report.seamCheck) ||
      !text(report.annotationCheck))
    fail('record the result without sound, phone readability, compositing/joins and what each indicator points to');
  const geo = report.geometry;
  if (geo?.kind === 'graphic') {
    if (plan?.geometryMode === 'mechanism' || plan?.mechanism || !text(geo.noMechanismReason))
      fail('mechanism scenes need measured assembly; skip geometry only on a genuinely non-mechanical scene');
  } else if (geo?.kind === 'assembly') {
    const parts = Array.isArray(geo.parts) ? geo.parts : [];
    const sweep = geo.sweep;
    if (parts.length < 2 || new Set(parts.map(p=>p?.id)).size !== parts.length ||
        parts.some(p => !key(p?.id) || !text(p.mount) || !finite(p.size) || p.size <= 0 ||
          !['mm','cm','m','model-unit'].includes(p.unit)))
      fail('measure at least two differently named interacting parts; include sizes, units and actual supports');
    if (!text(sweep?.method) || !text(sweep?.movingAgainst) || !frame(sweep?.from) || !frame(sweep?.through) ||
        sweep.through - sweep.from < 2 || (frame(before?.frame) && sweep.from > before.frame) ||
        (frame(result?.frame) && sweep.through < result.frame) || sweep.through >= (clip?.frames ?? 0) || sweep.checkedFrames !== sweep.through-sweep.from+1 ||
        sweep.intersections !== 0 || !finite(sweep.minimumClearance) || sweep.minimumClearance < 0 ||
        !['mm','cm','m','model-unit'].includes(sweep.unit))
      fail('check each frame of the selected travel, including intermediary positions, with measured nonnegative clearance and zero unintended intersections');
  } else fail('record geometric preflight or a specific reason why the scene has no physical mechanism');

  if (plan?.mode === 'voiced') {
    const v = report.voice;
    const phrase = normalize(v?.hardPhrase);
    const script = Array.isArray(phrases) ? normalize(phrases.map(p=>p?.tts).join(' ')) : '';
    if (!phrase || phrase.split(' ').length < 2 || !(' '+script+' ').includes(' '+phrase+' ') ||
        !frame(v?.from) || !frame(v?.through) || v.through <= v.from || v.through >= (clip?.frames ?? 0) ||
        !frame(v?.visibleFrame) || v.visibleFrame < v.from || v.visibleFrame > v.through || !text(v?.observed))
      fail('time a difficult verbatim spoken phrase and its visible cue inside the actual pilot');
    if (clip?.phraseAudible === false) fail('the reported phrase window decodes as silence');
  } else if (report.voice != null) fail('do not invent narration evidence for a silent scene');
  const timing = report.timing;
  if (!finite(timing?.actualRenderSeconds) || timing.actualRenderSeconds <= 0 || !text(timing.environment) ||
      !text(timing.measuredCommand) ||
      ['render','revisions','review'].some(k=>{
        const r = timing?.estimateMinutes?.[k];
        return !Array.isArray(r) || r.length !== 2 || r.some(n=>!finite(n) || n<0) || r[1]<r[0] || (k!=='revisions' && r[0]===0);
      })) fail('record measured render time and separate plausible ranges for rendering, revisions and final review');
  if (!Array.isArray(report.findings) || report.findings.some(f=>!text(f?.finding) || !text(f?.resolution) || f.status!=='resolved'))
    fail('consolidate findings first and resolve all of them before marking the pilot ready');
  return errors;
}
