import {revealGeometry,focusParts,revealEnvelopes} from '../../src/lib/anatomy-spatial-reveal';
import {corners,solidBounds,svgSpatialView,calloutAnchor} from '../../src/lib/anatomy-spatial-director';
import {spatialRevealPose} from './SpatialReveal';
import {spatialAnchor,graphicsRect} from './layers';
import {world} from './spatial-director';
import type {Point3} from '../../src/lib/assembly';
export function spatialWitnesses(frame:number){
  const built=revealGeometry(frame);
  const svg=svgSpatialView(built.assembly,focusParts,built.detail,revealEnvelopes);
  const spatial=spatialRevealPose(frame,built);
  if(!spatial.pin||!calloutAnchor(svg.solids,built.owner,built.anchor,svg.towardCamera,svg.toScreen))throw Error("Hidden authored callout at "+frame);
  const s=svg.solids.find(p=>p.name==='cutaway.gear.out');
  if(!s)throw Error('Missing driven gear witness');
  const points=corners(solidBounds(s));
  const rect={...graphicsRect,top:graphicsRect.top+88,height:graphicsRect.height-88};
  const bounds=(project:(p:Point3)=>readonly [number,number])=>{
    const ps=points.map(project);
    return [Math.floor(Math.min(...ps.map(p=>p[0]))/3)-5,Math.floor(Math.min(...ps.map(p=>p[1]))/3)-5,
      Math.ceil(Math.max(...ps.map(p=>p[0]))/3)+5,Math.ceil(Math.max(...ps.map(p=>p[1]))/3)+5] as const;
  };
  return {svg:bounds(svg.toScreen),three:bounds(p=>{const a=spatialAnchor(rect,spatial.view,world(p));return [a.x,a.y];})};
}
