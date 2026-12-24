// The rules of second species, tried on Fux's own answers and on his pupil's mistakes. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeExercise, check, openNotes, judge, slotsOf } from '../js/species2.js';
import { makeDrill, guessBar, guessReason, allFound } from '../js/drills.js';
import { note } from '../js/music.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url)));
const fux = read('exercises/species2-fux');
const drills = read('exercises/species2-drills');
const words = read('en/species2');
const made = read('exercises/species2-melodies');
const ids = (ex, line) => check(ex, line).mistakes.map((m) => m.id);
const part = (cantus, notes, more) => {
  const ex = makeExercise({ cantus: cantus.split(' '), answer: notes.split(' '), position: 'above', final: 'D', part: true, ...more });
  return ids(ex, ex.answer);
};

test('two notes in each bar and one in the last, with or without a rest', () => {
  assert.equal(slotsOf(11).length, 21);
  assert.equal(slotsOf(11, true).length, 20);
  assert.deepEqual(slotsOf(2, true), [{ bar: 0, at: 0.5, length: 0.5 }, { bar: 1, at: 0, length: 1 }]);
});

for (const data of [...fux, ...made]) {
  test(`${data.id}: the answer breaks no rule and stays open in guided mode`, () => {
    const ex = makeExercise(data);
    assert.equal(ex.answer.length, ex.slots.length);
    assert.deepEqual(ids(ex, ex.answer), []);
    const line = ex.answer.map(() => null);
    ex.answer.forEach((n, i) => {
      assert.ok(openNotes(ex, line)[i].some((o) => o.name === n.name), `${n.name} at ${i + 1}`);
      line[i] = n;
    });
  });
}

test('the notes that are open always lead to a complete line without mistakes', () => {
  for (const data of [...fux, ...made.slice(0, 8)]) {
    const ex = makeExercise(data);
    for (const pick of [() => 0, (list) => list.length - 1, (list, i) => (i * 7) % list.length]) {
      const line = ex.answer.map(() => null);
      line.forEach((_, i) => { const open = openNotes(ex, line)[i]; assert.ok(open.length); line[i] = open[pick(open, i)]; });
      assert.deepEqual(ids(ex, line), [], data.id);
    }
  }
});

test('a dissonance passes through the space of a third, and nothing else', () => {
  assert.deepEqual(part('C4 C4', 'G4 F4 E4'), []);
  assert.deepEqual(part('C4 E4', 'G4 F4 G4'), ['dissonanceBack']);
  assert.deepEqual(part('C4 F4', 'E4 B4 A4'), ['dissonanceLeap']);
  assert.deepEqual(part('D4 C4 D4', 'A4 G4 F4 E4 F4'), ['strongDissonance']);
});

test('a leap of a third saves no fifths or octaves, a leap of a fourth does', () => {
  assert.deepEqual(part('G4 F4 E4', 'D5 B4 C5 A4 B4'), ['parallelBeats', 'parallelBeats']);
  assert.deepEqual(part('D4 C4 B3', 'D5 B4 C5 A4 B4'), ['parallelBeats', 'parallelBeats']);
  assert.deepEqual(part('D4 C4 B3', 'D5 A4 C5 G4 B4'), []);
  assert.deepEqual(part('G4 D4', 'B4 G4 A4'), ['hiddenBeats']);
  assert.deepEqual(part('E4 D4', 'C5 G4 A4'), []);
});

test('a note that cannot be played is explained', () => {
  const ex = makeExercise(fux.find((e) => e.id === 'fux2-d-above'));
  const line = ex.answer.map((n, i) => (i < 6 ? n : null));
  const verdict = judge(ex, line, 6, note('C5'));
  assert.equal(verdict.allowed, false);
  assert.deepEqual(verdict.reasons.map((m) => m.id), ['strongDissonance']);
});

test('in Aeolian the notes before the end are F sharp and G sharp', () => {
  const ex = makeExercise(fux.find((e) => e.id === 'fux2-a-above'));
  assert.deepEqual(ex.answer.slice(-3).map((n) => n.name), ['F#4', 'G#4', 'A4']);
  const line = [...ex.answer];
  line[2] = note('F#4');
  assert.ok(ids(ex, line).includes('foreignNoteA'));
});

for (const data of drills) {
  test(`${data.id}: every mistake can be found and named`, () => {
    const drill = makeDrill(data, fux);
    assert.equal(drill.mistakes.length, { pupil: 2, single: 1, mixed: 3 }[data.group]);
    assert.equal(new Set(data.choices).size, data.choices.length);
    for (const id of data.choices) assert.ok(words.reasons[id] ?? read('en/species1').reasons[id] ?? read('en/lessons').reasons[id], id);
    for (const mistake of [...drill.mistakes]) {
      assert.ok(data.choices.includes(mistake.id));
      const { slots } = drill.ex;
      const partner = slots.findIndex((s, i) => s.bar === slots[mistake.bar].bar && i !== mistake.bar);
      guessBar(drill, partner < 0 ? mistake.bar : partner); // the other note of the bar will do as well
      assert.ok(drill.asking, 'found');
      assert.ok(guessReason(drill, drill.asking.id));
    }
    assert.ok(allFound(drill));
  });
}

test('the first line with mistakes is the one Fux prints on page 57', () => {
  const { draft } = makeDrill(drills[0], fux);
  assert.equal(draft.map((n) => n.name).join(' '), 'A4 D5 A4 B4 C5 G4 A4 D5 B4 G4 A4 B4 C5 A4 D5 B4 C5 A4 B4 C#5 D5');
});
