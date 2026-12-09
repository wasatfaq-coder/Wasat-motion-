import {Assembly, Item, Point3} from './assembly';

export type LinearTravel = {id: string; kind: string; vector?: number[]; members: string[]};
export type PartRow = {ids: string[]; mount: string};
type Shares = Record<string, number>;

/** Fixed 3D geometry with named translating groups. Use a geometry state sweep for rotating/deforming groups. */
export function linearMechanism(plan: {parts: PartRow[]; motion: LinearTravel[]}) {
  const planned = new Map(plan.parts.flatMap((row) => row.ids.map((id) => [id, row] as const)));
  const byPart = new Map<string, {piece: string; vector: Point3}>();
  for (const travel of plan.motion) {
    if (travel.kind !== 'translate' || travel.vector?.length !== 3 || !travel.vector.every(Number.isFinite)) {
      throw new Error(`${travel.id}: linearMechanism needs a valid 3D travel vector`);
    }
    const vector = travel.vector as Point3;
    for (const id of travel.members) byPart.set(id, {piece: travel.id, vector});
  }
  const position = (id: string, home: Point3, state: Shares = {}): Point3 => {
    const group = byPart.get(id);
    const share = group ? Math.min(1, Math.max(0, state[group.piece] ?? 0)) : 0;
    return group ? home.map((p, index) => p + share * group.vector[index]) as Point3 : home;
  };
  return {
    position,
    options(id: string, sweep: boolean) {
      const row = planned.get(id);
      if (!row) throw new Error(`unplanned assembly part: ${id}`);
      const group = byPart.get(id);
      return {
        ground: row.mount === 'ground',
        ...(!sweep && group ? {piece: group.piece, move: group.vector} : {}),
      };
    },
    assertBuilt(assembly: Assembly) {
      const prefix = `${assembly.name}.`;
      const items = (assembly.R.items as Item[]);
      const names = new Set([...assembly.R.solids, ...assembly.R.routes].map((solid: {name: string}) => solid.name.slice(prefix.length)));
      for (const id of planned.keys()) if (!names.has(id)) throw new Error(`part appears in craft but not in geometry: ${id}`);
      for (const id of names) if (!planned.has(id)) throw new Error(`geometry has no craft entry: ${id}`);
      for (const item of items) {
        const id = (item.route ?? item.name).slice(prefix.length);
        const travel = byPart.get(id);
        if (item.piece !== (travel?.piece ?? '') || item.move.some((v, i) => v !== (travel?.vector[i] ?? 0))) {
          throw new Error(`visible geometry not attached to its planned moving group: ${id}`);
        }
      }
    },
  };
}
