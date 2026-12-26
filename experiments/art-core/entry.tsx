import {Composition, registerRoot, useCurrentFrame} from 'remotion';
import {KIT_PAGES, UniversalKitSample} from '../../src/samples/UniversalKitSample';
import {UNI_P as P} from '../../src/samples/kit/projection';
import {CrankFrame} from '../../src/samples/craft/CrankStudy';
import {SwitchStudy} from '../../src/samples/craft/SwitchStudy';
import {SignalFrame} from '../../src/samples/craft/SignalStudy';
import {CutawayFrame} from '../../src/samples/craft/CutawayStudy';
import {CascadeFrame} from '../../src/samples/craft/CascadeStudy';
import {ActorMechanismFrame} from '../../src/samples/craft/ActorMechanismStudy';
import {AnatomyFacelessActor} from '../../src/components/AnatomyFacelessActor';
import {memoryWalkAt} from '../../src/lib/anatomy-memory-walk';
import {solve} from '../../src/lib/rig';
import {drawCharacter} from '../../src/lib/character';
import {Assembly} from '../../src/lib/assembly';
import {unitGrid} from '../../src/lib/units';
import {AnatomyStage, Kit} from '../../src/lib/anatomy';
import {camFit, boxCorners, camFitSvg, RoomSvg, safeRect} from '../../src/lib/camera';

const tray = new Assembly('quantity', P, {role: 'prop'});
unitGrid(tray, 'blocks', [0, 0, 0], 12, {cols: 4, marked: 3});
const outfit = {appearance: 'pedestrian', accent: 'shirt'} as const;
const fit = (svg: string) => camFitSvg(svg, {rect: safeRect(), fill: 0.86});

function Walker({frame}: {frame: number}) {
  const {walker} = memoryWalkAt(frame);
  const skeleton = solve(walker);
  return <AnatomyStage><RoomSvg cam={fit(drawCharacter(skeleton, P, outfit).svg)}>
    <AnatomyFacelessActor projection={P} pivot={walker.root} skeleton={skeleton} floorZ={0} outfit={outfit}/>
  </RoomSvg></AnatomyStage>;
}

// Read working parts in context without scaling stroke widths with the camera.
function Detail({id, box}: {id: string; box: [[number, number, number], [number, number, number]]}) {
  const page = KIT_PAGES.find(p => p.id === id);
  if (!page) throw Error('Missing detail view: ' + id);
  const cam = camFit(boxCorners(...box), {rect: safeRect(), fill: 0.88});
  return <AnatomyStage><RoomSvg cam={cam}><Kit svg={page.svg()}/></RoomSvg></AnatomyStage>;
}

// One pose per frame for the phone test. Not a playback composition.
const extra = [
  () => <AnatomyStage><RoomSvg cam={fit(tray.svg())}><Kit svg={tray.svg()}/></RoomSvg></AnatomyStage>,
  () => <Walker frame={111}/>,
  () => <CrankFrame frame={225}/>,
  SwitchStudy,
  () => <SignalFrame frame={220}/>,
  () => <Detail id="chron" box={[[2.6, 2.4, 0], [3.3, 1.9, 0.6]]}/>,
  () => <Detail id="trapdoor" box={[[1.65, 0.9, -1.2], [2.7, 2.2, 1.4]]}/>,
  () => <Detail id="swatches" box={[[0, 0, 0], [3.2, 1.6, 0.6]]}/>,
  () => <Walker frame={121}/>,
  () => <Walker frame={131}/>,
  () => <CutawayFrame frame={340}/>,
  () => <CascadeFrame frame={250}/>,
  () => <ActorMechanismFrame frame={160}/>,
];
function Catalogue() {
  const index = useCurrentFrame() - KIT_PAGES.length;
  const Page = index < 0 ? UniversalKitSample : extra[index];
  return <Page/>;
}
registerRoot(() => <Composition id="AnatomyArtCore" component={Catalogue}
  width={1080} height={1920} fps={60} durationInFrames={KIT_PAGES.length + extra.length}/>);
