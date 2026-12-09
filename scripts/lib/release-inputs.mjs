const words = s => typeof s === 'string' && s.trim().length > 0;
const list = x => Array.isArray(x) ? x : [];

export function releaseInputProblems(register, timeline, script, dossier) {
  if (!register) return ['visual register is missing'];
  const scenes = list(timeline?.scenes);
  if (timeline?.fps !== 60 || !Number.isSafeInteger(timeline?.totalFrames) || timeline.totalFrames < 2 || !scenes.length)
    return ['release needs a nonempty 60-fps topic timeline'];
  if (register.releasePolicyVersion !== 1) return [];
  const problems = [];
  if (timeline.totalFrames > 180 * timeline.fps) problems.push('one Short cannot exceed 180 seconds; recut or split it');
  if (register.anatomyStyle?.required !== true || register.eventDirection?.animatic?.required !== true)
    problems.push('new topics require final Anatomy visual evidence and an independently reviewed animatic');
  const claims = new Map(list(dossier?.verification).map(c => [c.id,c]));
  const validClaim = id => {
    const c = claims.get(id);
    return c && words(c.status) && !/не подтверждено|unverified|rejected/i.test(c.status)
      && ['review','replicated','single','opinion'].includes(c.trust);
  };
  if (!validClaim(script?.mainClaim) || claims.get(script.mainClaim)?.trust === 'opinion')
    problems.push('main claim needs a verified non-opinion dossier entry');
  for (const sc of scenes) {
    const line = list(script?.scenes).find(s => s.id === sc.id);
    const cites = list(line?.source);
    if (!line || (!cites.length && !words(line.noClaimReason)) || cites.some(id => !validClaim(id)))
      problems.push(`${sc.id}: cite confirmed dossier claims or state why this scene introduces no claim`);
    const used = register.scenes?.[sc.id]?.mechanism;
    if (used && register.mechanisms?.[used]?.status !== 'approved')
      problems.push(`${sc.id}: approve the used mechanism card before release`);
  }
  return problems;
}
