// Generic JSON authoring path. The file is compiled with the same compiler
// as on-screen motion; no caller-provided crop or frame probes are trusted.
import {readFileSync,writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {compileExplanationScore} from '../src/lib/anatomy-explanation-score.ts';
import {exportStagingPlan,stagingBytesSha,stagingFileSha} from './lib/anatomy-staging-plan.mjs';
import {renderHash} from './check-reference-release.mjs';
const {values}=parseArgs({options:{
 score:{type:'string'},composition:{type:'string'},video:{type:'string'},out:{type:'string'},art:{type:'string',multiple:true},
}});
if(!values.score||!values.out||!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(values.composition??''))
 throw new Error('npm run plan:staging -- --score authored.json --composition TopicMain --video file.mp4 --out plan.json [--art source-file]');
const authored=readFileSync(values.score);
const score=compileExplanationScore(JSON.parse(authored.toString('utf8')));
const plan=exportStagingPlan({score,composition:values.composition,sourceSha256:stagingBytesSha(authored),
 videoSha256:values.video?await renderHash(values.video):null,
 art:(values.art??[]).map(name=>({name,sha256:stagingFileSha(name)})),
});
writeFileSync(values.out,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
