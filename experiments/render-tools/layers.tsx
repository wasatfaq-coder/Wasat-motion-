import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {Euler, OrthographicCamera, Vector3} from 'three';
import {useFrame} from '@react-three/fiber';
import {useCurrentFrame} from 'remotion';
import {SAFE, ZONES} from '../../src/theme/layout';
import {FORMAT} from '../../src/theme/format';

export type Rect = Readonly<{left: number; top: number; width: number; height: number}>;
export type Point3 = readonly [number, number, number];
export type FixedView = Readonly<{zoom: number; rotation: Point3; offset?: Point3}>;

// Full-frame coordinates so SVG callouts and renderer layers share one origin.
export const graphicsRect: Rect = {
  left: SAFE.left, top: ZONES.graphicsTop,
  width: FORMAT.width - SAFE.left - SAFE.right,
  height: ZONES.graphicsBottom - ZONES.graphicsTop,
};
export function checkRect(rect: Rect) {
  if (![rect.left, rect.top, rect.width, rect.height].every(Number.isInteger) ||
    rect.width <= 0 || rect.height <= 0 || rect.left < graphicsRect.left || rect.top < graphicsRect.top ||
    rect.left + rect.width > graphicsRect.left + graphicsRect.width ||
    rect.top + rect.height > graphicsRect.top + graphicsRect.height) {
    throw new Error('Renderer rectangle must fit the authored Anatomy graphics band');
  }
}
function checkView(view: FixedView) {
  if (!Number.isFinite(view.zoom) || view.zoom <= 0 || view.rotation.length !== 3 || !view.rotation.every(Number.isFinite) || (view.offset !== undefined && (view.offset.length !== 3 || !view.offset.every(Number.isFinite)))) {
    throw new Error('Invalid fixed orthographic view');
  }
}

/** Project an actual local model anchor into full-frame SVG coordinates.
 * Include all intermediate part transforms before calling. Occlusion is NOT inferred. */
export function spatialAnchor(rect: Rect, view: FixedView, point: Point3) {
  checkRect(rect); checkView(view);
  if (point.length !== 3 || !point.every(Number.isFinite)) throw new Error('Invalid spatial anchor');
  const p = new Vector3(...point).applyEuler(new Euler(...view.rotation, 'XYZ')).add(new Vector3(...(view.offset ?? [0,0,0])));
  const x = rect.left + rect.width / 2 + p.x * view.zoom;
  const y = rect.top + rect.height / 2 - p.y * view.zoom;
  if (x < rect.left || y < rect.top || x > rect.left + rect.width || y > rect.top + rect.height || p.z >= 1499 || p.z <= -1500) {
    throw new Error('Spatial anchor is outside the visible camera volume');
  }
  return {x, y};
}

/** Apply the authored zoom inside the actual render pass, after R3F has
 * finished configuring the canvas size and before it draws the scene.
 * Do not depend on a layout effect that may run before camera configuration. */
function SpatialZoom({zoom}:{zoom:number}){
  useFrame(({camera})=>{
    if(!(camera instanceof OrthographicCamera))throw Error('Spatial layer requires orthographic camera');
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
  });
  return null;
}
/** Orthographic camera, transparent overlay, no autonomous simulation or second timeline.
 * For experimental spatial cutaways only; not a production release exemption. */
export function SpatialLayer({rect, view, children, fadeEdges=false}: {rect: Rect; view: FixedView; children: ReactNode; fadeEdges?:boolean}) {
  checkRect(rect); checkView(view);
  // Initial creation and later seeks must agree. Keep the camera options stable
  // so Fiber does not reconfigure them when an animated parent creates a new view.
  const [camera]=useState(()=>({position:[0,0,1500] as [number,number,number],zoom:view.zoom,near:1,far:3000}));
  return <div style={{position: 'absolute', ...rect, pointerEvents: 'none', ...(fadeEdges?{maskImage:'linear-gradient(to bottom,transparent,#000 6%,#000 94%,transparent), linear-gradient(to right,transparent,#000 6%,#000 94%,transparent)', maskComposite:'intersect'}:{})}}>
    <ThreeCanvas orthographic width={rect.width} height={rect.height} dpr={1} flat
      gl={{alpha: true, antialias: true, preserveDrawingBuffer: true}}
      camera={camera}>
      <SpatialZoom zoom={view.zoom}/>
      <group position={[...(view.offset ?? [0,0,0])]}><group rotation={[...view.rotation, 'XYZ']}>{children}</group></group>
    </ThreeCanvas>
  </div>;
}

export type CanvasPainter = (context: CanvasRenderingContext2D, frame: number, width: number, height: number) => void;

/** Every render starts with a clean native-pixel canvas. Painters must be pure
 * functions of the supplied frame and dimensions (no clocks, timers, random or accumulation). */
export function paintCanvasFrame(context: CanvasRenderingContext2D, frame: number, width: number, height: number, paint: CanvasPainter) {
  if (!Number.isInteger(frame) || frame < 0 || !Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error('Invalid Canvas frame or dimensions');
  }
  context.reset();
  paint(context, frame, width, height);
}
export function CanvasLayer({rect, paint}: {rect: Rect; paint: CanvasPainter}) {
  checkRect(rect);
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame();
  useLayoutEffect(() => {
    const context = ref.current?.getContext('2d');
    if (!context) throw new Error('Canvas 2D context is unavailable');
    paintCanvasFrame(context, frame, rect.width, rect.height, paint);
  }, [frame, rect.width, rect.height, paint]);
  return <canvas ref={ref} width={rect.width} height={rect.height}
    style={{position: 'absolute', ...rect, pointerEvents: 'none'}} />;
}
