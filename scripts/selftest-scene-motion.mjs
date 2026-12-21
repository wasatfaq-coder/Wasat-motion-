import './selftest-mechanical-joints.mjs';
import assert from 'node:assert/strict';
import {motionCounter, sceneMotionCounter} from './lib/export-motion.mjs';
import {productionStagingProblems} from './lib/production-staging.mjs';

const scenes = ['intro', 'centre', 'payoff'].map((id, i) => ({id, from: i * 120, durationInFrames: 120}));
const tl = {fps: 60, totalFrames: 360, scenes};
function measure(mode) {
  const all = motionCounter(),
    local = sceneMotionCounter(tl);
  for (let i = 0; i < 360; i++) {
    const frame = Buffer.alloc(90 * 160);
    const mid = i >= 120 && i < 240;
    if (mid && mode !== 'active') {
      frame.fill(175, 4200, 6500);
      if (mode === 'title') frame.fill(255, 5 * i, 5 * i + 20);
      if (mode === 'cut' && i >= 180) frame.fill(30, 4200, 6500);
    } else frame.fill(255, 4100 + 12 * (i % 120), 4500 + 12 * (i % 120));
    all.add(frame);
    local.add(frame);
  }
  assert.equal(all.finish().problem, null);
  return local.finish();
}
for (const mode of ['title', 'cut', 'still']) {
  const report = measure(mode);
  assert.match(report.problem, /centre @ 120/);
  assert.equal(report.scenes.filter((s) => s.problem).length, 1);
}
assert.equal(measure('active').problem, null);
assert.throws(() => sceneMotionCounter({...tl, scenes: scenes.slice(1)}), /disjoint/);
assert.match(sceneMotionCounter(tl).finish().problem, /decoded 0/);
const a = {
  id: 'a',
  hero: 'slot',
  heroDescription: 'Створка у окна',
  unit: 'a',
  before: 'Вход закрыт',
  action: {kind: 'reveal', what: 'Шторка поднимается вверх'},
  result: 'Проём полностью открыт',
  witness: 'Кромка шторки',
};
const b = {
  ...a,
  id: 'b',
  unit: 'b',
  hero: 'card',
  heroDescription: 'Карточка у окна',
  result: 'Лист виден снаружи',
  handoff: {from: 'a', connects: 'Проход освободился'},
};
const check = (scene) => productionStagingProblems({version: 1, scenes: [a, scene]});
assert.match(check(b).join(), /повтор действия/);
assert.match(check({...b, reuse: {}}).join(), /повтор действия/);
assert.deepEqual(check({...b, action: {kind: 'transfer', what: 'Карточка выезжает из окна'}}), []);
console.log('Scene-local motion, title-only, cut, missing frames and duplicate staging checked.');

const option = (scene, meaning) => ({
  ...scene,
  explanation: {
    question: 'Как работает заслонка?',
    why: 'Невидимую причину можно показать через заслонку',
    choice: 'metaphor',
    options: {
      literal: {idea: 'Показать сам процесс', verdict: 'not-applicable', why: 'Нет видимого объекта'},
      comparison: {idea: 'Сравнить два снимка', verdict: 'needs-narration', why: 'Изменение не заметно'},
      metaphor: {
        idea: 'Шторка изображает фильтр',
        verdict: 'visible',
        action: scene.action.what,
        result: scene.result,
        newConcepts: [],
        mapping: [{image: 'Кромка шторки', meaning}],
        limit: 'У фильтра нет настоящего окна.',
      },
    },
  },
});
const repeated = {
  ...b,
  hero: 'slot',
  reuse: {from: 'a', kind: 'verification', shows: 'Проверяем фильтр на карточке'},
};
const metaphor = (meaning) =>
  productionStagingProblems({version: 2, scenes: [option(a, 'Граница пропуска'), option(repeated, meaning)]});
assert.deepEqual(metaphor('Граница пропуска'), []);
assert.match(metaphor('Скорость сети').join(), /изменён смысл/);

const planned = {fps: 60, totalFrames: 180, scenes: [{id: 'one', from: 0, durationInFrames: 180}]};
function trial(mode, evidenceBox) {
  const event = {id: 'stamp', frame: 90, resultFrame: 130, evidenceBox};
  const shot = {events: [event], referenceBeats: [{kind: 'change', event: 'stamp'}]};
  const c = sceneMotionCounter(planned, {eventDirection: {scenes: {one: shot}}});
  for (let i = 0; i < 180; i++) {
    const f = Buffer.alloc(14400);
    if (mode === 'slides') f.fill(Math.floor(i / 60) * 80, 4500, 4900);
    else if (mode === 'blink') {
      if (i === 110) f.fill(255, 4500, 4900);
    } else {
      if (i < 58 || mode === 'background') f.fill(240, 4200 + i * 5, 4250 + i * 5);
      if (mode === 'contact' && i >= 90) f.fill(200, 9050, 9065);
      if (mode === 'return' && i >= 90 && i < 110) f.fill(200, 9050, 9065);
    }
    c.add(f);
  }
  return c.finish();
}
for (const mode of ['blink', 'slides']) assert.match(trial(mode).problem, /no sustained/);
assert.match(trial('early').problem, /one\/stamp @ 90–130/);
const bed = [540, 1100, 900, 1300];
assert.match(trial('background', bed).problem, /no visible change/);
assert.equal(trial('contact', bed).problem, null);
assert.match(trial('return', bed).scenes[0].actions[0].warning, /initial state/);
assert.throws(() => trial('contact', [0, 0, 500, 5000]), /evidenceBox/);
console.log('Planned event pixels, background distraction, return, flash and static slides checked.');
