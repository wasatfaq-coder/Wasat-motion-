import {Assembly, K, type Point3} from './assembly';
import {linearMechanism} from './mechanism-craft';
import {resolveOrder} from './depth';
import {roomProjection} from './room-projection';
import type {TrajectoryDescriptor, TranslationGroup} from './blueprint-contact-trajectory';

export type Cell = {
  kind: 'compact' | 'lift' | 'gate' | 'reveal';
  count: number;
  levels?: readonly number[];
  op: string;
  action: string;
  effect: string;
  drive: string;
};
type Surface = 'paper' | 'steel' | 'iron' | 'signal' | 'pin' | 'lamp';
type Block = {
  id: string;
  mount: string;
  purpose: string;
  at: Point3;
  size: Point3;
  surface: Surface;
  group?: string;
};
type Stroke = TranslationGroup & {vector: Point3; action: string; result: string};
type Phase = (p: number) => number;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));
const offset = (a: Point3, b: Point3, f = 1) => a.map((v, i) => v + b[i] * f) as Point3;
const epsilon = 1e-6;
type Box = {at: Point3; size: Point3};
const intervals = (a: Box, b: Box) =>
  a.at.map((x, i) => [Math.max(x, b.at[i]), Math.min(x + a.size[i], b.at[i] + b.size[i])]);
export function contactPort(a: Box, b: Box): Point3 {
  const spans = intervals(a, b);
  if (spans.some(([lo, hi]) => lo > hi + epsilon) || spans.filter(([lo, hi]) => hi - lo < epsilon).length !== 1)
    throw Error('missing face contact or penetration');
  return spans.map(([lo, hi]) => (lo + hi) / 2) as Point3;
}
export function checkEnvelopes(parts: (Box & {id: string})[]) {
  for (const [i, p] of parts.entries()) {
    if (
      p.size.some((v) => !Number.isFinite(v) || v <= 0) ||
      p.at.some((v) => !Number.isFinite(v)) ||
      p.at[2] < -epsilon
    )
      throw Error('invalid dimensions or below ground: ' + p.id);
    for (let j = 0; j < i; j++) {
      const q = parts[j];
      if (intervals(p, q).every(([lo, hi]) => hi - lo > epsilon))
        throw Error('interference ' + p.id + ' / ' + q.id);
    }
  }
}

// Graduations are on the housing itself. They never represent a sourced scale.
function surfaceMarks(id: string, [x, y, z]: Point3, [w, d, h]: Point3, P: K.Projection) {
  const line = (a: Point3, b: Point3) => K.lineSvg(K.pathOf([K.iso(a, P), K.iso(b, P)]), {tone: 'lo'});
  if (id.endsWith('-back') && h > 50)
    return Array.from({length: 11}, (_, n) => {
      const t = z + 6 + n * 5;
      return line([x + w - 1, y + d, t], [x + w - (n % 2 ? 3 : 5), y + d, t]);
    }).join('');
  if (id.endsWith('-fin'))
    return [3, 6, 9].map((n) => line([x + w, y + 3, z + h - n], [x + w, y + d - 3, z + h - n])).join('');
  if (id.endsWith('-post') || id.endsWith('-pillar'))
    return [-2, 2].map((n) => line([x + w / 2 + n, y + d, z + 4], [x + w / 2 + n, y + d, z + h - 4])).join('');
  if (id.endsWith('-front'))
    return Array.from({length: 21}, (_, n) =>
      line([x + 8 + n * 4, y + d, z + h - 1], [x + 8 + n * 4, y + d, z + h - (n % 5 ? 2.3 : 4)]),
    ).join('');
  return '';
}

