import {releaseSourceProblems} from './lib/release-inputs.mjs';
import {inspectCraftTrajectory} from './lib/craft-trajectory.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {operations, invent, inferOperations} from './lib/mechanism-inventor.mjs';
import {criteria, merit} from './lib/anatomy-explanation-choice.mjs';
import {productionStagingProblems} from './lib/production-staging.mjs';
import {craftProblems, craftGeometryProblems} from './lib/mechanism-craft.mjs';
import {mechanicalProblems} from './lib/mechanical-joints.mjs';
import {makeInvention, checkEnvelopes, contactPort} from '../src/lib/invented-assembly.ts';
import {verifyBlueprintContactTrajectory} from '../src/lib/blueprint-contact-trajectory.ts';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const input = 'Число голосов достигает порога',
  output = 'Открывается доступ к решению',
  question = 'Почему собрание может начать работу?',
  limit = 'Кворум не означает принятия решения',
  action = 'Поднимается упор перед кареткой';
const task = {
  input,
  condition: 'Голоса поступают последовательно',
  question,
  output,
  limit,
  steps: [{op: 'unlock', action}],
};
const marks = Object.fromEntries(criteria.map((k) => [k, k === 'originality' ? 1 : 2]));
const card = {
  idea: question,
  invention: 'gate',
  simplifies: limit,
  misread: 'Зритель может принять допуск за решение',
  craft: {model: 'lock.parts.ts'},
  parts: [
    {part: 'c0-contact-0', claim: input, source: 'minutes'},
    {part: 'c0-shoe', claim: output, source: 'minutes'},
  ],
};
const register = {
  explanationSelection: {required: true, version: 2},
  scenes: {vote: {mode: 'mechanism', mechanism: 'lock'}},
  mechanisms: {lock: card},
};
const scene = {
  id: 'vote',
  hero: 'lock',
  heroDescription: 'Каретка с запорным мостом',
  unit: 'first',
  before: 'Шлагбаум опущен до начала голосования',
  action: {kind: 'actuate', what: action},
  result: output,
  witness: 'Каретка доходит до конечного упора',
  explanation: {
    question,
    domain: 'social',
    choice: 'mechanism',
    why: 'Порог виден по моменту освобождения рамы',
    invention: {
      task,
      pick: 'gate',
      why: 'Срабатывание последнего контакта освобождает путь',
      tradeoffs: [
        'Упор открывается по достижении порога',
        'Створки скрывают причину доступа',
        'Пластины не показывают допуск',
        'Высота даёт только сравнение',
      ],
    },
    options: {
      literal: {
        idea: 'Показать зал с участниками',
        action: 'Последний участник занимает место',
        result: 'Присутствуют все три участника',
        verdict: 'visible',
        newConcepts: [],
        marks: {...marks, causality: 1},
        evidence: 'Не видно последствие появления участника',
      },
      comparison: {
        idea: 'Два собрания разной численности',
        verdict: 'needs-narration',
        why: 'В кадре не видно условия допуска',
      },
      metaphor: {
        idea: 'Сравнить собрание и школьный класс',
        verdict: 'misleading',
        why: 'Подменяет право присутствием',
      },
      mechanism: {
        idea: 'Собрать пороговый затвор',
        verdict: 'visible',
        marks,
        action,
        result: output,
        evidence: 'Каретка проходит после третьего импульса',
        newConcepts: ['каретка', 'упор'],
        limit,
        mapping: [
          {image: 'Контакт участника', part: 'c0-contact-0', meaning: input},
          {image: 'Скользящий башмак', part: 'c0-shoe', meaning: output},
        ],
      },
      combined: {
        idea: 'Совместить зал с индикаторами',
        verdict: 'needs-narration',
        why: 'Неясно откуда поступают сигналы',
      },
    },
  },
};
const check = (edit = () => {}) => {
  const copy = structuredClone(scene),
    reg = structuredClone(register),
    manifest = {version: 2, selection: 2, scenes: [copy]};
  edit(copy.explanation, copy, reg, manifest);
  return productionStagingProblems(manifest, {register: reg, explanationSelectionRequired: true}).join('; ');
};
test('semantic selection beats list position and extra concepts, keeps hard gates', () => {
  assert.equal(check(), '');
  assert.equal(criteria.length, 11);
  assert.equal(merit({...marks, accuracy: 0}), -1);
  assert.match(
    check((e) => delete e.options.combined),
    /комбинированная/,
  );
  assert.match(
    check((e) => (e.options.mechanism.mapping = [])),
    /деталь/,
  );
  assert.match(
    check((e) => (e.options.mechanism.marks.accuracy = 1)),
    /не объясняет/,
  );
  assert.match(
    check((e) => (e.options.mechanism.marks.causality = 0)),
    /не объясняет/,
  );
  assert.match(
    check((e) => (e.options.mechanism.marks.phone = 1)),
    /равенстве/,
  );
  assert.match(
    check((e) => (e.options.mechanism.marks = {...marks, action: 0, motion: 0})),
    /лучше/,
  );
  assert.match(
    check((e) => e.invention.tradeoffs.fill('Пустое обоснование выбора')),
    /принцип/,
  );
  assert.match(
    check((e) => delete e.invention),
    /условие/,
  );
  assert.match(
    check((e) => (e.invention.task.steps[0].action = 'Крутится чужая ручка')),
    /задания/,
  );
  assert.match(
    check((e) => (e.invention.task.output = input)),
    /разделите/,
  );
  assert.match(
    check((e, s, r) => (r.mechanisms.lock.invention = 'lift')),
    /карточке/,
  );
  assert.match(
    check((e, s, r, m) => m.scenes.push({...s, id: 'second', hero: 'other'})),
    /повтор конструктивного/,
  );
  assert.match(
    check((e, s) => (s.action.what = 'Камера следует за ручкой')),
    /ракурса/,
  );
  assert.match(
    check((e) => {
      e.invention.alternatives = Array(3).fill({principle: 'движение рычага'});
    }),
    /опоры/,
  );
});
test('four physically distinct choices, extendable operations, no topic lookup', () => {
  assert.equal(operations.length, 26);
  assert.deepEqual(inferOperations('сравнить сигналы и разблокировать'), ['compare', 'unlock']);
  for (const op of operations)
    assert.equal(new Set(invent({...task, steps: [{op, action}]}).map((d) => d.signature)).size, 4);
  assert.throws(() => invent({...task, steps: [{op: 'nonsense', action}]}));
  const novel = {
    op: 'quench',
    analogue: 'reveal',
    law: 'Заслонки расходятся при падении давления',
    action: 'Становится видна рабочая поверхность',
  };
  const chain = invent({...task, steps: [...task.steps, novel]})[0];
  assert.equal(chain.signature, 'gate/reveal');
  const model = makeInvention('linked', chain.cells, limit);
  assert.equal(model.shares(0.49)['c1-left'], 0);
  assert.equal(model.shares(1, [2])['c0-lift'], 0);
  assert.equal(model.shares(1, [2])['c0-feed'], 0);
  assert.equal(model.shares(1, [2])['c1-left'], 0);
  assert.equal(model.shares(1, [3])['c1-left'], 1);
  assert.throws(() => invent({...task, steps: [{action, law: question, analogue: 'gate'}]}));
  const compare = (levels) => invent({...task, steps: [{op: 'compare', action, levels}]})[0];
  assert.throws(() => compare([1, 0, 2]));
  const calibrated = makeInvention('meter', compare([1, 0.5, 0.75]).cells, limit);
  assert.deepEqual(
    calibrated.craft.motion.map((d) => d.vector[2]),
    [44, 22, 33],
  );
  assert.match(
    releaseSourceProblems(register, ['vote'], {scenes: [{id: 'vote', source: ['fake']}]}, {}).join(' '),
    /semantic part/,
  );
  assert.equal(model.shares(0.49)['c0-feed'], 1);
  assert.ok(model.shares(0.85)['c1-left'] > 0);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'invent-'));
  try {
    const f = path.join(d, 'brief.json');
    fs.writeFileSync(f, JSON.stringify(task));
    const result = JSON.parse(
      execFileSync(process.execPath, ['--import', 'tsx', 'scripts/invent.mjs', '--task', f]),
    );
    assert.equal(result.variants.length, 4);
    assert.equal(result.recommendation, 'gate');
  } finally {
    fs.rmSync(d, {recursive: true, force: true});
  }
});
test('actual driven solids, blocked interpenetration, full contact sweep and false motion', async () => {
  for (const d of invent(task)) {
    const model = makeInvention('lock', d.cells, limit);
    const {craft, MECHANISM, stateSweep, contactTrajectory, mounts} = model;
    assert.ok(MECHANISM.parts >= 30);
    assert.deepEqual(MECHANISM.lint(), []);
    assert.deepEqual(craftGeometryProblems(craft, MECHANISM, stateSweep), []);
    assert.deepEqual(
      craftProblems(
        craft,
        craft.parts.map((p) => ({part: p.claim, claim: input, source: 'test'})),
      ),
      [],
    );
    assert.deepEqual(craftGeometryProblems(craft, MECHANISM, {}), [
      'export stateSweep to validate actual initial, intermediate and final geometry',
    ]);
    const verify = (fn) => verifyBlueprintContactTrajectory(contactTrajectory.work, 12, fn, craft.motion);
    assert.deepEqual(verify(model.pose).issues, []);
    const spec = model.motionSpec('vote', 12);
    const errors = await mechanicalProblems({
      register: {scenes: {vote: {mode: 'mechanism', constructionDetail: {parts: mounts}}}},
      timeline: {fps: 60, scenes: [{id: 'vote', from: 0, durationInFrames: 12}]},
      load: async () => [spec],
    });
    assert.deepEqual(errors, []);
    if (d.signature === 'gate') {
      assert.ok(verify(() => model.pose(0)).issues.length);
      assert.throws(() => model.check({...model.shares(0), 'c0-feed': 0.5}), /interference/);
      assert.equal(model.shares(0.3)['c0-feed'], 0);
      assert.equal(model.shares(0.6)['c0-lift'], 1);
    }
    if (d.signature === 'compact')
      assert.throws(() => model.check({...model.shares(0), 'c0-push-0': 0.03}), /unpowered/);
  }
  const cube = {id: 'base', at: [0, 0, 0], size: [1, 1, 1]};
  assert.throws(() => contactPort(cube, {...cube, at: [0, 0, 1.001]}), /contact/);
  assert.throws(() => checkEnvelopes([cube, {...cube, id: 'wrong', at: [0, 0, 0.99]}]), /interference/);
});

