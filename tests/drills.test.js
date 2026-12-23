// Every drill must hold exactly the mistakes it is meant to teach. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDrill, allFound, guessBar, guessReason, showNext } from '../js/drills.js';
import { makeExercise, check, candidates } from '../js/species1.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const exercises = read('content/exercises/species1-fux.json');
const drills = read('content/exercises/species1-drills.json');
const words = read('content/en/species1.json');

// What is wrong, and between or in which bars.
const expected = {
  'pupil-1': 'startBelow 1, hiddenPerfect 2-3',
  'pupil-2': 'tritoneLeap 6-7',
  'pupil-3': 'majorSixthLeap 9-10',
  'single-1': 'dissonance 7',
  'single-2': 'parallelPerfect 1-2',
  'single-3': 'seventhLeap 6-7',
  'single-4': 'fourth 6',
  'single-5': 'closeAbove 10',
  'single-6': 'hiddenPerfect 8-9',
  'single-7': 'foreignNoteNoSharp 3',
  'single-8': 'parallelPerfect 4-5',
  'single-9': 'sixthDown 10-11',
  'single-10': 'unisonInside 4',
  'single-11': 'ending 10',
  'mixed-1': 'dissonance 3, hiddenPerfect 5-6, sixthDown 10-11',
  'mixed-2': 'hiddenPerfect 3-4, seventhLeap 6-7, closeBelow 13',
  'mixed-3': 'startAbove 1, parallelPerfect 4-5, fourth 9',
};

test('no drill is missing from this list', () => assert.deepEqual(drills.map((d) => d.id), Object.keys(expected)));

for (const data of drills) {
  test(`${data.id} has the intended mistakes and no others`, () => {
    const drill = makeDrill(data, exercises);
    const names = drill.mistakes.map((m) => `${m.id} ${m.from === undefined ? '' : m.from + 1 + '-'}${m.bar + 1}`).join(', ');
    assert.equal(names, expected[data.id]);
    for (const m of drill.mistakes) assert.ok(data.choices.includes(m.id), m.id + ' must be one of the choices');
    for (const id of data.choices) assert.ok(words.reasons[id], id + ' needs a text');
    const [low, high] = drill.ex.range.map((n) => note(n).step);
    for (const n of drill.draft) assert.ok(n.step >= low && n.step <= high, n.name + ' is in range');
    assert.deepEqual(check(drill.ex, drill.ex.answer).mistakes, [], 'it can be repaired');
  });

  test(`${data.id} can be worked through`, () => {
    const drill = makeDrill(data, exercises);
    for (const m of [...drill.mistakes]) {
      guessBar(drill, m.bar);
      assert.equal(drill.asking, m);
      const other = data.choices.find((id) => id !== m.id);
      assert.equal(guessReason(drill, other), false);
      assert.equal(guessReason(drill, m.id), true);
    }
    assert.ok(allFound(drill));
  });
}

test('a bar without a mistake is called fine, and Show me gives the mistake', () => {
  const drill = makeDrill(drills[1], exercises);
  guessBar(drill, 1);
  assert.equal(drill.fine, 1);
  assert.equal(drill.asking, null);
  assert.equal(showNext(drill).id, 'tritoneLeap');
  assert.ok(allFound(drill) && drill.shown);
});

test('every exercise goes down to a low G', () => {
  for (const data of exercises) {
    const names = candidates(makeExercise(data)).map((n) => n.name);
    assert.ok(names.includes('G3'), data.id);
    if (['fux-d-below', 'fux-f-below'].includes(data.id)) assert.ok(names.includes('G2'), data.id);
  }
});
