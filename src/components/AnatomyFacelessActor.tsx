import type {ReactNode} from 'react';
import {iso} from '../vendor/anatomy/iso-kit';
import type {Projection} from '../vendor/anatomy/iso-kit';
import {Kit} from '../lib/anatomy';
import {assertGripSolid,GripSolid} from '../lib/anatomy-grip-solid';
import {FacelessGripSolid} from './FacelessGripSolid';
import {drawCharacter} from '../lib/character';
import type {Outfit} from '../lib/character';
import {FACELESS_PROFILES, profileSpace} from '../lib/anatomy-faceless-actions';
import type {ActorProfile, TwoHandState} from '../lib/anatomy-faceless-actions';
import {solePoints, type Skel, type V3} from '../lib/rig';

type PropLayers = {behind?: ReactNode; inFront?: ReactNode};
type ActorProps = {
  projection: Projection;
  pivot: V3;
  floorZ?: number; // opt in only on a known flat bearing surface
  profile?: ActorProfile;
  outfit?: Outfit;
} & (
  {skeleton: Skel; state?: never; gripSolid?: never; prop?: never} |
  {skeleton?: never; state: TwoHandState; gripSolid: GripSolid; prop?: (state: TwoHandState, projection: Projection) => PropLayers}
);

// Separate heel and forefoot contacts. Project onto the floor, fading each
// segment as the corresponding part of the articulated sole lifts.
export function footContacts(s: Skel, projection: Projection, floor: number) {
  return (['L', 'R'] as const).flatMap(side => {
    const {yaw, pitch, toe} = s.foot[side];
    const {heel, ball, tip} = solePoints(s.ankle[side], yaw, pitch, toe);
    return [heel, ball, tip].map(([x, y, z], i) => {
      const opacity = Math.exp(-Math.max(0, z - floor) / 1.3);
      const points = Array.from({length: 16}, (_, k) => {
        const angle = k * Math.PI / 8;
        const u = (i === 2 ? 2 : 3.35) * Math.cos(angle);
        const v = 2.85 * Math.sin(angle);
        return iso([x + u * Math.cos(yaw) - v * Math.sin(yaw), y + u * Math.sin(yaw) + v * Math.cos(yaw), floor], projection);
      });
      return {id: side + i, opacity, points};
    });
  });
}

/** The body, dress, and validated physical prop share one projected group. Optional prop layers are surface
 * details only, not a way to substitute a different actual solid. Renderer is SVG only. */
export function AnatomyFacelessActor({projection, pivot, floorZ, profile=FACELESS_PROFILES.regular, outfit, ...mode}: ActorProps) {
  const silhouette = profileSpace(profile, iso(pivot, projection));
  if (mode.state && outfit?.tool && outfit.tool !== 'none')
    throw new Error('Faceless actor cannot combine a two-hand prop and a built-in single-hand tool');
  const skeleton = mode.state?.skeleton ?? mode.skeleton;
  if (!skeleton) throw new Error('Faceless actor needs a rig pose or a two-hand state');
  if(mode.state) {
    if(!mode.gripSolid)throw new Error('Faceless actor needs the authored solid and both handle surfaces, not just palm coordinates');
    assertGripSolid(mode.state,mode.gripSolid);
  }
  const layers = mode.state ? mode.prop?.(mode.state, projection) : null;
  return (
    <g className="ns" transform={silhouette.transform}>
      {floorZ !== undefined && footContacts(skeleton, projection, floorZ).map(({id, opacity, points}) =>
        <g key={id} opacity={opacity}><polygon className="iso-halo" stroke="none" points={points.join(' ')} /></g>)}
      {mode.state&&mode.gripSolid&&<FacelessGripSolid frame={mode.state.prop} projection={projection} solid={mode.gripSolid}/>}
      {layers?.behind}
      <Kit svg={drawCharacter(skeleton, projection, outfit).svg} />
      {layers?.inFront}
    </g>
  );
}