// All dimensions in kit units. One work bed, one timeline, no independent SVG animation.
export function makeInvention(id: string, cells: Cell[], limit: string, azimuth = 45, semanticParts?: readonly string[]) {
  if (!Number.isFinite(azimuth)) throw Error('invalid view angle');
  if (!/^[a-z][a-z0-9-]*$/.test(id) || !cells.length || !limit.trim()) throw Error('empty design');
  const parts: Block[] = [],
    drives: Stroke[] = [],
    laws = new Map<string, Phase>();
  const depth = 58 * cells.length;
  const lights = new Map<string, (phase: number) => boolean>();
  const pushPairs: [string, string][] = [];
  const base: Block = {
    id: 'bed',
    at: [-56, -depth / 2, 0],
    size: [112, depth, 5],
    surface: 'iron',
    mount: 'ground',
    purpose: 'Несёт все кассеты на общей плоскости',
  };
  parts.push(base);
  for (const [i, cell] of cells.entries()) {
    const {kind, count, op} = cell;
    if (!Number.isInteger(count) || count < 3 || count > 5)
      throw Error('number of elements outside module capacity');
    const prefix = 'c' + i + '-',
      y0 = 58 * i - depth / 2 + 29;
    const name = (s: string) => prefix + s;
    function stroke(label: string, guide: string, vector: Point3, run: Phase, action: string, result: string) {
      const group = name(label);
      drives.push({id: group, kind: 'translate', members: [], guide: name(guide), vector, action, result});
      laws.set(group, (p) => run(clamp(p * cells.length - i)));
      return group;
    }
    function block(
      key: string,
      on: string,
      at: Point3,
      size: Point3,
      purpose: string,
      surface: Surface = 'paper',
      group?: string,
    ) {
      const part = {
        id: name(key),
        at: offset(at, [0, y0, 0]),
        size,
        purpose,
        surface,
        mount: on === 'bed' ? on : name(on),
        group,
      };
      parts.push(part);
      if (group) drives.find((m) => m.id === group)!.members.push(part.id);
    }
    function stud(key: string, on: string, x: number, y: number, z: number, r = 1.6, group?: string) {
      block(key, on, [x - r, y - r, z], [2 * r, 2 * r, 1.3], 'Фиксирует посадку узла ' + on, 'pin', group);
    }
    block('pan', 'bed', [-54, -27, 5], [108, 54, 3], 'Центрирует сменную кассету на станине', 'steel');
    for (const x of [-49, 49])
      for (const y of [-22, 22]) {
        const tag = 'lug' + (x + 50) + '-' + (y + 23);
        block(tag, 'pan', [x - 3, y - 3, 8], [6, 6, 1.4], 'Распределяет нагрузку под головкой крепления', 'iron');
        stud(tag + '-bolt', tag, x, y, 9.4);
      }
    if (kind === 'lift') {
      const pitch = 92 / count;
      block('manifold', 'pan', [-48, -17, 8], [96, 34, 6], 'Подаёт давление в измерительные каналы', 'iron');
      for (let j = 0; j < count; j++) {
        const x = (j - (count - 1) / 2) * pitch;
        const label = 'meter-' + j,
          guide = label + '-back',
          w = pitch - 5;
        const fall = ['decay', 'evict'].includes(op);
        if (cell.levels && (cell.levels.length !== count || !cell.levels.every((v) => v > 0 && v <= 1)))
          throw Error('invalid travel levels');
        const height = cell.levels
          ? 44 * cell.levels[j]
          : op === 'copy' || op === 'sync' || op === 'repeat'
            ? 30
            : 12 + (32 * (fall ? count - 1 - j : j)) / (count - 1);
        const group = stroke(
          label,
          label + '-runner',
          [0, 0, height],
          (t) => ease((t - 0.05 - (op === 'sync' ? 0 : j * 0.07)) / 0.58),
          cell.drive,
          cell.effect,
        );
        block(
          label + '-runner',
          guide,
          [x - 1.6, -8, 14],
          [3.2, 2, 62],
          'Передаёт ход магнитной каретке по линейной оси',
          'iron',
        );
        block(guide, 'manifold', [x - w / 2, -13, 14], [w, 5, 62], 'Ограничивает ось хода мерного штока', 'steel');
        block(
          label + '-cap',
          guide,
          [x - w / 2, -13, 76],
          [w, 5, 2],
          'Закрывает верхний торец направляющей',
          'iron',
        );
        stud(label + '-bolt', label + '-cap', x, -10.5, 78);
        block(
          label + '-stem',
          label + '-runner',
          [x - 4, -6, 14],
          [8, 11, 11],
          'Скользит задней гранью по линейному приводу',
          'iron',
          group,
        );
        block(
          label + '-head',
          label + '-stem',
          [x - w / 2, -6, 25],
          [w, 16, 5],
          'Показывает мерный ход в канале ' + (j + 1),
          'paper',
          group,
        );
        block(
          label + '-button',
          label + '-head',
          [x - 5, -4, 30],
          [10, 10, 3],
          'Отмечает достигнутый уровень на головке',
          'lamp',
          group,
        );
        block(
          label + '-feed',
          'manifold',
          [x - 4, 9, 14],
          [8, 6, 3],
          'Подключает привод к распределительной плите',
          'steel',
        );
        stud(label + '-plug', label + '-feed', x, 12, 17);
      }
    } else if (kind === 'compact' || kind === 'gate') {
      block('rail', 'pan', [-48, -11, 8], [96, 22, 4], 'Направляет башмаки по оси толкателя', 'steel');
      for (const side of [-1, 1]) {
        const y = side * 13,
          key = side < 0 ? 'rear' : 'front';
        block(key, 'pan', [-48, y - 2, 8], [96, 4, 6], 'Ограничивает боковое смещение кареток', 'iron');
        for (const x of [-44, 44]) stud(key + (x + 45), key, x, y, 14, 1.2);
      }
      const stop = kind === 'gate' ? 42 : 40;
      block('stop', 'rail', [stop, -10, 12], [48 - stop, 20, 10], 'Ограничивает предельный ход по оси', 'iron');
      stud('stop-pin', 'stop', (48 + stop) / 2, 0, 22);
      const shutter = kind === 'gate',
        closing = op === 'block';
      const gap = (stop + 46 - 14 - count * 8) / (count + 1);
      const travel = shutter ? (closing ? 26 : 74) : gap * (count + 1);
      const driver = (t: number) =>
        ease(shutter ? (closing ? (t - 0.04) / 0.45 : (t - 0.6) / 0.33) : (t - 0.035) / 0.865);
      const feed = stroke('feed', 'rail', [travel, 0, 0], driver, cell.drive, cell.effect);
      block(
        'shoe',
        'rail',
        [-46, -11, 12],
        [14, 22, 5],
        'Направляет подвижную часть линейного двигателя',
        'steel',
        feed,
      );
      block('motor', 'shoe', [-45, -9, 17], [10, 18, 10], 'Передаёт усилие на нажимную плиту', 'iron', feed);
      block('plate', 'shoe', [-35, -10, 17], [3, 20, 12], 'Даёт опорную поверхность для толчка', 'paper', feed);
      block('lens', 'motor', [-44, -4, 27], [8, 8, 2], 'Отмечает рабочую каретку в движении', 'lamp', feed);
      if (!shutter) {
        for (let j = 0; j < count; j++) {
          const x = -32 + gap * (j + 1) + 8 * j,
            label = 'leaf-' + j;
          const slack = (j + 1) * gap,
            group = stroke(
              'push-' + j,
              'rail',
              [travel - slack, 0, 0],
              (t) => clamp((driver(t) * travel - slack) / (travel - slack)),
              'Соседняя плита касается башмака',
              'Зазор закрывается до упора',
            );
          block(
            label,
            'rail',
            [x, -11, 12],
            [8, 22, 5],
            'Сдвигается только при касании предыдущего башмака',
            'iron',
            group,
          );
          block(
            label + '-fin',
            label,
            [x + 0.75, -9, 17],
            [6.5, 18, 18],
            'Представляет один элемент собираемого пакета',
            'paper',
            group,
          );
          block(
            label + '-lip',
            label + '-fin',
            [x + 0.75, -9, 35],
            [6.5, 18, 2],
            'Фиксирует верхнюю кромку пластины',
            'steel',
            group,
          );
          pushPairs.push([name(j ? 'leaf-' + (j - 1) : 'shoe'), name(label)]);
        }
      } else {
        for (const side of [-1, 1]) {
          const y = side < 0 ? -21 : 15,
            tag = side < 0 ? 'post' : 'pillar';
          block(tag, 'pan', [-6, y, 8], [12, 6, 58], 'Удерживает вертикальный затвор над путём', 'steel');
          block(tag + '-foot', tag, [-9, y, 8], [3, 6, 8], 'Боковой упор стойки на плите', 'iron');
          stud(tag + '-pin', tag + '-foot', -7.5, y + 3, 16, 1);
        }
        block('bridge', 'post', [-6, -21, 66], [12, 42, 5], 'Замыкает силовую раму привода', 'iron');
        for (const y of [-18, 18]) stud('tie' + (y + 19), 'bridge', 0, y, 71);
        block('panel', 'bridge', [-5, -16, 71], [10, 32, 5], 'Считывает состояние входных каналов', 'steel');
        for (let n = 0; n < count; n++) {
          const tag = 'contact-' + n;
          block(
            tag,
            'panel',
            [-2.5, -15 + ((n + 0.5) * 30) / count - 2.5, 76],
            [5, 5, 2],
            'Показывает срабатывание входа ' + (n + 1),
            'lamp',
          );
          lights.set(name(tag), (phase) => clamp(phase * cells.length - i) >= ((n + 1) * 0.31) / count);
        }
        const latch = stroke(
          'lift',
          'post',
          [0, 0, closing ? -32 : 32],
          (t) => ease((t - (closing ? 0.52 : 0.31)) / 0.28),
          'Сервопривод сдвигает запорную планку',
          closing ? 'Проход закрыт' : 'Проход становится свободным',
        );
        const z = closing ? 46 : 14;
        block('lock', 'post', [-4, -15, z], [8, 30, 11], 'Перекрывает путь до выхода из паза', 'paper', latch);
        block(
          'lock-cap',
          'lock',
          [-4, -15, z + 11],
          [8, 30, 3],
          'Усиливает кромку подвижной планки',
          'iron',
          latch,
        );
        for (const y of [-11, 11]) stud('lock-pin' + (y + 12), 'lock-cap', 0, y, z + 14, 1.5, latch);
      }
    } else if (kind === 'reveal') {
      block('tray', 'pan', [-46, -18, 8], [92, 36, 6], 'Закрывает основание под смотровым окном', 'iron');
      block('memory', 'tray', [-16, -12, 14], [32, 24, 2], 'Хранит метку под закрытыми створками', 'paper');
      block('mark', 'memory', [-9, -9, 16], [18, 18, 2], 'Показывает ранее скрытое состояние', 'lamp');
      for (const side of [-1, 1]) {
        const y = side < 0 ? -18 : 12,
          k = side < 0 ? 'back' : 'edge';
        block(k, 'tray', [-46, y, 14], [92, 6, 6], 'Несёт нижнюю плоскость створок на всём ходу', 'steel');
        for (const x of [-43, 43]) stud(k + (x + 44), k, x, y + 3, 20);
        const leaf = side < 0 ? 'left' : 'right',
          x = side < 0 ? -20 : 0;
        const g = stroke(
          leaf,
          'back',
          [side * 19, 0, 0],
          (t) => ease((t - (side < 0 ? 0.06 : 0.14)) / 0.71),
          cell.drive,
          cell.effect,
        );
        block(
          leaf + '-door',
          'back',
          [x, -18, 20],
          [20, 36, 4],
          'Сдвигается вдоль кромок смотрового окна',
          'paper',
          g,
        );
        block(
          leaf + '-rib',
          leaf + '-door',
          [x + 6, -16, 24],
          [8, 32, 5],
          'Передаёт ход от привода на обе кромки',
          'steel',
          g,
        );
        for (const y of [-12, 12]) stud(leaf + (y + 13), leaf + '-rib', x + 10, y, 29, 1.5, g);
        stud(leaf + '-pin', leaf + '-pull', x + 10, 0, 38, 2, g);
        block(
          leaf + '-pull',
          leaf + '-rib',
          [x + 6, -7, 29],
          [8, 14, 9],
          'Захват независимой створки для раздвижения',
          'iron',
          g,
        );
      }
    } else throw Error('unknown working principle');
  }
  const byId = new Map(parts.map((p) => [p.id, p]));
  const parent = (p: Block) => byId.get(p.mount)!;
  const sliding = (p: Block) => !!p.group && p.group !== parent(p).group;
  const claims=semanticParts===undefined?undefined:new Set(semanticParts);
  if(claims&&(!claims.size||claims.size!==semanticParts!.length||[...claims].some(id=>!byId.has(id))))
    throw Error('semantic mapping must identify actual distinct generated material parts');
  // The optional author mapping replaces suggested technical witness IDs. The
  // preview may suggest candidates, but never invents factual part meanings.
  const craft = {
    limit,
    parts: parts.map((p) => ({
      ids: [p.id],
      mount: p.mount,
      purpose: p.purpose,
      ...((claims?claims.has(p.id):p.surface === 'lamp' || /-(shoe|lock|fin|head|door)$/.test(p.id)) ? {claim: p.id} : {}),
    })),
    motion: drives,
  };
  const motion = linearMechanism(craft);
  // A missing input holds the gate and inhibits each subsequent stage.
  const effectivePhase = (phase: number, signals: readonly number[]) => {
    if (!(phase >= 0 && phase <= 1)) throw Error('invalid phase');
    for (const [i, c] of cells.entries()) {
      const n = signals[i] ?? c.count;
      if (!Number.isInteger(n) || n < 0 || n > c.count) throw Error('invalid input count');
      if (c.kind === 'gate' && n < c.count)
        return Math.min(phase, (i + ((n + 0.5) * 0.31) / c.count) / cells.length);
    }
    return phase;
  };
  const shares = (phase: number, signals: readonly number[] = []) => {
    phase = effectivePhase(phase, signals);
    return Object.fromEntries([...laws].map(([key, f]) => [key, f(phase)])) as Record<string, number>;
  };
  const at = (p: Block, state: Record<string, number>) => motion.position(p.id, p.at, state);
  const port = (p: Block, state: Record<string, number>) =>
    contactPort({at: at(p, state), size: p.size}, {at: at(parent(p), state), size: parent(p).size});
  const descriptor: TrajectoryDescriptor = {
    sheet: {
      objectId: id,
      kind: 'mechanism',
      units: 'kit',
      bounds: {width: 112, depth, height: 81},
      sources: [{id: 'design', view: 'working elevation', ref: id + '.craft.json'}],
      simplificationLimit: limit,
      parts: parts.map((p) => ({id: p.id, dimensions: p.size, mount: p.mount, purpose: p.purpose})),
      contacts: parts
        .slice(1)
        .map((p) => ({
          id: p.id,
          fromPart: p.id,
          toPart: p.mount,
          mode: sliding(p) ? 'slide' : 'seat',
          fromPoint: port(p, {}),
          toPoint: port(p, {}),
        })),
    },
    bindings: parts.map((p) => ({partId: p.id, solidName: id + '.' + p.id})),
    pointsAt(phase, key) {
      const point = port(byId.get(key)!, shares(phase));
      return {fromPoint: point, toPoint: point};
    },
  };
  function check(state: Record<string, number>) {
    for (const d of drives) if (!(state[d.id] >= 0 && state[d.id] <= 1)) throw Error('invalid stroke ' + d.id);
    checkEnvelopes(parts.map((p) => ({...p, at: at(p, state)})));
    for (const p of parts.slice(1)) port(p, state);
    for (const [a, b] of pushPairs) {
      const u = byId.get(a)!,
        v = byId.get(b)!;
      if (state[v.group!] > 0 && Math.abs(at(u, state)[0] + u.size[0] - at(v, state)[0]) > epsilon)
        throw Error('unpowered motion ' + b);
    }
  }
  const P = roomProjection(5, azimuth);
  function build(phase?: number) {
    const A = new Assembly(id, P, {role: 'mechanism'});
    const state = shares(phase ?? 0);
    check(state);
    for (const p of parts) {
      const [x, y, z] = at(p, state),
        [w, d, h] = p.size;
      const opts = {
        ...motion.options(p.id, phase !== undefined),
        lit: lights.get(p.id)?.(phase ?? 0) ?? (p.surface === 'signal' || p.surface === 'lamp'),
        className: p.surface === 'iron' || p.surface === 'pin' ? 'cl-dark' : p.surface === 'steel' ? 'cl-mid' : '',
      };
      if (p.surface === 'pin' || p.surface === 'lamp')
        A.cyl(p.id, x + w / 2, y + d / 2, w / 2, z, h, {
          ...opts,
          bevel: 0.22,
          over:
            p.surface === 'pin'
              ? K.lineSvg(K.lineOnTop([x + w * 0.25, y + d / 2], [x + w * 0.75, y + d / 2], z + h, P), {
                  tone: 'lo',
                })
              : '',
        });
      else
        A.slab(p.id, {x, y, w, d, r: Math.min(w / 7, d / 7, 2)}, z, h, {
          ...opts,
          over: surfaceMarks(p.id, [x, y, z], p.size, P),
          steps: 4,
          bevel: Math.min(h / 5, 0.5),
          shadow: p.mount === 'ground' ? 'hero' : undefined,
        });
    }
    const plan = resolveOrder(
      A.R.items.map((item: {key: number; name: string; shapes: unknown[]}) => ({
        key: item.key,
        name: item.name,
        shapes: item.shapes,
        fixed: false,
      })),
      P,
    );
    if (plan.conflicts.length) throw Error(plan.conflicts.join(', '));
    plan.order.forEach((i, key) => {
      A.R.items[i].key = key;
    });
    return A;
  }
  const MECHANISM = build();
  motion.assertBuilt(MECHANISM);
  const pose = (phase: number, signals: readonly number[] = []) => build(effectivePhase(phase, signals));
  const layer = (p: Block) => id + '/' + p.id;
  function motionSpec(scene: string, frames: number) {
    if (!Number.isSafeInteger(frames) || frames < 2) throw Error('invalid scene duration');
    const end = (p: Block, point: Point3) => ({
      part: layer(p),
      shape: id + '.' + p.id,
      anchor: offset(point, p.at, -1),
    });
    const joints = parts.slice(1).map((p) => {
      const point = port(p, {}),
        d = drives.find((m) => m.id === p.group);
      const length = d ? Math.hypot(...d.vector) : 0;
      return {
        parent: end(parent(p), point),
        child: end(p, point),
        ...(sliding(p)
          ? {kind: 'slide', axis: d!.vector.map((v) => v / length), min: 0, max: length}
          : {kind: 'fixed'}),
      };
    });
    return {
      id: scene,
      frames,
      fps: 60,
      joints,
      pose(frame: number) {
        const phase = frame / (frames - 1),
          state = shares(phase);
        return {
          assembly: pose(phase),
          bodies: Object.fromEntries(
            parts.map((p) => [layer(p), {origin: at(p, state), x: [1, 0, 0], y: [0, 1, 0]}]),
          ),
        };
      },
    };
  }
  const mounts = parts.map((p) => ({
    layer: id,
    part: p.id,
    modelParts: [p.id],
    purpose: p.purpose,
    dynamic: !!p.group,
    mount:
      p.mount === 'ground'
        ? {relation: 'base'}
        : {relation: sliding(p) ? 'slide' : 'fixed', target: layer(parent(p))},
  }));
  const span=(axis:number)=>Math.max(...parts.map(p=>p.at[axis]+p.size[axis]+Math.max(0,drives.find(m=>m.id===p.group)?.vector[axis]??0)))-
    Math.min(...parts.map(p=>p.at[axis]+Math.min(0,drives.find(m=>m.id===p.group)?.vector[axis]??0)));
  const dimensions={width:span(0),depth:span(1),height:span(2),unit:'kit-unit' as const};
  return {
    MECHANISM,
    dimensions,
    craft,
    parts,
    shares,
    check,
    pose,
    motionSpec,
    mounts,
    stateSweep: {work: pose},
    contactTrajectory: {work: descriptor},
  };
}
