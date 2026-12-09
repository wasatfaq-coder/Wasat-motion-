const active = reg => reg?.eventDirection?.directorCard?.required === true;
const list = value => Array.isArray(value) ? value : [];
const meaningful = new Set(['change','selection','transfer','reveal','transform','result']);
const decorative = new Set(['background-matte','transition-edge']);
const words = value => typeof value === 'string'
  ? value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim() : '';
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const text = value => Array.from(words(value)).length >= 4;
const different = (...values) => values.every(text) && new Set(values.map(words)).size === values.length;
const frame = (value, lo, hi) => Number.isSafeInteger(value) && value >= lo && value <= hi;
const windowIn = (window, lo, hi) =>
  frame(window?.startFrame, lo, hi) && frame(window?.endFrame, window.startFrame, hi);
const scenePlan = (reg, id) => reg?.eventDirection?.scenes?.[id];
const overlap = (window, event) =>
  Number.isSafeInteger(event?.frame) && Number.isSafeInteger(event?.resultFrame) &&
  window.startFrame <= event.resultFrame && event.frame <= window.endFrame;
const hasTimeline = (tl, fail) => {
  const scenes = list(tl?.scenes);
  if (!Number.isFinite(tl?.fps) || tl.fps <= 0 || !scenes.length) {
    fail('a positive fps and nonempty timed scenes are required');
    return false;
  }
  let end = 0;
  const ids = new Set();
  for (const scene of scenes) {
    const next = scene?.from + scene?.durationInFrames;
    if (!nonempty(scene?.id)
      || ids.has(scene?.id) || !frame(scene?.from, end, Number.MAX_SAFE_INTEGER)
      || !frame(scene?.durationInFrames, 1, Number.MAX_SAFE_INTEGER) || !Number.isSafeInteger(next)) {
      fail('timeline scenes need unique IDs and ordered, positive frame ranges');
      return false;
    }
    ids.add(scene.id);
    end = next;
  }
  return true;
};

const finishRequired = reg => reg?.eventDirection?.directorCard?.finishRequired === true;
const detailId = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const sameSubject = (a, b) => nonempty(a) && !!words(a) && words(a) === words(b);
const needsPhysical = (reg,id) => {
  const shot=reg?.scenes?.[id];
  return shot?.mode==='mechanism' || list(shot?.objects).some(o=>o?.role==='hero');
};

function finishPlanIsValid(finish, focalSubject, physical) {
  if (physical && finish?.kind !== 'physical') return false;
  if (!sameSubject(finish?.subject, focalSubject) || !text(finish?.phoneFraming)) return false;
  if (finish.kind === 'physical') {
    if (finish.treatment !== 'projected-svg' || finish.flatReason !== undefined) return false;
  } else if (finish.kind === 'intrinsically-flat') {
    if (finish.treatment !== 'flat-svg' || !text(finish.flatReason)) return false;
  } else return false;
  const details = list(finish.details);
  return details.length >= 2 && details.length <= 3 &&
    details.every(detail => detailId(detail?.id) && different(detail.feature, detail.role)) &&
    new Set(details.map(d => d.id)).size === details.length &&
    new Set(details.map(d => words(d.feature))).size === details.length;
}

// This requires independent observations; it cannot tell from JSON whether an
// illustration really has volume, reads at phone size, or looks unfinished.
function finishReviewIsValid(proof, plan, exactFrame) {
  if (!proof || !plan || !sameSubject(proof.subject, plan.subject) ||
      proof.kind !== plan.kind || proof.treatment !== plan.treatment ||
      !exactFrame(proof.frame) || !text(proof.phoneFraming) ||
      proof.consistent !== true || proof.noPlaceholder !== true) return false;
  const planned = list(plan.details), observed = list(proof.details);
  return planned.length === observed.length &&
    new Set(observed.map(detail => detail?.id)).size === observed.length &&
    planned.every(detail => observed.some(mark => mark?.id === detail.id && text(mark.observed))) &&
    new Set(observed.map(mark => words(mark?.observed))).size === observed.length;
}

