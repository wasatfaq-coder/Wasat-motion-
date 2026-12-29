import {A, type Assembly, type Item} from './assembly';
import {pointDistance3, validateBlueprintIntegrity, type BlueprintSheet, type Point3} from './blueprint-sheet';

// A seat check is a local geometric witness at a declared, named contact in a
// single already-placed Assembly snapshot. It proves neither the whole mating
// area nor collision-free movement, support, or that the object is visible.
// Hinge/pin/slide/flow records need separate contact-specific tests.
export const SEAT_SURFACE_EPSILON = 0.001; // kit units; not widened by a Blueprint's gap tolerance
const NORMAL_STEP = 0.001;
const SIDE_PROBE = 0.02;
const OPPOSING_NORMAL_DOT = -0.95;

type Shape = {name: string; kind: string; move?: Point3};
export interface SeatSolidBinding {
  partId: string;
  solidName: string; // exact recorder name e.g. "attentionBridge.top-deck"; no aliases/prefix matching
}
export interface SeatCheckReport {
  // `pass` means every declared seat was checked and passed at this snapshot.
  // A non-seat record remains unverified even when status is pass.
  status: 'pass' | 'fail' | 'not-applicable';
  seatIdsChecked: string[];
  unverifiedOtherContactIds: string[];
  issues: string[];
}

const populated = (s: unknown): s is string => typeof s === 'string' && s.trim().length > 0;
const dot = (a: Point3, b: Point3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const plus = (p: Point3, n: Point3, step: number): Point3 => [p[0]+step*n[0],p[1]+step*n[1],p[2]+step*n[2]];
const axes: Point3[] = [[1,0,0],[0,1,0],[0,0,1]];
const knownKinds = new Set(['prism','body','ball','box','tube']);
function distanceAt(shape: Shape,p: Point3): number {
  const d: unknown = A.sdf(shape,p);
  if (typeof d !== 'number' || !Number.isFinite(d)) throw Error('geometry has no finite signed distance');
  return d;
}

function outward(shape: Shape,p: Point3): Point3 {
  const g = axes.map(axis => (distanceAt(shape,plus(p,axis,NORMAL_STEP))-
    distanceAt(shape,plus(p,axis,-NORMAL_STEP)))/(2*NORMAL_STEP));
  const length = Math.hypot(...g);
  // A zero/degenerate gradient or insufficient interior/exterior depth is not a
  // trustworthy surface normal. Fail instead of inferring an axis from labels.
  if (length < 0.5 || !Number.isFinite(length)) throw Error('ambiguous surface normal');
  return [g[0]/length,g[1]/length,g[2]/length];
}

/** Check actual signed distances, opposing outward normals and a local material
 * exchange witness through the contact. Only static/rebuilt snapshots with no
 * additional SVG travel on the bound items are supported. Geometry in arbitrary
 * moved, hidden, replaced or extra SVG layers needs a separate pose adapter.
 */
export function verifyBlueprintSeatsAtSnapshot(sheet: BlueprintSheet, assembly: Assembly, bindings: readonly SeatSolidBinding[]): SeatCheckReport {
  const result: SeatCheckReport = {status:'fail',seatIdsChecked:[],unverifiedOtherContactIds:[],issues:[]};
  try {
    result.issues.push(...validateBlueprintIntegrity(sheet));
    result.unverifiedOtherContactIds = sheet.contacts.filter(c=>c.mode!=='seat').map(c=>c.id);
    const byPart = new Map<string,Shape>();
    const names = new Set<string>();
    const partIds = new Set(sheet.parts.map(p=>p.id));
    // Only recorder solids tied to actual drawable Assembly items qualify. A
    // raw R.solid() without an item, a route, or a guessed substring is not proof.
    const solids = assembly.R.solids as Shape[];
    const items = assembly.R.items as Item[];
    for (const binding of bindings) {
      if (!partIds.has(binding.partId) || byPart.has(binding.partId)) {
        result.issues.push(`Seat binding has unknown or duplicate part: ${binding.partId}`);continue;
      }
      if (!populated(binding.solidName) || names.has(binding.solidName)) {
        result.issues.push(`Seat binding has missing or reused exact solid name: ${binding.solidName}`);continue;
      }
      names.add(binding.solidName);
      const hits = solids.filter(s=>s.name===binding.solidName);
      if (hits.length!==1 || !knownKinds.has(hits[0].kind)) {
        result.issues.push(`Seat binding must resolve one actual supported solid: ${binding.solidName}`);continue;
      }
      const hit = hits[0];
      const owners=items.filter(item=>item.shapes.includes(hit));
      if (owners.length!==1 || !populated(owners[0].svg)) {
        result.issues.push(`Seat binding has no unique drawable owner: ${binding.solidName}`);continue;
      }
      if (hit.move?.some(v=>v!==0) || owners[0].move.some(v=>v!==0)) {
        result.issues.push(`Seat binding has unapplied SVG travel; rebuild at this pose: ${binding.solidName}`);continue;
      }
      byPart.set(binding.partId,hit);
    }
    if (result.issues.length) return result;
    const seats = sheet.contacts.filter(c=>c.mode==='seat');
    if (!seats.length) {result.status='not-applicable';return result;}
    for (const c of seats) {
      const a=byPart.get(c.fromPart),b=byPart.get(c.toPart);
      const fail=(m:string)=>result.issues.push(`Seat ${c.id}: ${m}`);
      if (!a || !b) {fail('missing exact solid binding for both endpoint parts');continue;}
      if (pointDistance3(c.fromPoint,c.toPoint)>Math.min(c.tolerance??0.25,SEAT_SURFACE_EPSILON)) {
        fail('endpoint separation exceeds seat surface epsilon');continue;
      }
      try {
        const da=distanceAt(a,c.fromPoint),db=distanceAt(b,c.toPoint);
        if (Math.abs(da)>SEAT_SURFACE_EPSILON || Math.abs(db)>SEAT_SURFACE_EPSILON) {
          fail(`declared point is inside/outside, not on both surfaces (signed distances ${da.toFixed(5)}, ${db.toFixed(5)})`);continue;
        }
        const na=outward(a,c.fromPoint),nb=outward(b,c.toPoint);
        if (dot(na,nb)>OPPOSING_NORMAL_DOT) {
          fail('outward surface normals do not oppose');continue;
        }
        const exterior=plus(c.fromPoint,na,SIDE_PROBE),interior=plus(c.fromPoint,na,-SIDE_PROBE);
        const exteriorB=plus(c.toPoint,nb,SIDE_PROBE),interiorB=plus(c.toPoint,nb,-SIDE_PROBE);
        const occupies=(shape:Shape,p:Point3)=>distanceAt(shape,p)<-SEAT_SURFACE_EPSILON;
        const clear=(shape:Shape,p:Point3)=>distanceAt(shape,p)>SEAT_SURFACE_EPSILON;
        // Both normal directions must exchange material locally: the outward
        // side of A is inside B and vice versa, without locally sharing volume.
        if (!clear(a,exterior) || !occupies(a,interior) || !occupies(b,exterior) || !clear(b,interior) ||
            !clear(b,exteriorB) || !occupies(b,interiorB) || !occupies(a,exteriorB) || !clear(a,interiorB)) {
          fail('no clear opposing local material witness');continue;
        }
        result.seatIdsChecked.push(c.id);
      } catch (e) {fail(String(e));}
    }
    if (!result.issues.length && result.seatIdsChecked.length===seats.length) result.status='pass';
  } catch(e) {result.issues.push(`Cannot verify seat geometry: ${String(e)}`);}
  return result;
}
