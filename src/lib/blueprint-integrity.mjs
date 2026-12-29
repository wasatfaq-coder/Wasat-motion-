/** Shared Node/Remotion structural validation. Coordinates are declarations,
 * not evidence of surface contact; use an actual Assembly snapshot for that. */
const populated = v => typeof v === 'string' && v.trim().length > 0;
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const positive = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
export const validPoint3 = p => Array.isArray(p) && p.length === 3 &&
  Array.from(p).every(v => typeof v === 'number' && Number.isFinite(v));
export function inAssemblyBounds(p, bounds) {
  const {width, depth, height} = bounds ?? {};
  return validPoint3(p) && [width, depth, height].every(positive) &&
    Math.abs(p[0]) <= width / 2 + 1e-8 && Math.abs(p[1]) <= depth / 2 + 1e-8 &&
    p[2] >= -1e-8 && p[2] <= height + 1e-8;
}
const contactModes = new Set(['seat', 'slide', 'hinge', 'pin', 'flow']);

/** @param {unknown} input */
export function validateBlueprintDeclaration(input) {
  if (!record(input)) return ['BlueprintSheet: expected a document'];
  // Runtime validation even when a caller originates in TypeScript.
  const sheet = /** @type {any} */ (input);
  const issues = [];
  if (!populated(sheet.objectId)) issues.push('BlueprintSheet: objectId is required');
  if (sheet.units !== 'kit') issues.push('BlueprintSheet: units must be "kit"');
  if (!['real', 'mechanism'].includes(sheet.kind)) issues.push('BlueprintSheet: invalid kind');
  const bounds = sheet.bounds ?? {};
  if (![bounds.width, bounds.depth, bounds.height].every(positive)) issues.push('BlueprintSheet: bounds width/depth/height must be positive finite numbers');
  if (!Array.isArray(sheet.sources) || !sheet.sources.length) issues.push('BlueprintSheet: at least 1 source is required');
  const sources = Array.isArray(sheet.sources) ? sheet.sources : [];
  const views = new Set();
  for (const s of sources) {
    if (!record(s) || !populated(s.id) || !populated(s.view) || !populated(s.ref)) {
      issues.push('BlueprintSheet: source requires id, view and ref'); continue;
    }
    views.add(s.view);
    if (/\.refs-tmp[\\/]/.test(s.ref)) issues.push('BlueprintSheet: source must cite origin URL/doc, not local .refs-tmp/ path');
  }
  if (sheet.kind === 'real' && views.size < 2) issues.push('BlueprintSheet: real objects require at least 2 distinct reference views');
  const parts = Array.isArray(sheet.parts) ? sheet.parts : [];
  const mounts = new Map();
  for (const p of parts) {
    if (!record(p) || !populated(p.id) || p.id === 'ground' || mounts.has(p.id)) {
      issues.push('Duplicate or missing Blueprint part id'); continue;
    }
    mounts.set(p.id, p.mount);
    if (!validPoint3(p.dimensions) || !p.dimensions.every(positive)) issues.push(`BlueprintSheet: part "${p.id}" has invalid dimensions`);
  }
  if (![...mounts.values()].includes('ground')) issues.push('BlueprintSheet: at least one part must mount on "ground"');
  for (const [id, mount] of mounts) {
    if (mount !== 'ground' && !mounts.has(mount)) issues.push(`BlueprintSheet: part "${id}" mounts on unknown parent`);
    const visited = new Set();
    let next = id;
    while (mounts.has(next)) {
      if (visited.has(next)) {issues.push(`Blueprint mount cycle: ${id} -> ${next}`); break;}
      visited.add(next);
      next = mounts.get(next);
    }
  }
  if (!Array.isArray(sheet.contacts)) issues.push('BlueprintSheet: contacts must be an array');
  const contacts = Array.isArray(sheet.contacts) ? sheet.contacts : [];
  const ids = new Set();
  for (const c of contacts) {
    if (!record(c) || !populated(c.id) || ids.has(c.id)) {issues.push('Duplicate or missing Blueprint contact id'); continue;}
    ids.add(c.id);
    if (!mounts.has(c.fromPart) || !mounts.has(c.toPart)) issues.push(`BlueprintSheet: contact "${c.id}" references unknown part`);
    if (c.fromPart === c.toPart) issues.push(`Blueprint self-contact: ${c.id}`);
    if (!contactModes.has(c.mode)) issues.push(`Unknown Blueprint contact mode: ${c.id}`);
    const tol = c.tolerance === undefined ? 0.25 : c.tolerance;
    if (!validPoint3(c.fromPoint) || !validPoint3(c.toPoint)) {
      issues.push(`BlueprintSheet: contact "${c.id}" must contain finite numeric XYZ points`); continue;
    }
    if (!Number.isFinite(tol) || tol < 0) {
      issues.push(`BlueprintSheet: contact "${c.id}" requires a finite nonnegative tolerance`); continue;
    }
    if (!inAssemblyBounds(c.fromPoint, bounds) || !inAssemblyBounds(c.toPoint, bounds)) issues.push(`BlueprintSheet: contact "${c.id}" outside Assembly bounds (centred X/Y; ground Z)`);
    const d = Math.hypot(...c.fromPoint.map((v, i) => v - c.toPoint[i]));
    if (!Number.isFinite(d) || d > tol) issues.push(`BlueprintSheet: contact "${c.id}" gap ${d.toFixed(3)} exceeds tolerance ${tol.toFixed(3)}`);
  }
  return issues;
}
