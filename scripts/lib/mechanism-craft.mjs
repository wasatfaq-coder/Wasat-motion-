const list = (value) => Array.isArray(value) ? value : [];
const words = (value) => typeof value === 'string' && value.trim().length > 0;
const key = (value) => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);

export function craftProblems(craft, claims) {
  if (!craft || typeof craft !== 'object') return ['missing craft plan'];
  const errors = [];
  if (!words(craft.limit)) errors.push('state what the fictional mechanism does not represent');
  const ids = new Map();
  const links = new Set(list(claims).filter((claim) => claim?.claim && claim?.source).map((claim) => claim.part));
  for (const row of list(craft.parts)) {
    if (!words(row?.purpose) || !key(row?.mount) || !list(row?.ids).length) {
      errors.push('part group needs ids, purpose and a mount'); continue;
    }
    for (const id of row.ids) {
      if (!key(id) || id === 'ground' || ids.has(id)) errors.push(`invalid or duplicate part: ${id}`);
      else ids.set(id, row);
    }
    if (row.claim !== undefined && !links.has(row.claim)) errors.push(`no sourced card claim for ${row.claim}`);
    if (row.mount === 'ground' && row.ids.length !== 1) errors.push('only one foundation per ground row');
  }
  if (![...ids.values()].some((row) => row.claim && links.has(row.claim))) errors.push('link at least one visible part to a sourced claim');
  if ([...ids.values()].filter((row) => row.mount === 'ground').length !== 1) errors.push('name one foundation');
  for (const [id] of ids) {
    const seen = new Set();
    let next = id;
    while (next !== 'ground') {
      if (seen.has(next)) { errors.push(`cyclic mounts at ${id}`); break; }
      seen.add(next);
      if (!ids.has(next)) { errors.push(`unknown mount ${next} for ${id}`); break; }
      next = ids.get(next).mount;
    }
  }
  const moving = new Map();
  const motions = new Set();
  for (const travel of list(craft.motion)) {
    if (!key(travel?.id) || motions.has(travel.id)) { errors.push('invalid or duplicate moving group'); continue; }
    motions.add(travel.id);
    if (!ids.has(travel.guide) || !words(travel.action) || !words(travel.result) || !list(travel.members).length) {
      errors.push(`${travel.id}: name the guide, moving solids, visible action and result`);
    }
    if (!['translate', 'rotate', 'screw', 'deform'].includes(travel.kind)) errors.push(`${travel.id}: unknown motion kind`);
    if (travel.kind === 'translate' && (list(travel.vector).length !== 3 || !travel.vector.every(Number.isFinite) || travel.vector.every((v) => v === 0))) {
      errors.push(`${travel.id}: use a finite nonzero 3D travel vector`);
    }
    if (travel.kind === 'screw' && (!Number.isFinite(travel.lead) || Math.abs(travel.lead) < .001 ||
        !Number.isFinite(travel.angleDeg) || Math.abs(travel.angleDeg) < .001 ||
        !Number.isFinite(travel.lead * travel.angleDeg / 360) || !list(travel.members).includes(travel.witness))) {
      errors.push(`${travel.id}: screw requires finite nonzero signed lead and angleDeg, with a named off-axis material witness`);
    }
    for (const id of list(travel.members)) {
      if (!ids.has(id) || moving.has(id) || ids.get(id)?.mount === 'ground') errors.push(`${travel.id}: invalid or duplicate moving part: ${id}`);
      else moving.set(id, travel.id);
    }
    if (ids.get(travel.guide)?.mount === 'ground') errors.push(`${travel.id}: name an actual guide or hinge rather than the foundation`);
  }
  for (const travel of list(craft.motion)) {
    if (travel?.guide && moving.has(travel.guide)) errors.push(`${travel.id}: guide cannot move along with the group`);
  }
  for (const [id, row] of ids) {
    if (moving.has(row.mount) && moving.get(id) !== moving.get(row.mount)) errors.push(`${id}: attachment does not follow its moving mount`);
  }
  if (!motions.size) errors.push('show at least one visible moving group');
  return [...new Set(errors)];
}

/** Same named solids as the scene paints, not a stand-in picture. A shape-changing plan also needs a state sweep. */
export function craftGeometryProblems(craft, assembly, stateSweep) {
  if (assembly?.role !== 'mechanism' || !Array.isArray(assembly?.R?.solids)
      || !Array.isArray(assembly?.R?.routes) || !Array.isArray(assembly?.R?.items)) {
    return ['model must export a role=mechanism Assembly'];
  }
  const short = (name) => name.startsWith(`${assembly.name}.`) ? name.slice(assembly.name.length + 1) : name;
  const planned = new Set(list(craft.parts).flatMap((row) => list(row?.ids)));
  const modeled = new Set([...assembly.R.solids, ...assembly.R.routes].map((solid) => short(solid.name)));
  const issues = [];
  for (const id of planned) if (!modeled.has(id)) issues.push(`no 3D geometry for «${id}»`);
  for (const id of modeled) if (!planned.has(id)) issues.push(`no purpose or mount for modeled part «${id}»`);
  const assigned = new Map(list(craft.motion).filter((m) => m.kind === 'translate').flatMap((m) => list(m.members).map((id) => [id, m])));
  for (const item of assembly.R.items) {
    const id = short(item.route ?? item.name);
    const group = assigned.get(id);
    if (group && (item.piece !== group.id || group.vector.some((v,i) => item.move[i] !== v))) issues.push(`wrong travel for modeled part «${id}»`);
    if (item.piece && !group) issues.push(`unplanned translating part «${id}»`);
  }
  if (!stateSweep || !Object.values(stateSweep).some((fn) => typeof fn === 'function')) {
    issues.push('export stateSweep to validate actual initial, intermediate and final geometry');
  }
  return [...new Set(issues)];
}
