import {anticipate, followThrough, squash, SPRING_MECHANICAL} from './physics';
import {settle} from './motion';

export type Point = readonly [number, number];
type FrameWindow = readonly [start: number, end: number];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const finite = (...v: number[]) => v.every(Number.isFinite);
function frameCheck(frame: number) {
  if (!Number.isSafeInteger(frame) || frame < 0) throw Error('Expected nonnegative integer frame');
}
function windowCheck([start, end]: FrameWindow) {
  if (![start, end].every(Number.isSafeInteger) || start < 0 || end <= start) throw Error('Expected ordered frame window');
}
function progress(frame: number, [start, end]: FrameWindow) {
  return settle(clamp((frame - start) / (end - start)));
}
const point = (p: Point) => p.length === 2 && finite(...p);
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const unit = (id: string) => typeof id === 'string' && /^[a-z][a-z0-9-]*$/.test(id);

/** Anticipation belongs only to a degree of freedom with measured reverse clearance.
 * Linked parts consume this same scalar, never their own independently eased travel. */
export function boundedAnticipation(frame: number, cfg: {
  start: number; ready: number; stop: number; origin: number; target: number;
  lower: number; upper: number; preparation: number;
}) {
  frameCheck(frame);
  windowCheck([cfg.start, cfg.ready]); windowCheck([cfg.ready, cfg.stop]);
  const {origin, target, lower, upper, preparation} = cfg;
  if (!finite(origin, target, lower, upper, preparation) || lower >= upper || origin === target ||
    origin < lower || origin > upper || target < lower || target > upper || preparation < 0 ||
    !Number.isFinite(target - origin))
    throw Error('Invalid authored travel or stops');
  const direction = Math.sign(target - origin);
  const reverse = origin - direction * preparation;
  if (reverse < lower || reverse > upper) throw Error('Anticipation crosses a stop');
  const ant = frame < cfg.ready ?
    anticipate(frame - cfg.start, cfg.ready - cfg.start, preparation) : 0;
  const travel = origin + direction * ant + (target - origin) * progress(frame, [cfg.ready, cfg.stop]);
  return {travel, phase: frame < cfg.start ? 'before' : frame < cfg.ready ? 'anticipation' :
    frame < cfg.stop ? 'action' : 'held'} as const;
}

/** An elastic body contacts a fixed floor. Affine deformation preserves volume
 * and its bottom remains on the floor; rigid material is explicitly refused. */
export function materialImpact(frame: number, cfg: {
  material: 'elastic'; contact: number; recover: number; height: number; floor: number; compression: number;
}) {
  frameCheck(frame); windowCheck([cfg.contact, cfg.recover]);
  if (cfg.material !== 'elastic' || !finite(cfg.height, cfg.floor, cfg.compression) ||
    cfg.height <= 0 || cfg.compression <= 0 || cfg.compression >= 0.4 || !Number.isFinite(cfg.floor + cfg.height)) throw Error('Elastic impact requires bounded elastic deformation');
  const vertical = squash(frame - cfg.contact, cfg.compression, cfg.recover - cfg.contact);
  const lateral = 1 / Math.sqrt(vertical);
  return {scale: [lateral, lateral, vertical] as const, bottom: cfg.floor, centerZ: cfg.floor + cfg.height * vertical / 2};
}

/** Critically damped secondary LEVER on a fixed pin, with a genuine angular
 * lag relative to a driver. Not a rigid shaft connection; no added overshoot. */
