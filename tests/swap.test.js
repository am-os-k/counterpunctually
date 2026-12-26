// Voices that can be swapped: both versions of a line have to be good. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeExercise, check, openAt } from '../js/florid.js';
import { fromGrid, toGrid } from '../js/rhythm.js';
import { makeDrill, guessBar, guessReason, allFound } from '../js/drills.js';
import { interval } from '../js/music.js';
import { swapPicture } from '../js/swap.js';
import { nameAll } from './naming.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url)));
const pieces = read('exercises/swap'), drills = read('exercises/swap-drills');
const reasons = Object.assign({}, ...['species1', 'species2', 'species3', 'species4', 'species5', 'swap', 'lessons'].map((name) => read('en/' + name).reasons));
const found = (more, answer) => { const ex = makeExercise({ species: 5, swap: 1, position: 'above', final: 'D', part: true, ...more, cantus: more.cantus.split(' '), answer: answer.split(' ') }); const { mistakes, weak } = check(ex, ex.answer); return [mistakes, weak].map((list) => list.map((m) => m.id)); };

for (const data of pieces) {
  test(`${data.id}: no mistake in either version, and guided mode is open for it`, () => {
    const ex = makeExercise(data);
    assert.equal(ex.slots.length, ex.answer.length);
    assert.deepEqual(check(ex, ex.answer).mistakes, []);
    // It is stored as a row of eighth notes, also when it comes in after a quarter rest.
    const { slots, line } = fromGrid(toGrid(ex.slots, ex.answer, ex.cantus.length), data.enters);
    assert.deepEqual([slots, line.map((n) => n.name)], [ex.slots, data.answer]);
    slots.forEach((slot, i) => {
      const now = { ...ex, slots: slots.slice(0, i + 1), size: slot.length * 8 };
      assert.ok(openAt(now, [...line.slice(0, i), null], i).some((n) => n.name === line[i].name), `${i + 1}`);
    });
  });
}

test('Albrechtsberger prints these intervals under his swapped version (Nottebohm, p. 126)', () => {
  const ex = makeExercise(pieces.find((e) => e.answerBy === 'Albrechtsberger'));
  const numbers = ex.answer.map((n, i) => interval(ex.cantus[ex.slots[i].bar], ex.move(n)).number);
  assert.deepEqual(numbers, [1, 2, 1, 6, 5, 4, 3, 2, 6, 3, 2, 3, 1]);
});

test('the fifth counts as a fourth, but may pass by step', () => {
  assert.deepEqual(found({ rhythm: 'hh hh', enters: 0, cantus: 'F4 D4' }, 'A4 F4 A4 B4')[0], ['swapStrong']);
  assert.deepEqual(found({ rhythm: 'hqq h', enters: 0, cantus: 'F4 E4' }, 'A4 C5 D5 C5')[0], ['swapPass']);
  assert.deepEqual(found({ rhythm: 'qqqq h', enters: 0, cantus: 'F4 E4' }, 'A4 B4 C5 D5 C5'), [[], []]);
});

test('without the swap the same line is fine', () => {
  assert.deepEqual(found({ rhythm: 'hh hh', enters: 0, cantus: 'F4 D4', swap: undefined }, 'A4 F4 A4 B4')[0], []);
});

test('the picture has the cantus in the middle, and what stands on the other side is an octave away', () => {
  for (const data of pieces) {
    const ex = makeExercise(data);
    const { staves, rows } = swapPicture(ex, { line: ex.answer, slots: ex.slots, ties: [], own: {}, usual: ex.answer, labelOf: () => ({ label: '' }), wrong: () => false });
    assert.equal(staves[1].notes, ex.cantus);
    const [own, other] = ex.above ? [staves[0], staves[2]] : [staves[2], staves[0]];
    assert.equal(own.from, 0);
    assert.equal(other.from, undefined);
    assert.ok(other.notes.every((n, i) => Math.abs(n.midi - own.notes[i].midi) === 12));
    assert.equal(rows.length, 2);
  }
});

for (const data of drills) {
  test(`${data.id}: every mistake can be found and named`, () => {
    const drill = makeDrill(data, pieces);
    assert.equal(drill.mistakes.length, { single: 1, mixed: 3 }[data.group], drill.mistakes.map((m) => m.id).join());
    const texts = data.choices.map((id) => reasons[id]);
    assert.ok(texts.every(Boolean), data.choices.filter((id) => !reasons[id]).join());
    assert.equal(new Set(texts).size, texts.length);
    for (const mistake of [...drill.mistakes]) {
      assert.ok(data.choices.includes(mistake.id), mistake.id);
      guessBar(drill, drill.slots.findIndex((s) => s.bar === drill.slots[mistake.bar].bar));
      assert.ok(drill.asking);
      nameAll(drill);
    }
    assert.ok(allFound(drill));
  });
}

test('a reason that is only true on the other side points there', () => {
  const drill = makeDrill(drills.find((d) => d.id === 'swap-1'), pieces);
  guessBar(drill, drill.slots.findIndex((s) => s.bar === 3));
  assert.equal(guessReason(drill, 'notHeld'), false);
  assert.equal(drill.near[0], 'nearSwapped');
});
