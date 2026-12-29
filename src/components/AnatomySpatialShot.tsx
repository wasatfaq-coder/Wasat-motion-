import {Kit} from '../lib/anatomy';
import {SvgLabel} from './SvgCopy';
import {COLORS as C,STROKE} from '../theme/tokens';
import {SAFE,ZONES} from '../theme/layout';
import type {svgSpatialView} from '../lib/anatomy-spatial-director';

/** Use once per scene's graphics band. Geometry, drawing and frame transform
 * must come from the same posed Assembly; its normal audit remains mandatory. */
export function SpatialShotArtwork({shot}:{shot:Pick<ReturnType<typeof svgSpatialView>,'view'>&{svg:string}}){
  return <>
    <defs>
      <linearGradient id="reveal-edge" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="white" stopOpacity="0"/><stop offset="0.06" stopColor="white"/>
        <stop offset="0.94" stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/>
      </linearGradient>
      <linearGradient id="reveal-side" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="white" stopOpacity="0"/><stop offset="0.06" stopColor="white"/>
        <stop offset="0.94" stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/>
      </linearGradient>
      <mask id="reveal-v"><rect x={SAFE.left} y={ZONES.graphicsTop+88} width={1080-SAFE.left-SAFE.right}
        height={ZONES.graphicsBottom-ZONES.graphicsTop-88} fill="url(#reveal-edge)"/></mask>
      <mask id="reveal-h"><rect x={SAFE.left} y={ZONES.graphicsTop+88} width={1080-SAFE.left-SAFE.right}
        height={ZONES.graphicsBottom-ZONES.graphicsTop-88} fill="url(#reveal-side)"/></mask>
    </defs>
    <g mask="url(#reveal-v)"><g mask="url(#reveal-h)"><g transform={shot.view.transform}><Kit svg={shot.svg}/></g></g></g>
  </>;
}
export function SpatialCallout({pin,label}:{pin:{x:number;y:number}|null;label:string}) {
  if(!pin)return null;
  if(!label.trim()||label.length>18)throw Error("Spatial callout must be a short verified label");
  const y=ZONES.graphicsTop+52;
  const x=SAFE.left+18;
  return <g pointerEvents="none">
    <path d={`M${pin.x} ${pin.y}L${pin.x} ${y+26}L${x+235} ${y+26}`} fill="none" stroke={C.inkSoft} strokeWidth={STROKE.secondary}/>
    <circle cx={pin.x} cy={pin.y} r={7} fill={C.fillLight} stroke={C.ink} strokeWidth={STROKE.secondary}/>
    <SvgLabel purpose="callout" x={x} y={y} fontSize={42} fill={C.ink}>{label}</SvgLabel>
  </g>;
}
