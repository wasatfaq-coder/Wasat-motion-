import {flattenDirectingEvents} from './event-partitions.mjs';
import {readFileSync} from 'node:fs';
import {localSfxCandidate, materialRecordValid, panForScreen} from './local-sfx-assets.mjs';
import path from 'node:path';

// A deliberately small semantic index of the locally licensed catalog. Names
// describe intended accents, not verified recordings of physical materials.
const EFFECTS = Object.freeze({
  'page-turn': ['page-turn'],
  click: ['mouse-click'],
  switch: ['switch'],
  shutter: ['shutter-modern'],
  'fast-motion': ['whoosh', 'whip'],
});
const INTENT = Object.freeze({
  'page-turn': 'Stylized page transition; source is Draw Knife 1, not a verified paper recording.',
  'mouse-click': 'Mouse/UI click accent; not a generic mechanical impact.',
  switch: 'UI switch accent; not a verified physical switch mechanism.',
  'shutter-modern': 'Camera shutter accent; not a generic metal mechanism.',
  whoosh: 'Stylized fast-motion accent; does not establish a material or source mechanism.',
  whip: 'Racket-swish accent for fast motion; not a verified impact or specific material.',
});

/**
 * @typedef {'page-turn'|'click'|'switch'|'shutter'|'fast-motion'|'material-impact'|'material-slide'|'other'} Effect
 * @typedef {{id:string, beatId:string, phase:'action'|'result', effect:Effect, material?:string, reason:string, position?:{x:number,reason:string}}} Request
 * A physical material is selected only from a named evidence-backed record.
 * Unknown effect names and absent material recordings become gaps.
 */
function candidate(root, manifest, id) {
  const result=localSfxCandidate(root,manifest,id);
  return result.file?{...result,intent:INTENT[id]??result.materialEvidence?.evidence??'Explicitly authorized local effect'}:result;
}

/**
 * Read-only proposals for explicit author requests; no NLP guesses, sound-map
 * mutation, download, synthesis, timing offset, volume or sonic approval.
 * @param {{root:string, plan:{beats:object[]}, requests:Request[], manifest?:object}} input
 */
export function proposeEventSfx({root, plan, requests, manifest}) {
  plan=flattenDirectingEvents(plan);
  if (!Array.isArray(plan?.beats) || !plan.beats.length) throw Error('A nonempty author event plan is required');
  if (!Array.isArray(requests)) throw Error('Explicit author SFX requests array is required');
  const beats = new Map();
  for (const beat of plan.beats) {
    if (typeof beat?.id !== 'string' || !beat.id.trim() || beats.has(beat.id)) throw Error('Missing or duplicate beat id');
    beats.set(beat.id, beat);
  }
  const ids = new Set();
  const linked = requests.map((r) => {
    if (!r || typeof r.id !== 'string' || !r.id.trim() || ids.has(r.id)) throw Error('Missing or duplicate SFX request id');
    ids.add(r.id);
    const beat = beats.get(r.beatId);
    if (!beat) throw Error(`SFX request ${r.id} references unknown beat ${r.beatId}`);
    if (!['action', 'result'].includes(r.phase) || typeof r.effect !== 'string' || !r.effect.trim() ||
        typeof r.reason !== 'string' || !r.reason.trim() ||
        (r.material !== undefined && (typeof r.material !== 'string' || !r.material.trim()))) {
      throw Error(`Invalid explicit SFX request ${r.id}`);
    }
    const seconds = beat[`${r.phase}Seconds`];
    if (![beat.startSeconds, beat.endSeconds, seconds].every(Number.isFinite) ||
      beat.startSeconds < 0 || beat.endSeconds <= beat.startSeconds || seconds < beat.startSeconds || seconds >= beat.endSeconds) {
      throw Error(`SFX request ${r.id} targets an invalid authored event time`);
    }
    return {id: r.id, beatId: r.beatId, phase: r.phase, effect: r.effect, reason: r.reason,
      ...(r.material !== undefined ? {material: r.material} : {}),
      ...(r.position!==undefined?{position:r.position,panProposal:panForScreen(r.position)}:{}), targetSeconds: seconds};
  }).sort((a, b) => a.targetSeconds - b.targetSeconds || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const catalog = manifest ?? JSON.parse(readFileSync(path.resolve(root, 'public/audio/sfx/licenses.json'), 'utf8'));
  const cache = new Map();
  const proposals = linked.map((r) => {
    const materialRequest=r.material !== undefined || r.effect.startsWith('material-');
    const matching=materialRequest?Object.keys(catalog.sfx??{}).sort().filter(id=>{
      const e=catalog.sfx[id], m=e?.materialRecord;
      return !e?.derived && m?.material===r.material && m.effects?.includes(r.effect) && materialRecordValid(m,e.sha256);
    }):Object.hasOwn(EFFECTS,r.effect)?EFFECTS[r.effect]:null;
    if(materialRequest&&!matching.length)return {...r,status:'gap',gap:'no-verified-material-effect',candidates:[]};
    if(!matching)return {...r,status:'gap',gap:'unsupported-effect',candidates:[]};
    const possibilities = matching.map((id) => {
      if (!cache.has(id)) cache.set(id, candidate(root, catalog, id));
      return cache.get(id);
    });
    const candidates = possibilities.filter((p) => p.file);
    const unavailable = possibilities.filter((p) => !p.file);
    if (!candidates.length) return {...r, status: 'gap', gap: 'no-eligible-local-candidate', candidates, unavailable};
    return {...r, status: 'proposal', candidates, unavailable, requiresListening: true};
  });
  // Warn about likely reuse if an editor chooses the first candidate; do not
  // change its identity or pretend a different material solves repetition.
  const counts = new Map();
  const warnings = [];
  let previous;
  for (const p of proposals) {
    const first = p.candidates[0]?.id;
    if (!first) {previous = undefined; continue;}
    const count = (counts.get(first) ?? 0) + 1;
    counts.set(first, count);
    if (first === previous || count >= 3) warnings.push({requestId: p.id, beatId: p.beatId,
      code: 'potential-repeated-cue', candidate: first, count});
    previous = first;
  }
  return {version: 1, status: proposals.length === 0 ? 'no-requests' :
      proposals.some((p) => p.status === 'gap') ? 'gaps' : 'proposals-only',
    review: 'Local manifest and bytes verified only; listening, material evidence is a declared source record, not proof by listening; visual correspondence, transient alignment and mix remain unapproved.', proposals, warnings};
}
