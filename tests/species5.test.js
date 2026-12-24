// The rules of fifth species, tried on Fux's own answers. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeExercise, check, openAt } from '../js/florid.js';
import { slotsFrom, rhythmOf, toGrid, fromGrid } from '../js/rhythm.js';
import { makeDrill, guessBar, guessReason, allFound } from '../js/drills.js';
import { note } from '../js/music.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url)));
const fux = read('exercises/species5-fux');
const drills = read('exercises/species5-drills');
const made = read('exercises/species5-melodies');
const reasons = Object.assign({}, ...['species1', 'species2', 'species3', 'species4', 'species5', 'lessons'].map((name) => read('en/' + name).reasons));
const all = (ex) => { const { mistakes, weak } = check(ex, ex.answer); return [...mistakes, ...weak].map((m) => m.id); };
const ids = (ex) => check(ex, ex.answer).mistakes.map((m) => m.id);
const part = (rhythm, notes, cantus, list = all, more) =>
  list(makeExercise({ species: 5, rhythm, start: 0, cantus: cantus.split(' '), answer: notes.split(' '), position: 'above', final: 'D', part: true, ...more }));

for (const data of [...fux, ...made]) {
  test(`${data.id}: the answer breaks no rule`, () => {
    const ex = makeExercise(data);
    assert.equal(ex.answer.length, ex.slots.length);
    assert.deepEqual(ids(ex), []);
  });
}

test('only the bar that Fux marks with NB seems to limp', () => {
  const found = fux.flatMap((data) => check(makeExercise(data), makeExercise(data).answer).weak.filter((m) => m.id === 'limping').map((m) => [data.id, makeExercise(data).slots[m.bar].bar + 1]));
  assert.deepEqual(found, [['fux5-c-above', 5]]);
});

test("Fux's lines keep their rhythm as a row of eighth notes, and stay open in guided mode", () => {
  for (const data of fux) {
    const ex = makeExercise(data);
    const { slots, line } = fromGrid(toGrid(ex.slots, ex.answer, ex.cantus.length));
    assert.equal(rhythmOf(slots), data.rhythm.replace(/ /g, ''), data.id);
    assert.deepEqual(line.map((n) => n.name), data.answer);
    slots.forEach((slot, i) => {
      const now = { ...ex, slots: slots.slice(0, i + 1), size: slot.length * 8 };
      assert.ok(openAt(now, [...line.slice(0, i), null], i).some((n) => n.name === line[i].name), `${data.id} ${i + 1}`);
    });
  }
  assert.deepEqual(slotsFrom('hq', 0), [{ bar: 0, at: 0, length: 0.5 }, { bar: 0, at: 0.5, length: 0.25 }]);
});

test('eighth notes stand on the second or fourth beat, and move by step', () => {
  assert.deepEqual(part('qeeqq h', 'C5 B4 A4 G4 F4 E4', 'A3 C4'), []);
  assert.deepEqual(part('qqeeq h', 'C5 B4 A4 G4 A4 C5', 'A3 F3', ids), ['eighthsPlace']);
  assert.ok(part('qeeqq h', 'C5 B4 A4 C5 D5 E5', 'A3 C4').includes('eighthsLeap'));
});

test('a held dissonance may take a detour, but has to step down', () => {
  assert.deepEqual(part('h qeeh h', 'D5 D5 C5 B4 C5 D5', 'D4 E4 D4', all, { start: 4 }), []);
  assert.deepEqual(part('h qqh h', 'D5 D5 G4 C5 D5', 'D4 E4 D4', all, { start: 4 }), []);
  assert.deepEqual(part('h qqh h', 'D5 D5 G4 B4 A4', 'D4 E4 F4', all, { start: 4 }), ['resolution']);
});

test('two quarters and a half note seem to limp, unless the half note is held', () => {
  assert.deepEqual(part('qqh h', 'D5 C5 B4 A4', 'G4 F4'), ['limping']);
  assert.deepEqual(part('qqh hh', 'D5 C5 B4 B4 A4', 'G4 F4'), []);
});

for (const data of drills) {
  test(`${data.id}: every mistake can be found and named`, () => {
    const drill = makeDrill(data, fux);
    assert.equal(drill.mistakes.length, { pupil: 1, single: 1, mixed: 3 }[data.group], drill.mistakes.map((m) => m.id).join());
    if (data.better) assert.deepEqual(all(makeExercise({ ...fux.find((e) => e.id === data.from), ...data.better })), []);
    const texts = data.choices.map((id) => reasons[id]);
    assert.ok(texts.every(Boolean));
    assert.equal(new Set(texts).size, texts.length);
    for (const mistake of [...drill.mistakes]) {
      assert.ok(data.choices.includes(mistake.id), mistake.id);
      const { slots } = drill;
      guessBar(drill, slots.findIndex((s) => s.bar === slots[mistake.bar].bar)); // any note of the bar will do
      assert.ok(drill.asking, 'found');
      assert.ok(guessReason(drill, drill.asking.id));
    }
    assert.ok(allFound(drill));
  });
}
