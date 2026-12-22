// Probes are in pixels of the decoded 360 x 640 witness. They test contrast
// where the artist placed a landmark. Identification still needs a viewer.
const originals = new Set(['dial-indicator', 'ripple-tank']);
const physical = new Set(['object', 'character', 'mechanism']);
const check = (ok, label, message) => {
  if (!ok) throw Error('Anatomy appearance: ' + label + ' ' + message);
};
const tuple = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isSafeInteger);
const note = s => typeof s === 'string' && (s.match(/[\p{L}\p{N}]+/gu) ?? []).length >= 4;

function measure(rgb, study, label) {
  const {bounds, projectedAspect, detail, lit, shade} = study;
  check(tuple(bounds, 4), label, 'needs integer bounds [left, top, right, bottom]');
  const [l, t, r, b] = bounds;
  const w = r - l + 1, h = b - t + 1;
  check(l >= 0 && t >= 0 && r < 360 && b < 640 && w >= 7 && h >= 7, label, 'invalid phone bounds');
  // One pixel of rounding on either measured dimension, then 8% tolerance.
  check(Number.isFinite(projectedAspect) && projectedAspect > 0 &&
    (w - 1) / (h + 1) <= 1.08 * projectedAspect &&
    (w + 1) / (h - 1) >= 0.92 * projectedAspect, label, 'projected proportions disagree');
  const value = (x, y) => {
    const i = 3 * (360 * y + x);
    return (54 * rgb[i] + 183 * rgb[i+1] + 19 * rgb[i+2]) / 256;
  };
  // Locate a visible edge near each side, even on a rounded silhouette.
  // Search across the side, since an isometric corner may be far off centre.
  function edge(start, end, at, horizontal) {
    const limit = horizontal ? 640 : 360;
    for (let n = start; n <= end; n++) {
      let low = 255, high = 0;
      for (let p = Math.max(0, at-2); p <= Math.min(limit-1, at+2); p++) {
        const v = horizontal ? value(n, p) : value(p, n);
        low = Math.min(low, v);
        high = Math.max(high, v);
      }
      if (high - low >= 16) return true;
    }
    return false;
  }
  check(edge(l, r, t, true) && edge(l, r, b, true) && edge(t, b, l, false) && edge(t, b, r, false),
    label, 'no visible contour at measured bounds');
  function sample(point, radius) {
    check(tuple(point, 2), label, 'needs integer sample coordinates');
    const [x, y] = point;
    check(x-radius >= l && x+radius <= r && y-radius >= t && y+radius <= b,
      label, 'sample extends outside the subject');
    const values = [];
    for (let j = y-radius; j <= y+radius; j++)
      for (let i = x-radius; i <= x+radius; i++) values.push(value(i, j));
    return values.sort((a, b) => a - b);
  }
  // Require several contrasting pixels, so a stray dot cannot prove a seam.
  const patch = sample(detail, 3);
  check(patch[45] - patch[3] >= 40, label, 'construction detail lost at phone size');
  const highlight = sample(lit, 1)[4], shadow = sample(shade, 1)[4];
  check(Math.max(Math.abs(lit[0]-shade[0]), Math.abs(lit[1]-shade[1])) >= 3 &&
    highlight - shadow >= 10, label, 'light and shade are indistinct or reversed');
}

export function phoneArtChecks(scenes) {
  const pending = new Set(), measured = new Map();
  for (const [id, scene] of Object.entries(scenes)) {
    for (const layer of scene.visualLayers)
      if (physical.has(layer.kind)) pending.add(id + '/' + layer.id);
  }
  return {
    frame(w, rgb) {
      if (w.studies === undefined) return;
      check(Array.isArray(w.studies), w.scene, 'studies must be an array');
      const scene = scenes[w.scene];
      for (const s of w.studies) {
        const subject = w.scene + '/' + s?.layer;
        const key = subject + '@' + w.frame;
        check(scene.visualLayers.some(v => v.id === s?.layer && physical.has(v.kind)) &&
          typeof s.part === 'string' && scene.constructionDetail?.parts?.some(p =>
            p.layer === s.layer && p.part === s.part), key, 'name a registered construction part');
        check(!measured.has(key), key, 'duplicate subject study');
        check(originals.has(s.original), key, 'choose an original Anatomy illustration');
        measure(rgb, s, key);
        measured.set(key, s);
        pending.delete(subject);
      }
    },
    complete() {
      check(!pending.size, [...pending].join(', '), 'missing phone study for a physical subject');
    },
    review(scene, part) {
      const key = scene + '/' + part.id + '@' + part.frame;
      const s = measured.get(key);
      check(s && s.original === part.original && s.part === part.part &&
        typeof part.recognizedAs === 'string' && /\p{L}/u.test(part.recognizedAs) &&
        note(part.comparison) && part.comparison.trim() !== part.observation.trim(), key,
        'identify the subject and compare its measured part with the same original');
    },
  };
}
