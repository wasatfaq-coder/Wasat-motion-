import {COLORS} from '../../src/theme/tokens';
import type {CanvasPainter} from './layers';

// A flat, illustrative data field, not a physical GPU or chip layout.
// A single vertical front moves through 1200 cells. SVG and Canvas use identical states.
export const GRID = {left: 60, top: 210, cols: 40, rows: 30, pitch: 18, tile: 14} as const;
export const GRID_FRAMES = 120;
export function gridCells(frame: number) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= GRID_FRAMES) throw new Error('Out-of-range grid frame');
  const front = Math.floor(frame * GRID.cols / GRID_FRAMES);
  return Array.from({length: GRID.cols * GRID.rows}, (_, i) => {
    const col = i % GRID.cols, row = Math.floor(i / GRID.cols);
    return {x: GRID.left + col * GRID.pitch, y: GRID.top + row * GRID.pitch,
      color: col === front ? COLORS.accent : col < front ? COLORS.fillDark : COLORS.fillLight};
  });
}
export const paintSignalGrid: CanvasPainter = (ctx, frame) => {
  for (const cell of gridCells(frame)) {
    ctx.fillStyle = cell.color;
    ctx.fillRect(cell.x, cell.y, GRID.tile, GRID.tile);
  }
};
