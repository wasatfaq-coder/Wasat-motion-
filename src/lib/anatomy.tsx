import {TextureDefs} from '../theme/textures';
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {depthOf, Point3, Projection} from '../vendor/anatomy/iso-kit';
import {ANATOMY_CSS} from '../theme/anatomy';
import {P3} from './iso';
import {roomProjection} from './room-projection';
export {ANATOMY_ELEVATION, ANATOMY_AZIMUTH} from './room-projection';

// The kit projection and screen anchors use the same fixed-view parameters.
export const anatomyProjection = roomProjection;

/** Kit point → room point (for roomPoint / camOn cameras). */
export const toRoom = ([x, y, z]: Point3, unitsPerRoomUnit = 1): P3 => [x / unitsPerRoomUnit, y / unitsPerRoomUnit, z / unitsPerRoomUnit];

/** Wraps a scene so the kit's CSS classes take our palette. Use once per scene, around RoomSvg. */
export const AnatomyStage: React.FC<{children: React.ReactNode}> = ({children}) => (
  <AbsoluteFill className="iso" data-theme="light">
    <style>{ANATOMY_CSS}</style>
    <TextureDefs />
    {children}
  </AbsoluteFill>
);

/** Kit SVG strings are deterministic markup built from fixed inputs; this inserts them into the scene's SVG. */
export const Kit: React.FC<{svg: string; transform?: string; opacity?: number}> = ({svg, transform, opacity}) => (
  <g transform={transform} opacity={opacity} dangerouslySetInnerHTML={{__html: svg}} />
);

export type Painted = {at: Point3; svg: string};

/** Painter's order: back to front by true depth (larger depthOf = nearer the viewer). */
export const paint = (items: Painted[], P: Projection) =>
  [...items].sort((a, b) => depthOf(a.at, P) - depthOf(b.at, P)).map((i) => i.svg).join('');
