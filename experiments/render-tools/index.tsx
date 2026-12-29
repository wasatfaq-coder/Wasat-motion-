import {Composition, registerRoot, useCurrentFrame} from 'remotion';
import {FORMAT} from '../../src/theme/format';
import {StudyFrame} from '../../src/samples/craft/StudyFrame';
import {CanvasLayer, graphicsRect} from './layers';
import {GRID, GRID_FRAMES, gridCells, paintSignalGrid} from './signal-grid';

function Trial({canvas}: {canvas: boolean}) {
  const frame = useCurrentFrame();
  return <>
    <StudyFrame title="Как проходит сигнал?" note="Один фронт меняет состояние ячеек." label="01   /   СИГНАЛ">
      {!canvas && <g transform={`translate(${graphicsRect.left} ${graphicsRect.top})`}>
        {gridCells(frame).map((cell) => <rect key={`${cell.x}:${cell.y}`} x={cell.x} y={cell.y}
          width={GRID.tile} height={GRID.tile} fill={cell.color}/>)}
      </g>}
    </StudyFrame>
    {canvas && <CanvasLayer rect={graphicsRect} paint={paintSignalGrid}/>}
  </>;
}
function SvgTrial() {return <Trial canvas={false}/>;}
function CanvasTrial() {return <Trial canvas/>;}
function Root() {
  return <>
    <Composition id="SignalGridSvg" component={SvgTrial} {...FORMAT} durationInFrames={GRID_FRAMES}/>
    <Composition id="SignalGridCanvas" component={CanvasTrial} {...FORMAT} durationInFrames={GRID_FRAMES}/>
  </>;
}
registerRoot(Root);
