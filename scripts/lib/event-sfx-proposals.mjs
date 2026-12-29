import {flattenDirectingEvents} from './event-partitions.mjs';
import {createHash} from 'node:crypto';
import {readFileSync, realpathSync, statSync} from 'node:fs';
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
 * @typedef {{id:string, beatId:string, phase:'action'|'result', effect:Effect, material?:string, reason:string}} Request
 * A physical material request is always a gap until a provenance-backed
 * material-specific entry exists. Unknown effect names also become gaps.
 */
function candidate(root, manifest, id) {
  const entry = manifest?.sfx?.[id];
  const relative = `public/audio/sfx/${id}.wav`;
  if (!entry || manifest?.sfx_excluded?.[id]) return {id, reason: 'missing-or-excluded-catalog-entry'};
  if (entry.file !== relative || entry.license !== 'CC0' ||
      typeof entry.author !== 'string' || !entry.author.trim() ||
      typeof entry.source !== 'string' || !/^https:\/\//.test(entry.source) ||
      typeof entry.url !== 'string' || !/^https:\/\//.test(entry.url) ||
      typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
    return {id, reason: 'unverified-local-license-record'};
  }
  try {
    const rootReal = realpathSync(root);
    const file = path.join(rootReal, relative);
    // Reject links (including directory links) outside the exact catalog path.
    if (realpathSync(file) !== file || !statSync(file).isFile()) return {id, reason: 'unsafe-local-file'};
    const bytes = readFileSync(file);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== entry.sha256) return {id, reason: 'bytes-hash-mismatch'};
    if (bytes.length < 44 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') {
      return {id, reason: 'not-wav'};
    }
    return {id, file: `audio/sfx/${id}.wav`, sha256, license: entry.license, author: entry.author,
      source: entry.source, url: entry.url, intent: INTENT[id], materialVerified: false};
  } catch {
    return {id, reason: 'missing-or-unreadable-local-file'};
  }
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
      ...(r.material !== undefined ? {material: r.material} : {}), targetSeconds: seconds};
  }).sort((a, b) => a.targetSeconds - b.targetSeconds || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const catalog = manifest ?? JSON.parse(readFileSync(path.resolve(root, 'public/audio/sfx/licenses.json'), 'utf8'));
  const cache = new Map();
  const proposals = linked.map((r) => {
    if (r.material !== undefined || r.effect.startsWith('material-')) {
      return {...r, status: 'gap', gap: 'no-verified-material-effect', candidates: []};
    }
    if (!Object.hasOwn(EFFECTS, r.effect)) return {...r, status: 'gap', gap: 'unsupported-effect', candidates: []};
    const possibilities = EFFECTS[r.effect].map((id) => {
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
    review: 'Local manifest and bytes verified only; listening, material identity, visual correspondence, transient alignment and mix remain unapproved.', proposals, warnings};
}
