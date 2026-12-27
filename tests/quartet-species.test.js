// Second to fifth species in four voices. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOUR, makeExercise } from '../js/trio.js';
import * as quartet2 from '../js/quartet2.js';
import * as trio3 from '../js/trio3.js';
import * as trio4 from '../js/trio4.js';
import * as trio5 from '../js/trio5.js';
import { makeDrill, allFound, guessBar } from '../js/drills.js';
import { nameAll } from './naming.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const rules = { 2: quartet2, 3: trio3, 4: trio4, 5: trio5 };
const words = ['species1', 'species2', 'species3', 'species4', 'species5', 'trio', 'trio2', 'trio3', 'trio4', 'trio5', 'quartet'].map((name) => read(`content/en/${name}.json`));
const all = Object.assign({}, ...words.map((w) => w.reasons));
const marks = Object.assign({}, read('content/en/lessons.json').marks, ...words.map((w) => w.marks));
const collection = read('content/exercises/melodies.json');
const file = (species, name) => read(`content/exercises/quartet${species}-${name}.json`);
const barOf = (ex) => (i) => ex.slots[i].bar;

for (const species of [2, 3, 4, 5]) for (const data of [...file(species, 'fux'), ...file(species, 'one')]) {
  test(`${data.id}: the answer has no mistakes, every remark has words, and guided mode allows it note by note`, () => {
    const { check, openAt } = rules[species];
    const ex = makeExercise(data);
    const { mistakes, weak } = check(ex, ex.answer);
    assert.deepEqual(mistakes, []);
    for (const m of weak) assert.ok(marks[m.id], m.id);
    assert.deepEqual(ex.cantus.map((n) => n.name.slice(0, -1)), collection.find((m) => m.id === data.of).notes.map((n) => n.slice(0, -1)));
    assert.ok(!data.write.includes(data.firmus) && data.write.includes(data.moving) && FOUR.every((voice) => data.voices[voice]));
    // Fifth species is written with places that change: there the finished line has to do.
    if (species === 5) return ex.answer.forEach((n, i) => assert.ok(trio5.judge(ex, ex.answer, i, n).allowed, n.name + ' ' + i));
    const line = ex.answer.map(() => null);
    const inOrder = [...line.keys()].sort((a, b) => barOf(ex)(a) - barOf(ex)(b) || ex.slots[b].length - ex.slots[a].length || a - b);
    for (const i of inOrder) {
      assert.ok(openAt(ex, line, i).some((n) => n.name === ex.answer[i].name), `${FOUR[ex.slots[i].voice]} ${barOf(ex)(i) + 1}`);
      line[i] = ex.answer[i];
    }
  });
}

test('a low note that comes below the others is refused when it changes what they make together', () => {
  const ex = makeExercise({ ...file(5, 'fux')[0], moving: 'fourth', rhythm: undefined, voices: { second: file(5, 'fux')[0].voices.second } });
  const line = ex.slots.map(() => null);
  for (const i of [...line.keys()].sort((a, b) => ex.slots[a].bar - ex.slots[b].bar || ex.slots[b].length - ex.slots[a].length || a - b)) {
    const open = trio5.openAt(ex, line, i);
    if (!open.length) break;
    line[i] = open[(i * 7) % open.length];
    assert.deepEqual(trio5.check(ex, line).mistakes, []);
  }
});

