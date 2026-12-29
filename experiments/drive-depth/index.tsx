import {Composition, registerRoot, useCurrentFrame} from 'remotion';
import {SpatialLayer, graphicsRect} from '../render-tools/layers';
import {FORMAT} from '../../src/theme/format';
import {SAFE, ZONES} from '../../src/theme/layout';
import {crank as D, crankPose} from '../../src/lib/anatomy-crank';
import {AnatomyCrank} from '../../src/components/AnatomyCrank';
import {StudyFrame} from '../../src/samples/craft/StudyFrame';
import {Drive} from './Drive';

const width = FORMAT.width - SAFE.left - SAFE.right;
const height = ZONES.graphicsBottom - ZONES.graphicsTop;
const mid = 496;
const scale = 0.94;
const frames = FORMAT.fps * 3;
const views = ['Svg', 'Front', 'Depth'] as const;
type View = (typeof views)[number];

function Trial({view}: {view: View}) {
  const frame = useCurrentFrame();
  const pose = crankPose('yoke', 2 * Math.PI * frame / frames);
  const title = 'Как движется кулиса?';
  const note = frame < frames / 2 ? 'Палец опускает рамку.' : 'Теперь палец поднимает рамку.';
  return (
    <>
      <StudyFrame title={title} note={note} label="01   /   КУЛИСА">
        {view === 'Svg' && (
          <g transform={`translate(${SAFE.left + width / 2} ${ZONES.graphicsTop + height / 2}) scale(${scale}) translate(${-D.axisX} ${-mid})`}>
            <AnatomyCrank pose={pose} />
          </g>
        )}
      </StudyFrame>
      {view !== 'Svg' && (
        <SpatialLayer rect={graphicsRect} view={{zoom: scale, rotation: view === 'Depth' ? [0.19, -0.55, 0] : [0, 0, 0]}}>
          <group position={[0, mid - D.axisY, 0]}>
            <Drive pose={pose} />
          </group>
        </SpatialLayer>
      )}
    </>
  );
}

function Root() {
  return <>{views.map(view => (
    <Composition key={view} id={`Yoke${view}`} {...FORMAT}
      durationInFrames={frames} component={() => <Trial view={view} />} />
  ))}</>;
}

registerRoot(Root);
