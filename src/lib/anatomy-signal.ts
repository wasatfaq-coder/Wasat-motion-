import type {P3} from './iso';

export type SignalBranch = {id: string; path: readonly P3[]; delay: number};
const distance = (a: P3, b: P3) => Math.hypot(...a.map((v, i) => b[i] - v));
function route(path: readonly P3[], distanceAlong: number) {
  let remain = Math.max(0, distanceAlong);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], length = distance(a, b);
    if (remain <= length) return a.map((v, j) => v + (b[j] - v) * remain / length) as P3;
    remain -= length;
  }
  return [...path[path.length - 1]] as P3;
}
function length(path: readonly P3[]) {
  if (path.length < 2 || path.some(p => p.length !== 3 || !p.every(Number.isFinite)))
    throw Error('Signal needs at least two finite world points');
  let sum = 0;
  for (let i = 1; i < path.length; i++) {
    const d = distance(path[i - 1], path[i]);
    if (d <= 0) throw Error('Zero length signal segment');
    sum += d;
  }
  return sum;
}

/** One command splits at the end of the trunk; delays are illustrative frame
 *  counts for a digital system, not a physical speed of electricity. */
export function signalNetwork(trunk: readonly P3[], branches: readonly SignalBranch[], start: number, unitsPerFrame: number) {
  const size = length(trunk);
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isFinite(unitsPerFrame) || unitsPerFrame <= 0 ||
      !branches.length || new Set(branches.map(b => b.id)).size !== branches.length)
    throw Error('Invalid signal schedule');
  const split = start + Math.ceil(size / unitsPerFrame);
  const links = branches.map(b => {
    const branchLength = length(b.path);
    if (!b.id || !Number.isSafeInteger(b.delay) || b.delay < 0 ||
        distance(b.path[0], trunk[trunk.length - 1]) > 1e-8)
      throw Error('A branch must start at the junction');
    const launch = split + b.delay, duration = Math.ceil(branchLength / unitsPerFrame);
    return {...b, launch, arrival: launch + duration};
  });
  return {split, links, at(frame: number) {
    if (!Number.isSafeInteger(frame) || frame < 0) throw Error('Invalid signal frame');
    return {
      trunk: frame >= start && frame < split ? route(trunk, (frame - start) * unitsPerFrame) : null,
      branches: links.map(b => ({
        id: b.id,
        point: frame >= b.launch && frame < b.arrival ? route(b.path, (frame - b.launch) * unitsPerFrame) : null,
        received: frame >= b.arrival,
      })),
    };
  }};
}
