// Inputs are the same 90 × 160 phone frames used by the cadence check.
// Regions are fixed screen coordinates on the 1080 × 1920 composition.
// Use the union of the object's travel and landing areas for a moving subject.
const width = 90,
  height = 160;
function regionOf(box, label) {
  if (box === undefined) return [0, 42, width, 125];
  if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite))
    throw Error(label + ': expected evidenceBox [left, top, right, bottom]');
  const [x, y, r, b] = box;
  if (x < 0 || y < 0 || r > 1080 || b > 1920 || r - x < 36 || b - y < 36)
    throw Error(label + ': evidenceBox must be on screen and at least 36 × 36');
  return [Math.floor(x / 12), Math.floor(y / 12), Math.ceil(r / 12), Math.ceil(b / 12)];
}
function changed(a, b, [x, y, r, bottom]) {
  let n = 0;
  for (let row = y; row < bottom; row++)
    for (let i = row * width + x; i < row * width + r; i++) if (Math.abs(a[i] - b[i]) >= 12) n++;
  return n;
}

// A broad travel area can contain unrelated motion. In ordered productions
// also witness a small, authored patch on the actual changed part at rest.
function resultPatch(event, scene) {
  const w = event.resultWitness;
  const focus = event.change?.focus?.part;
  if (!focus || w?.part !== focus || !['lighter', 'darker'].includes(w.direction))
    throw Error(event.id + ': resultWitness must identify the focus part and lighter/darker change');
  if (!Array.isArray(w.box)) throw Error(event.id + ': resultWitness.box is required');
  const box = regionOf(w.box, event.id + ' resultWitness');
  const [x,y,r,b] = w.box;
  const [left,top,right,bottom] = event.evidenceBox ?? [0,0,1080,1920];
  if (r-x > 180 || b-y > 180 || x<left || y<top || r>right || b>bottom)
    throw Error(event.id + ': use a tight resultWitness.box inside the action area (36–180 px per side)');
  const through = event.change?.visibleThrough;
  if (!Number.isSafeInteger(through) || through >= scene.durationInFrames || through-event.resultFrame < 12)
    throw Error(event.id + ': the result must remain visible for 0.2 s inside this scene');
  const pixels = [];
  for (let row=box[1];row<box[3];row++)
    for (let col=box[0];col<box[2];col++) pixels.push(row*width+col);
  const notBefore = w.notBefore;
  if (notBefore !== undefined && (!Number.isSafeInteger(notBefore) || notBefore <= event.frame || notBefore > event.resultFrame))
    throw Error(event.id + ': resultWitness.notBefore must follow action and be at or before resultFrame');
  return {pixels, sign:w.direction==='lighter'?1:-1, notBefore, through:event.resultFrame+12,
    minimum:Math.max(3, Math.ceil(pixels.length*0.2))};
}

export function actionPlanProblems(scene, direction) {
  try {
    const beats=direction?.referenceBeats;
    if (!Array.isArray(beats) || !beats.some(b=>b?.kind==='change'))
      return ['missing timed visual change'];
    actionEvidence(scene, direction, true);
    return [];
  } catch (error) { return [error.message]; }
}

// Compare the actual interval for each declared change. Holds, pauses and
// reprises have no independent causal claim. Keep only active baselines.
export function actionEvidence(scene, direction, ordered = false) {
  const events = new Map((direction?.events ?? []).map((e) => [e.id, e]));
  const starts = new Map(),
    active = new Set(),
    results = [];
  for (const beat of direction?.referenceBeats ?? []) {
    if (beat.kind !== 'change') continue;
    const event = events.get(beat.event),
      label = scene.id + '/' + beat.event;
    if (
      !event ||
      !Number.isSafeInteger(event.frame) ||
      !Number.isSafeInteger(event.resultFrame) ||
      event.frame < 0 ||
      event.resultFrame <= event.frame ||
      event.resultFrame >= scene.durationInFrames
    )
      throw Error(label + ': invalid local action or result frame');
    const start = Math.max(0, event.frame - 1);
    const group = starts.get(start) ?? [];
    const box = regionOf(event.evidenceBox, label);
    const patch = ordered ? resultPatch(event, scene) : null;
    group.push({event, label, box, patch, peak: 0});
    starts.set(start, group);
  }
  return {
    add(local, frame) {
      for (const item of starts.get(local) ?? []) {
        item.first = Buffer.from(frame);
        active.add(item);
      }
      for (const item of active) {
        const {event, label, box, first, patch} = item;
        const delta = changed(first, frame, box);
        item.peak = Math.max(item.peak, delta);
        // A declared signal receiver must remain in its initial state until arrival.
        if (patch?.notBefore !== undefined && local < patch.notBefore) {
          const count = patch.pixels.filter(i => patch.sign * (frame[i] - first[i]) >= 18).length;
          if (count >= patch.minimum && item.earlyFrame === undefined) item.earlyFrame = local;
        }
        if (local < event.resultFrame) continue;
        if (local === event.resultFrame) item.resultPixels = delta;
        if (patch) {
          // Keep the SAME changed pixels through the hold. A moving highlight,
          // a one-frame flash or a return to the initial state cannot qualify.
          patch.pixels = patch.pixels.filter(i => patch.sign * (frame[i] - first[i]) >= 18);
          if (local < patch.through) continue;
        }
        const min = Math.min(8, Math.max(2, Math.ceil((box[2] - box[0]) * (box[3] - box[1]) * 0.05)));
        const from = scene.from + event.frame,
          through = scene.from + event.resultFrame;
        results.push({
          event: event.id,
          from,
          through,
          peakPixels: item.peak,
          resultPixels: item.resultPixels,
          ...(patch ? {part:event.resultWitness.part, stablePixels:patch.pixels.length,
            requiredPixels:patch.minimum, heldThrough:scene.from+patch.through} : {}),
          problem: item.earlyFrame !== undefined
            ? label+' @ '+(scene.from+item.earlyFrame)+': result changes before declared arrival'
            : patch
            ? (patch.pixels.length < patch.minimum
              ? label+' @ '+from+'–'+through+': no persistent change on '+event.resultWitness.part
              : null)
            : item.peak < min
              ? `${label} @ ${from}–${through}: no visible change during the planned action`
              : null,
          warning:
            !patch && item.peak >= min && delta < min
              ? 'result resembles the initial state; check the return or flash'
              : null,
        });
        active.delete(item);
        delete item.first;
      }
    },
    results,
  };
}
