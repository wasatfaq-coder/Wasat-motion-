// Export the same frame and region schedule the actual Remotion composition uses.
import {writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {gearScore,routeScore} from '../src/samples/AnatomyExplanationProductionSample.tsx';
import {exportStagingPlan,mergeStagingScores,stagingObjectSha} from './lib/anatomy-staging-plan.mjs';
import {renderHash} from './check-reference-release.mjs';
const {values,positionals}=parseArgs({allowPositionals:true,options:{'street-only':{type:'boolean'},video:{type:'string'}}});
const [file]=positionals,streetOnly=values['street-only'];
if(positionals.length!==1||!file)throw new Error('npm run plan:staging-demo -- out/staging-plan.json [--street-only] [--video file.mp4]');
const score=mergeStagingScores(streetOnly?[routeScore]:[gearScore,routeScore]);
const plan=exportStagingPlan({score,composition:streetOnly?'AnatomyMemoryStreet':'AnatomyExplanationProduction',
 sourceSha256:stagingObjectSha(score),videoSha256:values.video?await renderHash(values.video):null});
writeFileSync(file,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
