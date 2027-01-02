import {Kit} from '../lib/anatomy';
import {SvgLabel} from './SvgCopy';
import {COLORS as C,STROKE} from '../theme/tokens';
import {SAFE,ZONES} from '../theme/layout';
import type {svgSpatialView} from '../lib/anatomy-spatial-director';

/** Use once per scene's graphics band. Geometry, drawing and frame transform
 * must come from the same posed Assembly; its normal audit remains mandatory. */
export function SpatialShotArtwork({shot}:{shot:Pick<ReturnType<typeof svgSpatialView>,'view'>&{svg:string}}){
  const x=SAFE.left,y=ZONES.graphicsTop+88;
  const w=1080-SAFE.left-SAFE.right,h=ZONES.graphicsBottom-y;
  // A rectangular clip avoids compositing the whole artwork through two
  // nested raster mask surfaces. At phone scale that path changed edge
  // colours (up to 4 RGB levels) between identical seeks in Chromium.
  // StudyFrame's paper is opaque; overpainting only the edge bands with
  // paper has the same fade while keeping the interior vector draw direct.
  return <>
    <defs>
      <clipPath id="reveal-clip" clipPathUnits="userSpaceOnUse">
        <rect x={x} y={y} width={w} height={h}/>
      </clipPath>
      <linearGradient id="reveal-paper-top" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={C.bg}/><stop offset="1" stopColor={C.bg} stopOpacity="0"/>
      </linearGradient>
      <linearGradient id="reveal-paper-bottom" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={C.bg} stopOpacity="0"/><stop offset="1" stopColor={C.bg}/>
      </linearGradient>
      <linearGradient id="reveal-paper-left" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor={C.bg}/><stop offset="1" stopColor={C.bg} stopOpacity="0"/>
      </linearGradient>
      <linearGradient id="reveal-paper-right" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor={C.bg} stopOpacity="0"/><stop offset="1" stopColor={C.bg}/>
      </linearGradient>
    </defs>
    <g clipPath="url(#reveal-clip)"><g transform={shot.view.transform}><Kit svg={shot.svg}/></g></g>
    <rect x={x} y={y} width={w} height={h*0.06} fill="url(#reveal-paper-top)" pointerEvents="none"/>
    <rect x={x} y={y+h*0.94} width={w} height={h*0.06} fill="url(#reveal-paper-bottom)" pointerEvents="none"/>
    <rect x={x} y={y} width={w*0.06} height={h} fill="url(#reveal-paper-left)" pointerEvents="none"/>
    <rect x={x+w*0.94} y={y} width={w*0.06} height={h} fill="url(#reveal-paper-right)" pointerEvents="none"/>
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
