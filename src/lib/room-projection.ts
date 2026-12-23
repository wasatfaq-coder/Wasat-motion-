import {iso as kitIso, type Projection} from '../vendor/anatomy/iso-kit';
import {iso, type P3} from './iso';

export const ROOM_S = 54;
export const ROOM_ORIGIN: [number, number] = [540, 880];
export const ANATOMY_ELEVATION = (Math.asin(Math.tan(Math.PI / 6)) * 180) / Math.PI;
export const ANATOMY_AZIMUTH = {min: 35, max: 60, default: 45} as const;
const SCALE_FROM_S = (Math.cos(Math.PI / 6) / Math.cos(Math.PI / 4)) / Math.sqrt(1.6);

/** All spatial drawing and screen anchors for a fixed view share these parameters.
 *  Views other than 45 degrees are reserved for isolated projection studies. */
export function roomProjection(unitsPerRoomUnit = 1, azimuth: number = ANATOMY_AZIMUTH.default): Projection {
  if (!Number.isFinite(unitsPerRoomUnit) || unitsPerRoomUnit <= 0 ||
      !Number.isFinite(azimuth) || azimuth < ANATOMY_AZIMUTH.min || azimuth > ANATOMY_AZIMUTH.max)
    throw Error('Invalid fixed room projection');
  return {origin: [0, 0], scale: (ROOM_S / unitsPerRoomUnit) * SCALE_FROM_S, azimuth,
    elevation: ANATOMY_ELEVATION};
}

export function projectRoom(p: P3, azimuth: number = ANATOMY_AZIMUTH.default): [number, number] {
  // Preserve the exact arithmetic of existing scenes at the default angle.
  const [x, y] = azimuth === 45 ? iso(ROOM_S)(p) : kitIso(p, roomProjection(1, azimuth));
  return [ROOM_ORIGIN[0] + x, ROOM_ORIGIN[1] + y];
}

export function viewFields(azimuth: number): {azimuth?: number} {
  if (azimuth === ANATOMY_AZIMUTH.default) return {};
  roomProjection(1, azimuth);
  return {azimuth};
}

/** Camera motion within one fixed view. Changing view requires a cut. */
export function sameView(a: {azimuth?: number}, b: {azimuth?: number}): {azimuth?: number} {
  const x = a.azimuth ?? 45, y = b.azimuth ?? 45;
  if (x !== y) throw Error('Cut between different fixed projections');
  return viewFields(x);
}
