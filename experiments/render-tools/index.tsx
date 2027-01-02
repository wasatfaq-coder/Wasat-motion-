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
import {SpatialReveal3D,SpatialRevealSvg,SpatialRevealMute,SpatialRevealSvgMute} from './SpatialReveal';
import {revealFrames} from '../../src/lib/anatomy-spatial-reveal';
function Root() {
  return <>
    <Composition id="SpatialRevealSvg" component={SpatialRevealSvg} {...FORMAT} durationInFrames={revealFrames}/>
    <Composition id="SpatialReveal3D" component={SpatialReveal3D} {...FORMAT} durationInFrames={revealFrames}/>
    <Composition id="SpatialRevealSvgMute" component={SpatialRevealSvgMute} {...FORMAT} durationInFrames={revealFrames}/>
    <Composition id="SpatialRevealMute" component={SpatialRevealMute} {...FORMAT} durationInFrames={revealFrames}/>
    <Composition id="SignalGridSvg" component={SvgTrial} {...FORMAT} durationInFrames={GRID_FRAMES}/>
    <Composition id="SignalGridCanvas" component={CanvasTrial} {...FORMAT} durationInFrames={GRID_FRAMES}/>
  </>;
}
registerRoot(Root);
