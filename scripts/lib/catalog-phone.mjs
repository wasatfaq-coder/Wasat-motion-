// Cheap phone view of the existing still. No second Remotion render.
// The silhouette envelope is a regression measure, not a recognizability score.
import {isCoral} from './frame-checks.mjs';

export function phoneStats({width, height, rgb}) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    rgb.length !== width * height * 3
  )
    throw Error('Expected an RGB image');
  let left = width,
    right = -1,
    top = height,
    bottom = -1;
  let ink = 0,
    middle = 0,
    light = 0,
    coral = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    const r = rgb[i],
      g = rgb[i + 1],
      b = rgb[i + 2];
    if (g < 188) {
      const x = (i / 3) % width,
        y = Math.floor(i / 3 / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      if (r < 148 && g < 133) ink++;
      if (isCoral(r, g, b)) coral++;
    }
    if (g >= 158 && g < 222 && r - g < 45) middle++;
    if (g > 243 && b > 235) light++;
  }
  return {
    ink,
    middle,
    light,
    coral,
    left,
    right,
    top,
    bottom,
    aspect: right < 0 ? 0 : (right - left + 1) / (bottom - top + 1),
  };
}

// Probe both sides of each visible edge in coordinates on the actual device.
// A blank coral screen used to satisfy the global colour and framing checks.
export function screenIssues(id, image, corners) {
  if (id !== 'phone' && id !== 'monitor') return [];
  const [o, u, , v] = corners;
  const green = (a, b) => {
    const [x, y] = o.map((p, j) => Math.floor((p + (u[j] - p) * a + (v[j] - p) * b) / 3));
    if (x < 1 || y < 1 || x >= image.width - 1 || y >= image.height - 1)
      throw Error('Screen probe outside frame');
    const values = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) values.push(image.rgb[((y + dy) * image.width + x + dx) * 3 + 1]);
    return values.sort((x, y) => x - y)[4];
  };
  const errors = [];
  if (id === 'monitor') {
    for (const [i, h] of [0.5, 0.75, 0.4, 0.9, 0.6].entries()) {
      const x = (70 + (i + 0.5) * 124) / 760,
        top = (358 - 256 * h) / 420;
      if (green(x, top + 0.06) - green(x, top - 0.06) < 80 || green(x, 0.8) - green(x, 0.91) < 80)
        errors.push('missing or displaced chart bar ' + (i + 1));
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const y = 0.16 + i * 0.17;
      if (
        green(0.82, y + 0.07) - green(0.82, y + 0.15) < 55 ||
        green(0.82, y + 0.07) - green(0.19, y + 0.07) < 60
      )
        errors.push('unreadable list row ' + (i + 1));
    }
  }
  return errors;
}

export function checkCatalogPhone(image, page, ref) {
  if (image.width !== 360 || image.height !== 640) throw Error('Expected a 360x640 catalogue frame');
  const stats = phoneStats(image);
  const errors = [],
    warnings = [];
  const {left, right, top, bottom, ink, middle, light, coral, aspect} = stats;
  if (ink < 500) errors.push('weak contour on phone');
  if (middle < 900 || light < 300) errors.push('lost middle or light face tones');
  if (!page.bleed && (left < 21 || right >= 302 || top < 185 || bottom >= 478))
    errors.push('outside phone graphics area');
  if (!page.coral?.startsWith('none') && coral < 220) errors.push('accent lost at phone size');
  if (ref) {
    const ratio = phoneStats(ref).aspect;
    if (!ratio || Math.abs(aspect / ratio - 1) > 0.08)
      warnings.push('silhouette aspect differs from reference by over 8%');
  }
  if (page.id === 'monitor' || page.id === 'phone')
    errors.push(...screenIssues(page.id, image, page.screenCorners()));
  return {stats, errors, warnings};
}
