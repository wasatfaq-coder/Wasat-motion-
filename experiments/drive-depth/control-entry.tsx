import {Composition, registerRoot} from 'remotion';
import {MonitorStudy} from './MonitorStudy';
import {SignalStudy, signalFrames} from '../../src/samples/craft/SignalStudy';
import {MajorityStudy, majorityFrames} from '../../src/samples/craft/MajorityStudy';
import {FORMAT} from '../../src/theme/format';
registerRoot(() => <>
  <Composition id="MonitorProjection" component={MonitorStudy} {...FORMAT} durationInFrames={360}/>
  <Composition id="AnatomySignalStudy" component={SignalStudy} {...FORMAT} durationInFrames={signalFrames}/>
  <Composition id="AnatomyMajorityStudy" component={MajorityStudy} {...FORMAT} durationInFrames={majorityFrames}/>
</>);
