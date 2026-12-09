const string = (x) => typeof x === 'string' && x.trim().length > 0;

/** A frontal plate is a deliberate exception, not the default scene projection. */
export function atlasProblems(scene, usesFrontal) {
  const atlas = scene?.atlas;
  if (!atlas) return usesFrontal ? ['a flat frontal scene needs an explicit atlas card'] : [];
  const issues = [];
  if (!['literal', 'schematic', 'mechanism'].includes(scene.mode)) issues.push('atlas mode must be literal, schematic or mechanism');
  if (!string(atlas.why) || !string(atlas.source) || !string(atlas.event)) issues.push('atlas requires why, source and the shared event');
  if (!Array.isArray(atlas.views) || atlas.views[0] !== 'primary' || atlas.views.length < 2 || atlas.views.length > 3 || new Set(atlas.views).size !== atlas.views.length || atlas.views.some((v) => !['primary', 'detail', 'plot', 'secondary'].includes(v))) {
    issues.push('atlas views need one primary and one or two distinct supporting views');
  }
  return issues;
}