test('topic command creates a loadable model and rejects a stale choice', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'invent-topic-'));
  try {
    const src = path.join(root, 'src', 'projects', 'probe');
    const dst = path.join(root, 'projects', 'probe', 'content');
    for (const dir of [src, dst]) fs.mkdirSync(dir, {recursive: true});
    fs.symlinkSync(path.resolve('src/lib'), path.join(root, 'src', 'lib'), 'dir');
    const write = (name, data) => fs.writeFileSync(path.join(dst, name + '.json'), JSON.stringify(data));
    const reg = structuredClone(register);
    reg.productionFlowVersion = 1;
    const m = makeInvention('lock', invent(task)[0].cells, limit);
    reg.mechanisms.lock.parts = m.craft.parts
      .filter((p) => p.claim)
      .map((p) => ({part: p.claim, claim: input, source: 'minutes'}));
    write('visual-register', reg);
    write('production-scenes', {scenes: [scene]});
    const run = () =>
      execFileSync(
        process.execPath,
        [
          '--import',
          import.meta.resolve('tsx'),
          path.resolve('scripts/invent.mjs'),
          '--topic',
          'probe',
          '--scene',
          'vote',
          '--frames',
          '12',
        ],
        {cwd: root, stdio: 'pipe'},
      );
    assert.equal(JSON.parse(run()).frames, 12);
    const inspect = () =>
      inspectCraftTrajectory(root, 'probe', reg, {scenes: [{id: 'vote', durationInFrames: 12}]});
    assert.deepEqual((await inspect()).issues, []);
    assert.throws(run, /refusing to overwrite/);
    const copy = structuredClone(scene);
    copy.explanation.invention.pick = 'reveal';
    write('production-scenes', {scenes: [copy]});
    assert.match((await inspect()).issues.join(' '), /design differs/);
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});
