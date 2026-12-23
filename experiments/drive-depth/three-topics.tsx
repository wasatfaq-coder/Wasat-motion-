import {Composition, registerRoot} from 'remotion';
import {GpuLighthouse, LIGHTHOUSE_SECONDS} from '../../src/samples/gpu-lighthouse/GpuLighthouse';
import {AnatomyMemoryStreetSample, routeScore} from '../../src/samples/AnatomyExplanationProductionSample';
import {MajorityStudy, majorityFrames} from '../../src/samples/craft/MajorityStudy';
import {FORMAT} from '../../src/theme/format';
registerRoot(() => <>
  <Composition id="AnatomyGpuLighthouse" component={GpuLighthouse} {...FORMAT} durationInFrames={LIGHTHOUSE_SECONDS*FORMAT.fps}/>
  <Composition id="AnatomyMemoryStreet" component={AnatomyMemoryStreetSample} {...FORMAT} durationInFrames={routeScore.totalFrames}/>
  <Composition id="AnatomyMajorityStudy" component={MajorityStudy} {...FORMAT} durationInFrames={majorityFrames}/>
</>);
