// Plan from a causal statement, or materialise one chosen design into an existing topic.
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {join} from 'node:path';
import {inferOperations, invent} from './lib/mechanism-inventor.mjs';
import {makeInvention} from '../src/lib/invented-assembly.ts';
import {verifyBlueprintContactTrajectory} from '../src/lib/blueprint-contact-trajectory.ts';
import {craftProblems, craftGeometryProblems} from './lib/mechanism-craft.mjs';
import {mechanicalProblems} from './lib/mechanical-joints.mjs';
const {
  values: {task, topic, scene, frames, azimuth},
} = parseArgs({
  options: {
    task: {type: 'string'},
    topic: {type: 'string'},
    scene: {type: 'string'},
    frames: {type: 'string', default: '180'},
    azimuth: {type: 'string', default: '45'},
  },
});
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
if (task) {
  if (topic || scene) throw Error('choose task preview or topic scene');
  const data = read(task);
  const ops = inferOperations([data.question, data.condition, data.output].join(' '));
  if (!data.steps) {
    if (!ops.length) throw Error('State the operation explicitly, or define its analogue and law.');
    data.steps = ops.map((op) => ({op, action: data.condition}));
  }
  const designs = invent(data);
  const variants = designs.map((d) => {
    const model = makeInvention('study', d.cells, data.limit, Number(azimuth));
    for (let f = 0; f <= 32; f++) model.check(model.shares(f / 32));
    return {
      ...d,
      parts: model.parts.length,
      claims: model.craft.parts.filter((p) => p.claim).map((p) => p.claim),
      travel: model.craft.motion,
    };
  });
  console.log(JSON.stringify({task: data, recommendation: variants[0].signature, variants}, null, 2));
} else {
  const valid = (x) => /^[a-z][a-z0-9-]*$/.test(x ?? '');
  if (!valid(topic) || !valid(scene))
    throw Error('npm run invent -- --task brief.json | --topic slug --scene id [--frames 180]');
  const dir = join('projects', topic, 'content'),
    src = join('src', 'projects', topic);
  const register = read(join(dir, 'visual-register.json'));
  const row = read(join(dir, 'production-scenes.json')).scenes.find((s) => s.id === scene);
  const id = register.scenes[scene]?.mechanism;
  const inv = row?.explanation?.invention,
    card = register.mechanisms?.[id];
  const selected = row?.explanation?.options?.[row?.explanation?.choice];
  if (
    !valid(id) ||
    row?.hero !== id ||
    !inv ||
    card?.invention !== inv.pick ||
    card?.craft?.model !== id + '.parts.ts' ||
    card.simplifies !== inv.task.limit ||
    card.idea !== inv.task.question ||
    !(row.explanation.choice === 'mechanism' || (row.explanation.choice === 'combined' && selected.usesMechanism))
  )
    throw Error('Bind selected design and topic-owned card first');
  const design = invent(inv.task).find((d) => d.signature === inv.pick);
  if (!design) throw Error('choose a generated design or author a custom Assembly');
  const model = makeInvention(id, design.cells, inv.task.limit, Number(azimuth));
  const {craft, MECHANISM, stateSweep, contactTrajectory, mounts} = model;
  const count = Number(frames);
  const issues = [...craftProblems(craft, card.parts), ...craftGeometryProblems(craft, MECHANISM, stateSweep)];
  const result = verifyBlueprintContactTrajectory(contactTrajectory.work, count, stateSweep.work, craft.motion);
  if (result.status !== 'pass') issues.push(...result.issues);
  if (issues.length) throw Error(issues.join('\n'));
  const joints = await mechanicalProblems({
    register: {scenes: {[scene]: {mode: 'mechanism', constructionDetail: {parts: mounts}}}},
    timeline: {fps: 60, scenes: [{id: scene, durationInFrames: count}]},
    load: async () => [model.motionSpec(scene, count)],
  });
  if (joints.length) throw Error(joints.join('\n'));
  const plan = join(dir, 'mechanisms', id + '.craft.json'),
    parts = join(src, id + '.parts.ts');
  if (!existsSync(src) || existsSync(plan) || existsSync(parts))
    throw Error('missing topic or refusing to overwrite an existing design');
  // JSON remains data even if the script contains quotes or line separators.
  const keys = join(src, id + '.parts.keys.json');
  if (existsSync(keys)) throw Error('refusing to overwrite settled paint keys');
  const solved = MECHANISM.settle();
  MECHANISM.applyKeys(solved);
  const audit = MECHANISM.audit();
  if (audit.failures || MECHANISM.lint().length) throw Error([audit.report, ...MECHANISM.lint()].join('\n'));
  const code =
    "import keys from './" +
    id +
    ".parts.keys.json';\nimport {makeInvention} from '../../lib/invented-assembly';\n" +
    'export const design = ' +
    JSON.stringify(design, null, 2) +
    ' as const;\n' +
    'const build = makeInvention(' +
    JSON.stringify(id) +
    ', [...design.cells], ' +
    JSON.stringify(inv.task.limit) +
    ', ' +
    Number(azimuth) +
    ');\n' +
    'export const {MECHANISM,stateSweep,contactTrajectory,motionSpec,pose,mounts}=build;\nMECHANISM.applyKeys(keys.MECHANISM);\n';
  mkdirSync(join(dir, 'mechanisms'), {recursive: true});
  writeFileSync(plan, JSON.stringify({...craft, invention: design.signature}, null, 2) + '\n', {flag: 'wx'});
  writeFileSync(keys, JSON.stringify({MECHANISM: solved}, null, 2) + '\n', {flag: 'wx'});
  writeFileSync(parts, code, {flag: 'wx'});
  console.log(
    JSON.stringify(
      {plan, parts, frames: result.checkedFrames, mounts, approval: 'pending independent review'},
      null,
      2,
    ),
  );
}