export function checkDirectorCardPlan(reg, timeline, add) {
  if (!active(reg)) return;
  const fail = message => add('error', 'anatomy director card: ' + message);
  // An explicitly empty scaffold is not a release. Once timed, the card is mandatory.
  if (Array.isArray(timeline?.scenes) && timeline.scenes.length === 0 && timeline.totalFrames === 0 && timeline.fps === 60) return;
  if (!hasTimeline(timeline, fail)) return;
  if (reg.eventDirection.required !== true || reg?.anatomyStyle?.required !== true)
    fail('enable event direction and the existing SHA-bound Anatomy style release review');
  const hold = Math.ceil(timeline.fps * .35);
  const smearLimit = Math.floor(timeline.fps * .08);
  for (const scene of timeline.scenes) {
    const entry = scenePlan(reg, scene.id);
    const card = entry?.directorCard;
    const end = scene.durationInFrames - 1;
    const events = list(entry?.events);
    const matches = nonempty(card?.event) ? events.filter(event => event?.id === card.event) : [];
    const event = matches[0];
    if (matches.length !== 1 || !meaningful.has(event?.kind) || !different(event?.input, event?.action, event?.result)) {
      fail(scene.id + ' needs exactly one linked meaningful event with distinct input, action and result');
      continue;
    }
    if (card.actionFrame !== event.frame || card.resultFrame !== event.resultFrame ||
        !frame(card.leadIn?.frame, 0, end) || !frame(card.actionFrame, card.leadIn.frame + 1, end) ||
        !frame(card.resultFrame, card.actionFrame, end) || !frame(card.holdThrough, card.resultFrame + hold, end) ||
        !different(card.leadIn?.visible, event?.result))
      fail(scene.id + ' needs a visible setup before the exact named action/result, then a readable ≥0.35s result hold');
    if (finishRequired(reg) && !finishPlanIsValid(card.finish, entry.focalSubject, needsPhysical(reg,scene.id)))
      fail(scene.id + ' needs its focal subject fully drawn (projected SVG for physical subjects; flat SVG only for intrinsically flat diagrams/type/sign/data with a reason), with 2–3 distinct construction/working details and a phone-framing plan');
    const avoid = Array.isArray(card.avoid) ? card.avoid : card.avoid === undefined ? [] : [card.avoid];
    if (!avoid.length || !different(card.focus, card.negativeSpace, ...avoid))
      fail(scene.id + ' needs a distinct focal subject, use of negative space and at least one distinct pitfall to avoid');
    if (card.loop !== undefined && (!windowIn(card.loop, card.holdThrough + 1, end) ||
        card.loop.endFrame === card.loop.startFrame || !text(card.loop.returnedCue) ||
        events.some(event => overlap(card.loop, event))))
      fail(scene.id + ' can loop a named cue only after the result hold, without overlapping another named event');
    if (card.smear !== undefined && (!windowIn(card.smear, 0, card.leadIn?.frame - 1) ||
        card.smear.endFrame - card.smear.startFrame + 1 > smearLimit ||
        !decorative.has(card.smear.target) || !text(card.smear.purpose) ||
        events.some(event => overlap(card.smear, event))))
      fail(scene.id + ' can use a ≤0.08s decorative transition-edge/background-matte smear before the lead-in only; never on story objects, contact or mechanisms');
  }
}

export function checkDirectorCardReview(reg, timeline, review, add) {
  if (!active(reg)) return;
  const fail = message => add('error', 'anatomy director card review: ' + message);
  if (!hasTimeline(timeline, fail)) return;
  const mode = review?.phoneMute;
  if (mode?.width !== 360 || mode?.height !== 640 || mode?.audio !== false || mode?.blind !== true)
    fail('independent reviewer must observe the exact style-reviewed export at 360×640 blind and muted');
  const hold = Math.ceil(timeline.fps * .35);
  for (const scene of timeline.scenes) {
    const plan = scenePlan(reg, scene.id)?.directorCard;
    const records = list(review?.scenes).filter(v => v?.id === scene.id);
    const proof = records[0]?.directorCard;
    const end = scene.from + scene.durationInFrames - 1;
    const matches = (absolute, local) =>
      frame(local, 0, scene.durationInFrames - 1) && absolute === scene.from + local;
    if (!plan || records.length !== 1 || !proof || proof.event !== plan.event ||
        !matches(proof.leadInFrame, plan.leadIn?.frame) ||
        !matches(proof.actionFrame, plan.actionFrame) ||
        !matches(proof.resultFrame, plan.resultFrame) ||
        !frame(proof.actionFrame, proof.leadInFrame + 1, end) ||
        !frame(proof.resultFrame, proof.actionFrame, end) ||
        !frame(proof.holdThrough, Math.max(proof.resultFrame + hold, scene.from + plan.holdThrough), end) ||
        !different(proof.observedBefore, proof.observedAction, proof.observedResult) ||
        !text(proof.focusAndSpace) || proof.avoided !== true) {
      fail(scene.id + ' needs distinct observed setup/action/result at the planned export frames, sustained readability, and an independent framing observation');
      continue;
    }
    if (finishRequired(reg) &&
        (!finishPlanIsValid(plan.finish, scenePlan(reg, scene.id)?.focalSubject, needsPhysical(reg,scene.id)) ||
         !finishReviewIsValid(proof.finish, plan.finish, value => matches(value, plan.resultFrame))))
      fail(scene.id + ' needs independent finish proof at the exact result frame: observed details, phone framing, and consistent craft/no placeholder across the scene');
    if (plan.loop === undefined ? proof.loop !== undefined :
      (!matches(proof.loop?.startFrame, plan.loop?.startFrame) || !matches(proof.loop?.endFrame, plan.loop?.endFrame) ||
       proof.loop?.startFrame <= proof.holdThrough || proof.loop?.resultStayedClear !== true || !text(proof.loop?.observed)))
      fail(scene.id + ' needs a planned loop with independently observed retained result after its read hold');
    if (plan.smear === undefined ? proof.smear !== undefined :
      (!matches(proof.smear?.startFrame, plan.smear?.startFrame) || !matches(proof.smear?.endFrame, plan.smear?.endFrame) ||
       proof.smear?.endFrame >= proof.leadInFrame || proof.smear?.decorativeOnly !== true || !text(proof.smear?.observed)))
      fail(scene.id + ' needs independent proof that the planned smear affected decorative pixels only');
  }
}
