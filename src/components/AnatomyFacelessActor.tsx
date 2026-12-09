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
import type {Skel, V3} from '../lib/rig';

type PropLayers = {behind?: ReactNode; inFront?: ReactNode};
type ActorProps = {
  projection: Projection;
  pivot: V3;
  profile?: ActorProfile;
  outfit?: Outfit;
} & (
  {skeleton: Skel; state?: never; gripSolid?: never; prop?: never} |
  {skeleton?: never; state: TwoHandState; gripSolid: GripSolid; prop?: (state: TwoHandState, projection: Projection) => PropLayers}
);

/** The body, dress, and validated physical prop share one projected group. Optional prop layers are surface
 * details only, not a way to substitute a different actual solid. Renderer is SVG only. */
export function AnatomyFacelessActor({projection, pivot, profile=FACELESS_PROFILES.regular, outfit, ...mode}: ActorProps) {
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
      {mode.state&&mode.gripSolid&&<FacelessGripSolid frame={mode.state.prop} projection={projection} solid={mode.gripSolid}/>}
      {layers?.behind}
      <Kit svg={drawCharacter(skeleton, projection, outfit).svg} />
      {layers?.inFront}
    </g>
  );
}