export function compliantFollower(frame: number, cfg: {
  command: FrameWindow; followEnd: number; lagFrames: number; pin: Point;
  radius: number; initialAngle: number; targetAngle: number;
}) {
  frameCheck(frame); windowCheck(cfg.command);
  const [start, end] = cfg.command;
  const followStart = end + cfg.lagFrames;
  windowCheck([followStart, cfg.followEnd]);
  if (!point(cfg.pin) || !finite(cfg.radius, cfg.initialAngle, cfg.targetAngle) || cfg.radius <= 0 ||
    cfg.initialAngle === cfg.targetAngle || !Number.isFinite(cfg.targetAngle - cfg.initialAngle) ||
    cfg.pin.some(p => !finite(p-cfg.radius,p+cfg.radius)) || !Number.isSafeInteger(cfg.lagFrames) || cfg.lagFrames < 0)
    throw Error('Invalid compliant lever');
  const driver = cfg.initialAngle + (cfg.targetAngle - cfg.initialAngle) * progress(frame, [start, end]);
  const span = (cfg.followEnd - followStart) / 60;
  const t = clamp((frame - followStart) / (cfg.followEnd - followStart)) * span;
  const fraction = (1 - followThrough(t, SPRING_MECHANICAL)) / (1 - followThrough(span, SPRING_MECHANICAL));
  const angle = cfg.initialAngle + (cfg.targetAngle - cfg.initialAngle) * fraction;
  const tip: Point = [cfg.pin[0] + cfg.radius * Math.cos(angle), cfg.pin[1] + cfg.radius * Math.sin(angle)];
  return {driver, follower: angle, pin: [...cfg.pin], tip};
}

/** One visible token moves along one authored polyline. Inventory is countable
 * in every integer frame and no second lookalike is placed at the destination. */
type Transfer = {id: string; path: readonly Point[]; window: FrameWindow};
export function compileTokenTransfer(transfers: readonly Transfer[]) {
  if (!transfers.length || new Set(transfers.map(t => t.id)).size !== transfers.length) throw Error('Duplicate or absent token IDs');
  const paths = transfers.map(({id, path, window}) => {
    windowCheck(window);
    if (!unit(id) || path.length < 2 || !path.every(point)) throw Error('Invalid transfer path');
    const points = path.map(p => [...p] as Point);
    const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
    if (lengths.some(n => n <= 0 || !Number.isFinite(n))) throw Error('Degenerate transfer segment');
    const total = lengths.reduce((a,b) => a+b, 0);
    if (!Number.isFinite(total)) throw Error('Transfer path is too long');
    return {id, window: [...window] as FrameWindow, points, lengths, total};
  });
  return (frame: number) => {
    frameCheck(frame);
    return paths.map(({id, window, points, lengths, total}) => {
      const area = frame <= window[0] ? 'source' : frame >= window[1] ? 'destination' : 'transit';
      let remaining = progress(frame, window) * total;
      let i = 0;
      while (i < lengths.length - 1 && remaining > lengths[i]) remaining -= lengths[i++];
      const position = mix(points[i], points[i + 1], clamp(remaining / lengths[i]));
      return {id, area, position} as const;
    });
  };
}

/** A continuous quantity may split, unlike one physical token. In-flight values
 * and arrived values have separate ownership. Use for authored amounts, not
 * for measured fluid/electrical physics. */
export function compileConservedSplit(total: number, branches: readonly {id: string; share: number; window: FrameWindow}[]) {
  if (!Number.isFinite(total) || total <= 0 || branches.length < 2 ||
      new Set(branches.map(b => b.id)).size !== branches.length ||
      Math.abs(branches.reduce((sum, b) => sum + b.share, 0) - 1) > 1e-8 ||
      branches.some(b => !unit(b.id) || !Number.isFinite(b.share) || b.share <= 0 || b.share >= 1))
    throw Error('Split must have unique positive shares summing to one');
  const schedule = branches.map(b => {windowCheck(b.window); return {...b, window: [...b.window] as FrameWindow};});
  const first = Math.min(...schedule.map(b => b.window[0]));
  const last = Math.max(...schedule.map(b => b.window[1]));
  return (frame: number) => {
    frameCheck(frame);
    const values = schedule.map(b => {
      const sent = total * b.share * progress(frame, b.window);
      const arrived = frame >= b.window[1] ? sent : 0;
      return {id: b.id, transit: sent - arrived, arrived, sent};
    });
    const source = frame <= first ? total : frame >= last ? 0 : Math.max(0, total - values.reduce((a,b) => a + b.sent, 0));
    return {source, branches: values.map(({id, transit, arrived}) => ({id, transit, arrived}))};
  };
}

type QueueJob = {id: string; arrives: number; serviceFrames: number};
/** A finite FIFO server (one occupied slot). Completion is computed from arrival
 * and service, not drawn early to exaggerate speed. Ready, queued, in-service,
 * done are mutually exclusive. Not a stochastic queue simulator. */
