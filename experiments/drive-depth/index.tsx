import {Composition, registerRoot, useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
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
        <div style={{position: 'absolute', top: ZONES.graphicsTop, left: SAFE.left, width, height}}>
          <ThreeCanvas orthographic width={width} height={height} dpr={1} flat
            gl={{alpha: true, antialias: true, preserveDrawingBuffer: true}}
            camera={{position: [0, 0, 1500], zoom: scale, near: 1, far: 3000}}>
            <group rotation={view === 'Depth' ? [0.19, -0.55, 0, 'XYZ'] : [0, 0, 0]}>
              <group position={[0, mid - D.axisY, 0]}>
                <Drive pose={pose} />
              </group>
            </group>
          </ThreeCanvas>
        </div>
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
