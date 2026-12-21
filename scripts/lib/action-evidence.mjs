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

// Compare the actual interval for each declared change. Holds, pauses and
// reprises have no independent causal claim. Keep only active baselines.
export function actionEvidence(scene, direction) {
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
    group.push({event, label, box: regionOf(event.evidenceBox, label), peak: 0});
    starts.set(start, group);
  }
  return {
    add(local, frame) {
      for (const item of starts.get(local) ?? []) {
        item.first = Buffer.from(frame);
        active.add(item);
      }
      for (const item of active) {
        const {event, label, box, first} = item;
        const delta = changed(first, frame, box);
        item.peak = Math.max(item.peak, delta);
        if (local !== event.resultFrame) continue;
        const min = Math.min(8, Math.max(2, Math.ceil((box[2] - box[0]) * (box[3] - box[1]) * 0.05)));
        const from = scene.from + event.frame,
          through = scene.from + local;
        results.push({
          event: event.id,
          from,
          through,
          peakPixels: item.peak,
          resultPixels: delta,
          problem:
            item.peak < min
              ? `${label} @ ${from}–${through}: no visible change during the planned action`
              : null,
          warning:
            item.peak >= min && delta < min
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