export function compileQueue(jobs: readonly QueueJob[]) {
  if (!jobs.length || new Set(jobs.map(j => j.id)).size !== jobs.length ||
      jobs.some(j => !unit(j.id) || !Number.isSafeInteger(j.arrives) || j.arrives < 0 ||
        !Number.isSafeInteger(j.serviceFrames) || j.serviceFrames <= 0)) throw Error('Invalid queue jobs');
  let free = 0;
  const scheduled = jobs.map((j, i) => ({...j, i})).sort((a,b) => a.arrives - b.arrives || a.i - b.i).map(j => {
    const start = Math.max(free, j.arrives), end = start + j.serviceFrames;
    if (!Number.isSafeInteger(end)) throw Error('Queue schedule exceeds frame range');
    free = end;
    return {...j, start, end};
  });
  return {endsAt: free, sample(frame: number) {
    frameCheck(frame);
    return scheduled.map(j => ({
      id: j.id, status: frame < j.arrives ? 'not-arrived' : frame < j.start ? 'waiting' : frame < j.end ? 'service' : 'done',
      fraction: clamp((frame - j.start) / j.serviceFrames), start: j.start, end: j.end,
    } as const));
  }};
}

/** Discrete evidence increments with explicit threshold and actuator lag.
 * Below threshold no actuator progress. Use only a justified threshold;
 * this is an illustrative decision rule, not evidence about human psychology. */
export function compileThreshold(increments: readonly {frame: number; amount: number}[], threshold: number, actuatorFrames: number) {
  if (!increments.length || !Number.isFinite(threshold) || threshold <= 0 ||
    !Number.isSafeInteger(actuatorFrames) || actuatorFrames < 2 ||
    increments.some(x => !Number.isSafeInteger(x.frame) || x.frame < 0 || !Number.isFinite(x.amount) || x.amount <= 0))
    throw Error('Invalid threshold plan');
  const events = increments.map(x => ({...x})).sort((a,b) => a.frame - b.frame);
  let accumulation = 0;
  let trigger: number | null = null;
  for (const e of events) {accumulation += e.amount; if (trigger === null && accumulation >= threshold) trigger = e.frame;}
  if (!Number.isFinite(accumulation)) throw Error('Threshold accumulation exceeds numeric range');
  if (trigger !== null && !Number.isSafeInteger(trigger + actuatorFrames)) throw Error('Actuator exceeds frame range');
  return (frame: number) => {
    frameCheck(frame);
    const value = events.filter(e => frame >= e.frame).reduce((a,e) => a + e.amount, 0);
    return {value, reached: trigger !== null && frame >= trigger, progress: trigger === null ? 0 : progress(frame, [trigger, trigger + actuatorFrames])};
  };
}

/** A bounded, authored negative-feedback demonstration. Measurements at one
 * cycle produce a correction in a later cycle; history is precomputed once,
 * never accumulated by the renderer. Parameter is illustrative, not PID tuning. */
export function compileFeedback(cfg: {initial: number; goal: number; gain: number; cycleFrames: number; cycles: number}) {
  const {initial, goal, gain, cycleFrames, cycles} = cfg;
  if (!finite(initial, goal, gain, goal-initial) || initial === goal || gain <= 0 || gain > 1 ||
    !Number.isSafeInteger(cycleFrames) || cycleFrames < 6 || !Number.isSafeInteger(cycles) || cycles < 1 || cycles > 1000 ||
    !Number.isSafeInteger(cycles*cycleFrames))
    throw Error('Invalid bounded feedback model');
  const measured = [initial];
  for (let i=0; i<cycles; i++) measured.push(measured[i] + gain * (goal - measured[i]));
  return {endsAt: cycles * cycleFrames, sample(frame: number) {
    frameCheck(frame);
    const i = Math.min(cycles, Math.floor(frame / cycleFrames)), local = frame - i * cycleFrames;
    const value = i === cycles ? measured[i] : measured[i] + (measured[i+1] - measured[i]) *
      progress(local, [Math.floor(cycleFrames / 3), cycleFrames]);
    return {cycle: i, measured: measured[i], error: goal - measured[i], value, target: goal, held: i === cycles};
  }};
}
