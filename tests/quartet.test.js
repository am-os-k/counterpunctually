// First species in four voices. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOUR, makeExercise, placeOf } from '../js/trio.js';
import { check, judge, openAt } from '../js/quartet.js';
import { makeDrill, allFound, guessBar } from '../js/drills.js';
import { nameAll } from './naming.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const [fux, masters, one, drills] = ['fux', 'masters', 'one', 'drills'].map((name) => read(`content/exercises/quartet-${name}.json`));
const words = read('content/en/quartet.json');
const all = { ...read('content/en/species1.json').reasons, ...words.reasons };
const collection = read('content/exercises/melodies.json');
const ids = (list) => list.map((m) => m.id);

for (const data of [...fux, ...masters, ...one]) {
  test(`${data.id}: the answer has no mistakes, and guided mode allows it note by note`, () => {
    const ex = makeExercise(data), line = ex.answer.map(() => null);
    assert.deepEqual(check(ex, ex.answer).mistakes, []);
    for (let bar = 0; bar < ex.cantus.length; bar++) {
      for (const voice of ex.own) {
        const i = placeOf(ex, voice, bar);
        assert.ok(openAt(ex, line, i).some((n) => n.name === ex.answer[i].name), `${FOUR[voice]} ${bar + 1}`);
        line[i] = ex.answer[i];
      }
    }
  });
}

test('the melodies are the ones the course uses, in another octave at most, and their answers are right', () => {
  for (const data of [...fux, ...one]) {
    const ex = makeExercise(data);
    const { notes } = collection.find((m) => m.id === data.of);
    assert.deepEqual(ex.cantus.map((n) => n.name.slice(0, -1)), notes.map((n) => n.slice(0, -1)), data.id);
    for (const voice of FOUR) assert.equal(data.voices[voice].length, notes.length);
    assert.ok(!data.write.includes(data.firmus));
    assert.deepEqual(check(ex, ex.answer).mistakes, [], data.id);
  }
});

test('guided mode never leads to a dead end, whichever of its notes you take', () => {
  for (const id of ['quartet-d-first', 'quartet-e-second', 'quartet-f-fourth']) {
    const ex = makeExercise(fux.find((e) => e.id === id)), line = ex.answer.map(() => null);
    let turn = 7;
    for (let bar = 0; bar < ex.cantus.length; bar++) {
      for (const voice of ex.own) {
        const i = placeOf(ex, voice, bar), open = openAt(ex, line, i);
        assert.ok(open.length, `${id} ${FOUR[voice]} ${bar + 1}`);
        line[i] = open[(turn = (turn * 31 + 11) % 997) % open.length];
      }
    }
    assert.deepEqual(check(ex, line).mistakes, []);
  }
});

test('a note that is refused comes with a reason', () => {
  const ex = makeExercise(fux[0]), line = ex.answer.map(() => null);
  for (const name of ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4']) {
    const { allowed, reasons } = judge(ex, line, 9, note(name));
    assert.equal(allowed, !reasons.length);
  }
});

test('three voices still have their own rules and names', () => {
  const ex = makeExercise(read('content/exercises/trio-fux.json')[0]);
  assert.deepEqual(ex.names, ['upper', 'middle', 'lower']);
});

// What is wrong, and in which bars.
const expected = {
  'quartet-1': 'quartetClash 9',
  'quartet-2': 'quartetNoThird 8',
  'quartet-3': 'quartetParallel 5-6',
  'quartet-4': 'quartetFourth 6',
  'quartet-5': 'quartetHidden 5-6',
  'quartet-beethoven': 'quartetHiddenUpper 6-7',
  'quartet-6': 'quartetMinorEnd 10',
  'quartet-7': 'quartetClose 11',
  'quartet-mixed-1': 'quartetParallel 3-4, quartetClash 9, quartetClose 10',
  'quartet-mixed-2': 'quartetNoThird 4, quartetFourth 6, quartetEnd 12',
  'quartet-mixed-3': 'seventhLeap 5-6, quartetMinorEnd 10, quartetHidden 8-9',
  'quartet-8': 'quartetParallel 3-4',
  'quartet-9': 'quartetDissonance 8',
  'quartet-10': 'majorSixthLeap 8-9',
  'quartet-11': 'quartetStart 1',
  'quartet-mixed-4': 'quartetNoThird 3, quartetDissonance 8, quartetMinorEnd 11',
};
test('no drill is missing from this list', () => assert.deepEqual(drills.map((d) => d.id), Object.keys(expected)));

for (const data of drills) {
  test(`${data.id} has the intended mistakes and no others, and can be repaired`, () => {
    const drill = makeDrill(data, fux);
    const bar = (i) => drill.ex.slots[i].bar;
    assert.equal(drill.mistakes.map((m) => `${m.id} ${m.from === undefined ? '' : bar(m.from) + 1 + '-'}${bar(m.bar) + 1}`).join(', '), expected[data.id]);
    for (const id of [...ids(drill.mistakes), ...data.choices]) assert.ok(data.choices.includes(id) && all[id], id);
    assert.deepEqual(drill.mistakesIn(drill.ex.answer), []);
    for (const id in words.teacher[data.id]) assert.ok(drill.mistakes.some((m) => m.id === id));
    for (const m of [...drill.mistakes]) {
      guessBar(drill, bar(m.bar)); // any of the voices will do, when you point at the bar
      assert.equal(drill.asking, m);
      nameAll(drill);
    }
    assert.ok(allFound(drill));
  });
}

test('a hidden fifth or octave with the lowest voice is a remark, and guided mode allows it', () => {
  const data = drills.find((d) => d.id === 'quartet-5'), { ex, draft, mistakes } = makeDrill(data, fux);
  const { mistakes: wrong, weak } = check(ex, draft);
  assert.deepEqual(ids(wrong), []);
  assert.ok(ids(weak).includes('quartetHidden'));
  const i = mistakes[0].places.find((p) => ex.slots[p].voice === 0 && ex.slots[p].bar === 5);
  assert.ok(judge(ex, draft, i, draft[i]).allowed);
});
