// Export the same frame and region schedule the actual Remotion composition uses.
import {writeFileSync} from 'node:fs';
import {gearScore,routeScore} from '../src/samples/AnatomyExplanationProductionSample.tsx';
const file=process.argv[2];
const streetOnly=process.argv[3]==='--street-only';
if(!file||(process.argv[3]&&!streetOnly))throw new Error('npm run plan:staging-demo -- out/staging-plan.json [--street-only]');
const beats=streetOnly?routeScore.reviewFrames:[
 ...gearScore.reviewFrames,
 ...routeScore.reviewFrames.map(b=>({...b,frames:b.frames.map(f=>f+gearScore.totalFrames)})),
];
writeFileSync(file,JSON.stringify({version:1,fps:60,totalFrames:(streetOnly?0:gearScore.totalFrames)+routeScore.totalFrames,beats},null,2)+'\n',{flag:'wx'});