// What is wrong, and in which bars.
const expected = {
  'quartet2-1': 'quartetClash 2',
  'quartet2-2': 'trioPassLeap 4-4',
  'quartet2-3': 'quartetDissonance 6',
  'quartet2-4': 'trioHeldEarly 5-6',
  'quartet2-5': 'quartetParallel 2-3',
  'quartet2-6': 'trioPassBack 7-7',
  'quartet2-7': 'quartetFourth 6',
  'quartet2-8': 'quartetClose 10',
  'quartet2-mixed-1': 'quartetDissonance 2, quartetParallel 4-5, trioHeldEarly 6-7',
  'quartet2-mixed-2': 'trioHeldEarly 3-4, quartetParallel 6-7, trioPassLeap 8-8',
  'quartet2-mixed-3': 'trioPassLeap 2-2, trioHeldEarly 4-5, tritoneLeap 6-6',
  'quartet2-9': 'trioBeats 5-6',
  'quartet2-10': 'quartetMinorEnd 11',
  'quartet2-11': 'quartetParallel 4-5',
  'quartet2-12': 'quartetStart 1',
  'quartet2-mixed-4': 'trioHeldEarly 2-3, trioPassLeap 4-4, quartetClose 10',
  'quartet3-1': 'trio3Leap 8-8',
  'quartet3-2': 'quartetDissonance 7',
  'quartet3-3': 'quartetParallel 2-3',
  'quartet3-4': 'quartetClash 8',
  'quartet3-5': 'trio3Row 6-6',
  'quartet3-6': 'trio3Leap 2-2',
  'quartet3-7': 'quartetFourth 7',
  'quartet3-8': 'quartetClose 10',
  'quartet3-mixed-1': 'trio3Leap 3-3, quartetParallel 5-6, quartetClash 10',
  'quartet3-mixed-2': 'tritoneLeap 1-2, trio3Leap 4-4, quartetDissonance 8',
  'quartet3-mixed-3': 'tritoneLeap 2-2, quartetClash 4, trio3Leap 9-9',
  'quartet3-9': 'quartetClash 7',
  'quartet3-10': 'tritoneLeap 9-9',
  'quartet3-11': 'quartetMinorEnd 10',
  'quartet3-12': 'quartetParallel 3-4',
  'quartet3-mixed-4': 'quartetDissonance 2, trio3Leap 6-6, tritoneLeap 9-10',
  'quartet4-1': 'notHeld4 5-6',
  'quartet4-2': 'quartetDissonance 8',
  'quartet4-3': 'trioPassLeap 5-5',
  'quartet4-4': 'quartetParallel 3-4',
  'quartet4-5': 'resolution4 1-2',
  'quartet4-6': 'unprepared4 2-2',
  'quartet4-7': 'quartetClash 3',
  'quartet4-8': 'quartetClose 10',
  'quartet4-mixed-1': 'trioPassLeap 6-6, quartetClash 8, quartetParallel 10-11',
  'quartet4-mixed-2': 'trioPassLeap 5-5, quartetParallel 7-8, notHeld4 8-9',
  'quartet4-mixed-3': 'notHeld4 2-3, trioPassLeap 6-6, quartetParallel 8-9',
  'quartet4-9': 'notHeld4 7-8',
  'quartet4-10': 'quartetFourth 3',
  'quartet4-11': 'trio4Close 9-10',
  'quartet4-12': 'quartetMinorEnd 11',
  'quartet4-mixed-4': 'quartetDissonance 3, quartetParallel 5-6, notHeld4 7-8',
  'quartet5-1': 'notHeld4 7-8',
  'quartet5-2': 'resolution5 2-3',
  'quartet5-3': 'trio3Leap 6-6',
  'quartet5-4': 'heldParallel4 3-4',
  'quartet5-5': 'quartetDissonance 8',
  'quartet5-6': 'quartetParallel 5-6',
  'quartet5-7': 'quartetClash 10',
  'quartet5-8': 'quartetClose 10',
  'quartet5-mixed-1': 'trio3Leap 2-2, quartetDissonance 8, quartetClose 10',
  'quartet5-mixed-2': 'quartetParallel 2-3, notHeld4 7-8, trio3Leap 9-9',
  'quartet5-mixed-3': 'quartetParallel 1-2, trio3Leap 4-4, notHeld4 7-8',
  'quartet5-9': 'trio4Seventh 5-6',
  'quartet5-10': 'trio3Leap 5-5',
  'quartet5-11': 'quartetFourth 4',
  'quartet5-12': 'quartetMinorEnd 11',
  'quartet5-mixed-4': 'quartetParallel 1-2, trio3Leap 3-3, quartetClash 10',
};
const drills = [2, 3, 4, 5].flatMap((species) => file(species, 'drills'));
test('no drill is missing from this list', () => assert.deepEqual(drills.map((d) => d.id), Object.keys(expected)));

for (const data of drills) {
  test(`${data.id} has the intended mistakes and no others, not even a new remark, and can be repaired`, () => {
    const species = Number(data.id[7]);
    const drill = makeDrill(data, file(species, 'fux')), { ex } = drill, bar = barOf(ex);
    assert.equal(drill.mistakes.map((m) => `${m.id} ${m.from === undefined ? '' : bar(m.from) + 1 + '-'}${bar(m.bar) + 1}`).join(', '), expected[data.id]);
    for (const id of [...drill.mistakes.map((m) => m.id), ...data.choices]) assert.ok(data.choices.includes(id) && all[id], id);
    assert.equal(new Set(data.choices).size, data.choices.length);
    const remarks = (line) => rules[species].check(ex, line).weak.map((m) => `${m.id} ${m.bar} ${m.voices}`);
    const known = remarks(ex.answer);
    assert.deepEqual(remarks(drill.draft).filter((m) => !known.includes(m)), []);
    assert.deepEqual(drill.mistakesIn(ex.answer), []);
    for (const m of [...drill.mistakes]) {
      if (drill.found.includes(m)) continue; // named along with the one before, in a bar that both touch
      guessBar(drill, m.bar);
      assert.equal(drill.asking, m);
      nameAll(drill);
    }
    assert.ok(allFound(drill));
  });
}

// Someone can go to a far bar while the line is still empty. The search for the way there used to go on for minutes.
test('guided mode answers within seconds at the last bar of an empty line', () => {
  for (const [species, id] of [[3, 'quartet3-e-third-fourth'], [4, 'quartet4-d-first-second'], [5, 'quartet5-d-first-second']]) {
    const ex = makeExercise(file(species, 'fux').find((data) => data.id === id)), { openAt } = rules[species];
    for (const v of ex.own) {
      const last = ex.slots.findLastIndex((s) => s.voice === v), began = performance.now();
      const open = openAt(ex, Array(ex.slots.length).fill(null), last);
      assert.ok(open.some((n) => n.name === ex.answer[last].name), `${id}, place ${last}`);
      assert.ok(performance.now() - began < 20000, `${id}, place ${last} takes too long`);
    }
  }
});
