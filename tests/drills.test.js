// Every drill must hold exactly the mistakes it is meant to teach. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDrill, allFound, guessBar, guessReason, showNext, showAll, remarksIn } from '../js/drills.js';
import { trueReasons } from '../js/reasons.js';
import { nameAll } from './naming.js';
import { makeExercise, check, candidates } from '../js/species1.js';
import { note } from '../js/music.js';
import { fromGrid, tiesOf, toGrid } from '../js/rhythm.js';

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
      const other = data.choices.find((id) => !trueReasons(drill).includes(id));
      assert.equal(guessReason(drill, other), false);
      nameAll(drill);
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

// ------------------------------------------- the faulty lines by Albrechtsberger

const listed = read('content/exercises/albrechtsberger.json');
const said = read('content/en/albrechtsberger.json');

test('the faulty lines by Albrechtsberger have his number of mistakes, each with a reason and his explanation', () => {
  assert.deepEqual(listed.map((e) => e.list.length), [6, 7, 8, 12, 11, 13, 9]);
  for (const data of listed) {
    const { mistakes, better } = said.lines[data.id];
    assert.equal(mistakes.length, data.list.length, data.id);
    assert.ok(better && mistakes.every(Boolean));
    for (const { reason, bars, notes } of data.list) {
      assert.ok(said.reasons[reason], reason);
      assert.ok(bars.length && notes.every((n) => n >= 1 && n <= data.line.length));
    }
  }
});

for (const data of listed) {
  test(`${data.id}: his mistakes are there in the faulty line, and gone in his better one`, () => {
    const drill = makeDrill(data, []);
    const { ex } = drill;
    if (drill.slots) assert.deepEqual([drill.slots.length, drill.slots.at(-1)], [drill.draft.length, { bar: ex.cantus.length - 1, at: 0, length: 1 }]);
    for (const m of drill.mistakes) assert.ok(m.places.some((i) => m.bars.includes(i)) && m.bars.includes(m.bar), `${m.id} ${m.inBars}`);
    const still = (line, slots) => drill.mistakesIn(line, slots).filter((m) => m.inBars).map((m) => m.number);
    assert.deepEqual(still(drill.draft), data.list.map((_, i) => i));
    assert.deepEqual(drill.mistakesIn(ex.answer, ex.answerSlots), []);
  });

  test(`${data.id}: every mistake can be found in each of its bars, or given away`, () => {
    for (const m of makeDrill(data, []).mistakes) for (const bar of m.bars) {
      const drill = makeDrill(data, []);
      guessBar(drill, bar);
      assert.ok(guessReason(drill, m.id), `${m.id} in ${m.inBars}`);
    }
    const drill = makeDrill(data, []);
    while (!allFound(drill)) {
      const open = drill.mistakes.find((m) => !drill.found.includes(m));
      guessBar(drill, open.bar);
      assert.ok(guessReason(drill, open.id));
    }
    assert.equal(new Set(drill.found).size, data.list.length);
    const given = makeDrill(data, []);
    showAll(given);
    assert.ok(allFound(given) && given.shown);
  });
}

test('changing one note of a listed mistake takes away that one and leaves the others', () => {
  const drill = makeDrill(listed[0], []);
  const line = drill.draft.map((n, i) => (i === 1 ? note('F4') : n));
  assert.deepEqual(drill.mistakesIn(line).filter((m) => m.inBars).map((m) => m.inBars[0]), [1, 5, 6, 7, 13]);
});

test('a note that is played again stays apart when the line is written in eighth notes and back', () => {
  const { draft, slots, ex } = makeDrill(listed.at(-1), []);
  const back = fromGrid(toGrid(slots, draft, ex.cantus.length));
  assert.deepEqual(back.slots, slots);
  assert.equal(tiesOf(slots, draft)[16], false);
});

test('a bar without a mistake can still be worth another look', () => {
  // Joseph's line leaps up a fifth into bar 8 and goes on upwards. Fux leaves that as it is.
  const drill = makeDrill(drills.find((d) => d.id === 'pupil-1'), exercises);
  guessBar(drill, 8);
  assert.equal(drill.fine, 8);
  assert.deepEqual(remarksIn(drill, 8).map((m) => m.id), ['leapNotTurned']);
  assert.deepEqual(remarksIn(drill, 4), []);
});
