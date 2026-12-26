import {Composition, registerRoot} from 'remotion';
import {GpuLighthouse, LIGHTHOUSE_SECONDS} from '../../src/samples/gpu-lighthouse/GpuLighthouse';
import {AnatomyMemoryStreetSample, routeScore} from '../../src/samples/AnatomyExplanationProductionSample';
import {TimeStudy} from '../../src/samples/craft/TimeStudy';
import {timeFrames} from '../../src/samples/craft/TimeScore';
import {MajorityStudy, majorityFrames} from '../../src/samples/craft/MajorityStudy';
import {FORMAT} from '../../src/theme/format';
registerRoot(() => <>
  <Composition id="AnatomyGpuLighthouse" component={GpuLighthouse} {...FORMAT} durationInFrames={LIGHTHOUSE_SECONDS*FORMAT.fps}/>
  <Composition id="AnatomyTimeStudy" component={TimeStudy} {...FORMAT} durationInFrames={timeFrames}/>
  <Composition id="AnatomyMemoryStreet" component={AnatomyMemoryStreetSample} {...FORMAT} durationInFrames={routeScore.totalFrames}/>
  <Composition id="AnatomyMajorityStudy" component={MajorityStudy} {...FORMAT} durationInFrames={majorityFrames}/>
</>);
