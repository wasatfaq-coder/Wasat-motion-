import {Composition, registerRoot, useCurrentFrame} from 'remotion';
import {Episode, type SceneMap} from '../../src/components/Episode';
import {actionFrame} from '../../src/lib/action-clock';
import type {SceneData, Timeline} from '../../src/lib/timeline';
import {SpatialRevealFrame} from '../../src/samples/craft/SpatialRevealStudy';

// Use the real episode compositor, current captions, SFX and authored geometry.
// Test words/timing are deliberately driven by diagnostic signal markers, not speech.
function Reveal({scene}:{scene:SceneData}) {
  const localFrame=useCurrentFrame();
  return <SpatialRevealFrame frame={Math.round(actionFrame(scene,localFrame))} muteCopy/>;
}

const sceneMap:SceneMap={'scene-01':Reveal};
const placeholder:Timeline={fps:60,totalFrames:1,scenes:[]};
function Probe({timeline=placeholder}:{timeline?:Timeline}) {
  return <Episode timeline={timeline} scenes={sceneMap} muteVoice={false} hideCaptions={false} onlyScenes={[]}/>;
}
function Root() {
  return <Composition id="ControlProductionProbe" component={Probe} width={1080} height={1920} fps={60}
    durationInFrames={1} defaultProps={{timeline:placeholder}}
    calculateMetadata={({props})=>({durationInFrames:(props.timeline as Timeline|undefined)?.totalFrames ?? 1})}/>;
}
registerRoot(Root);
