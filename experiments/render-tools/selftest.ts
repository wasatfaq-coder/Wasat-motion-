import assert from 'node:assert/strict';
import {test} from 'node:test';
import {graphicsRect, spatialAnchor, checkRect, paintCanvasFrame} from './layers';
import {gridCells, paintSignalGrid, GRID_FRAMES} from './signal-grid';
import {COLORS} from '../../src/theme/tokens';

test('orthographic anchor coincides with model position; fixed side changes depth projection', () => {
  assert.deepEqual(spatialAnchor(graphicsRect, {zoom: 1, rotation: [0, 0, 0]}, [20, 30, 40]), {x: 504, y: 960});
  const p = spatialAnchor(graphicsRect, {zoom: 1, rotation: [0, Math.PI/2, 0]}, [20, 30, 40]);
  assert.ok(Math.abs(p.x-524) < 1e-8 && Math.abs(p.y-960) < 1e-8);
  assert.throws(() => spatialAnchor(graphicsRect, {zoom: 1, rotation: [0, 0, 0]}, [10000, 0, 0]));
  assert.throws(() => spatialAnchor(graphicsRect, {zoom: 1, rotation: [0, 0, 0]}, [0, 0, 1500]));
  assert.throws(() => checkRect({...graphicsRect, width: graphicsRect.width + 1}));
});
test('every frame has exactly one connected coral front and no future result', () => {
  for (let frame=0; frame<GRID_FRAMES; frame++) {
    const cells = gridCells(frame);
    assert.equal(cells.length, 1200);
    assert.equal(cells.filter(c=>c.color===COLORS.accent).length, 30);
    assert.equal(cells.filter(c=>c.color===COLORS.fillDark).length, Math.floor(frame/3)*30);
  }
  assert.throws(()=>gridCells(-1));
  assert.throws(()=>gridCells(GRID_FRAMES));
});
test('the painter resets on every seek and has no frame history', () => {
  let commands: unknown[]=[];
  const ctx = {reset(){commands=[];},fillStyle:'',fillRect(x:number,y:number,w:number,h:number){commands.push([x,y,w,h,this.fillStyle]);}};
  const paint=(f:number)=>{paintCanvasFrame(ctx as unknown as CanvasRenderingContext2D,f,840,960,paintSignalGrid);return structuredClone(commands);};
  const first=paint(33); paint(119); paint(0); assert.deepEqual(paint(33),first);
  assert.equal(first.length,1200);
  assert.throws(()=>paintCanvasFrame(ctx as unknown as CanvasRenderingContext2D,-1,840,960,paintSignalGrid));
});
