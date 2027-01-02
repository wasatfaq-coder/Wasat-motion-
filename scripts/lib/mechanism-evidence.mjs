// A physical analogy can explain a latent process, but it cannot masquerade as
// the factual evidence. Use the existing visualLayers inventory, not a second registry.
const text = x => typeof x === 'string' && x.trim().length > 0;
const id = x => typeof x === 'string' && /^[a-z][a-z0-9-]*$/.test(x);
export function mechanismEvidenceProblems(scene, stagingScene, {version, selectionVersion} = {}) {
  if (scene?.mode !== 'mechanism' || (!scene.data && scene.interface !== 'real')) return [];
  const option = stagingScene?.explanation?.options?.combined;
  if (version !== 3 || selectionVersion !== 3 || stagingScene?.explanation?.choice !== 'combined' ||
      option?.verdict !== 'visible' || !Array.isArray(option.approaches) ||
      !option.approaches.includes('literal') || !option.approaches.includes('mechanism'))
    return ['shows an interface or data as a mechanism: factual evidence must stay literal, with a v3 combined choice'];
  const issues = [];
  const layers = Array.isArray(scene.visualLayers) ? scene.visualLayers : [];
  const exactLayer = (ref, kinds) => {
    const matches = layers.filter(l => l?.id === ref);
    return id(ref) && ref !== scene.mechanism && matches.length === 1 &&
      kinds.includes(matches[0].kind) && text(matches[0].flatReason);
  };
  if (!id(scene.mechanism) || layers.filter(l => l?.id === scene.mechanism && l?.kind === 'mechanism').length !== 1)
    issues.push('combined presentation must inventory the actual mechanism separately');
  if (scene.data && (scene.data.representation !== 'literal' || scene.data.plane !== 'frontal' ||
      !text(scene.data.source) || !text(scene.data.date) || !exactLayer(scene.data.layer, ['graph','print','text'])))
    issues.push('combined data requires a distinct literal frontal evidence layer, source and date');
  if (scene.interface === 'real' && (scene.interfaceEvidence?.representation !== 'literal' ||
      !text(scene.interfaceEvidence?.source) || !exactLayer(scene.interfaceEvidence?.layer, ['ui'])))
    issues.push('combined real interface requires a distinct literal UI evidence layer and source');
  return issues;
}
