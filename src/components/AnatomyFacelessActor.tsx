import type {ReactNode} from 'react';
import {iso} from '../vendor/anatomy/iso-kit';
import type {Projection} from '../vendor/anatomy/iso-kit';
import {Kit} from '../lib/anatomy';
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
  {skeleton: Skel; state?: never; prop?: never} |
  {skeleton?: never; state: TwoHandState; prop: (state: TwoHandState, projection: Projection) => PropLayers}
);

/** The body, dress, prop and contact fixture share one projected group. Author prop layers at the actual depth:
 * hide far handles behind the palms; put only explicitly nearer surfaces inFront. Renderer is SVG only. */
export function AnatomyFacelessActor({projection, pivot, profile=FACELESS_PROFILES.regular, outfit, ...mode}: ActorProps) {
  const silhouette = profileSpace(profile, iso(pivot, projection));
  if (mode.state && outfit?.tool && outfit.tool !== 'none')
    throw new Error('Faceless actor cannot combine a two-hand prop and a built-in single-hand tool');
  const skeleton = mode.state?.skeleton ?? mode.skeleton;
  if (!skeleton) throw new Error('Faceless actor needs a rig pose or a two-hand state');
  const layers = mode.state ? mode.prop(mode.state, projection) : null;
  return (
    <g className="ns" transform={silhouette.transform}>
      {layers?.behind}
      <Kit svg={drawCharacter(skeleton, projection, outfit).svg} />
      {layers?.inFront}
    </g>
  );
}
