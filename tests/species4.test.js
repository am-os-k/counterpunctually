// The rules of fourth species, tried on Fux's own answers. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeExercise, check, closeCanBeHeld, openNotes } from '../js/shorter.js';
import { makeDrill, guessBar, allFound } from '../js/drills.js';
import { nameAll } from './naming.js';
import { note } from '../js/music.js';
import { joinTies } from '../js/sound.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url)));
const fux = read('exercises/species4-fux');
const drills = read('exercises/species4-drills');
const reasons = Object.assign({}, ...['species1', 'species2', 'species3', 'species4', 'lessons'].map((name) => read('en/' + name).reasons));
const all = (ex, line) => { const { mistakes, weak } = check(ex, line); return [...mistakes, ...weak].map((m) => m.id); };
const ids = (ex, line) => check(ex, line).mistakes.map((m) => m.id);
const part = (cantus, notes, list = ids, more) => {
  const ex = makeExercise({ species: 4, rest: true, cantus: cantus.split(' '), answer: notes.split(' '), position: 'above', final: 'D', part: true, ...more });
  return list(ex, ex.answer);
};

for (const data of fux) {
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
  for (const data of fux) {
    const ex = makeExercise(data);
    for (const pick of [() => 0, (list) => list.length - 1, (list, i) => (i * 7) % list.length]) {
      const line = ex.answer.map(() => null);
      line.forEach((_, i) => { const open = openNotes(ex, line)[i]; assert.ok(open.length); line[i] = open[pick(open, i)]; });
      assert.deepEqual(ids(ex, line), [], data.id);
    }
  }
});

test('a held dissonance is prepared, and steps down to a consonance', () => {
  assert.deepEqual(part('D4 G4 F4 E4 D4', 'F5 F5 E5 E5 D5 D5 C5 D5', all), []);
  assert.deepEqual(part('D4 G4 F4', 'A4 F5 E5 D5'), ['notHeld']);
  assert.deepEqual(part('C4 E4 F4', 'B4 B4 C5 A4'), ['unprepared']);
  assert.deepEqual(part('D4 E4 D4', 'F4 F4 G4 F4'), ['resolution']);
  assert.deepEqual(part('C4 D4 F4', 'E3 E3 D3 D3', ids, { position: 'below' }), ['seventhBelow']);
});

test('octaves behind a held note are a mistake, a row of fifths and a chance not taken are remarks', () => {
  assert.deepEqual(part('A4 G4 E4', 'A5 A5 G5 G5'), ['heldParallel']);
  assert.deepEqual(part('F4 G4 E4', 'A5 A5 G5 G5', all), []);
  assert.deepEqual(part('F4 E4 D4 C4', 'C5 C5 B4 B4 A4 A4', all), ['heldRow']);
  assert.ok(part('F4 D4 C4', 'A4 F4 A4 E4', all).includes('couldHold'));
});

test('the home note is held into the close, if the melody allows it', () => {
  const ex = makeExercise(fux[0]);
  const line = [...ex.answer];
  line[16] = note('A4');
  line[17] = note('B4');
  assert.ok(ids(ex, line).includes('closeHeldAbove'));
  // Before its close this melody has a note that does not agree with the home note above it, so nothing can be held there.
  const other = makeExercise({ ...fux[0], cantus: ['D4', 'F4', 'A4', 'E4', 'D4'], answer: ['A4', 'A4', 'D5', 'D5', 'B4', 'A4', 'C#5', 'D5'] });
  assert.ok(!ids(other, other.answer).includes('closeHeldAbove'));
});

test('held notes sound as one', () => {
  const notes = ['A4', 'A4', 'D5'].map((name, at) => ({ midi: note(name).midi, at, length: 0.5 }));
  assert.deepEqual(joinTies(notes, [false, true, false]).map((n) => n.length), [1, 0.5]);
});

for (const data of drills) {
  test(`${data.id}: every mistake can be found and named`, () => {
    const drill = makeDrill(data, fux);
    assert.equal(drill.mistakes.length, { single: 1, mixed: 3 }[data.group], drill.mistakes.map((m) => m.id).join());
    const texts = data.choices.map((id) => reasons[id]);
    assert.ok(texts.every(Boolean));
    assert.equal(new Set(texts).size, texts.length);
    for (const mistake of [...drill.mistakes]) {
      if (drill.found.includes(mistake)) continue; // named together with another one in its bar
      assert.ok(data.choices.includes(mistake.id), mistake.id);
      const { slots } = drill.ex;
      guessBar(drill, slots.findIndex((s) => s.bar === slots[mistake.bar].bar)); // any note of the bar will do
      assert.ok(drill.asking, 'found');
      nameAll(drill);
    }
    assert.ok(allFound(drill));
  });
}

test('the held close is only asked for where the home note agrees with the melody on the side of the line', () => {
  const asks = (position, end) => closeCanBeHeld(makeExercise({ cantus: ['G3', 'A3', 'B3', ...end], position, final: 'G', species: 4 }));
  assert.deepEqual([asks('above', ['D4', 'A3', 'G3']), asks('below', ['D4', 'A3', 'G3'])], [false, true]);
  assert.deepEqual([asks('above', ['C4', 'A3', 'G3']), asks('below', ['C4', 'A3', 'G3'])], [true, false]);
  assert.deepEqual([asks('above', ['B3', 'A3', 'G3']), asks('below', ['B3', 'A3', 'G3'])], [true, true]);
});
