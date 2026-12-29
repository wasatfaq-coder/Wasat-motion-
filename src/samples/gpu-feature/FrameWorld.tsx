// Compatibility entry point: use explicit names so the isolated tsx loader
// and Node's CommonJS named-export analysis do not traverse a namespaced export *.
export {WORLD_W, WORLD_H, COLS, ROWS, DX, DY, MOUNTAIN, inside, tint, panTransform, sceneTone, sampleWorld, CELLS, QUIET_CELLS, FOCUS, patchCell, patchCenter, WorldFrame} from '../../lib/gpu-frame/FrameWorld';
export type {XY, Focus} from '../../lib/gpu-frame/FrameWorld';
