// The rules of third species, tried on Fux's own answers. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeExercise, check, openNotes, judge, slotsOf } from '../js/shorter.js';
import { makeDrill, guessBar, guessReason, allFound } from '../js/drills.js';
import { note } from '../js/music.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url)));
const fux = read('exercises/species3-fux');
const drills = read('exercises/species3-drills');
const made = read('exercises/species3-melodies');
const reasons = Object.assign({}, ...['species1', 'species2', 'species3', 'lessons'].map((name) => read('en/' + name).reasons));
const all = (ex, line) => { const { mistakes, weak } = check(ex, line); return [...mistakes, ...weak].map((m) => m.id); };
const ids = (ex, line) => check(ex, line).mistakes.map((m) => m.id);
const part = (cantus, notes, list = ids) => {
  const ex = makeExercise({ species: 3, cantus: cantus.split(' '), answer: notes.split(' '), position: 'above', final: 'D', part: true });
  return list(ex, ex.answer);
};

test('four notes in each bar and one in the last', () => {
  assert.equal(slotsOf(11, false, 4).length, 41);
  assert.deepEqual(slotsOf(2, false, 4).map((s) => s.at), [0, 0.25, 0.5, 0.75, 0]);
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

test('a dissonance stands between two consonances, on the second, third or fourth note', () => {
  assert.deepEqual(part('D4 F4', 'D4 E4 F4 G4 A4'), []);
  assert.deepEqual(part('C4 B3', 'A4 G4 F4 E4 D4'), []);
  assert.deepEqual(part('B3 C4', 'D4 E4 F4 G4 A4'), ['dissonanceRow']);
  assert.deepEqual(part('C4 A3', 'E4 F4 E4 D4 C4'), ['dissonanceBack']);
  assert.deepEqual(part('C4 D4', 'E4 B4 A4 G4 F4'), ['dissonanceLeap']);
  assert.deepEqual(part('D4 F4', 'A4 B4 C5 D5 B4'), ['firstDissonance']);
});

test('the cambiata is the only leap from a dissonance, and it steps up afterwards', () => {
  assert.deepEqual(part('D4 C4', 'D5 C5 A4 B4 C5'), []);
  assert.deepEqual(part('D4 C4', 'D5 C5 A4 F4 E4'), ['cambiataTurn']);
  assert.deepEqual(part('D4 E4', 'A4 G4 B4 A4 G4'), ['dissonanceLeap']);
});

test('parallels: a mistake across the bar line, a remark from the third note, nothing from first to first', () => {
  assert.deepEqual(part('D4 E4', 'A4 F4 G4 A4 B4'), ['parallelPerfect']);
  assert.deepEqual(part('D4 C4', 'D5 B4 A4 F4 G4', all), ['parallelNear']);
  assert.deepEqual(part('E4 D4', 'E5 D5 B4 C5 D5', all), []);
});

test('a note that cannot be played is explained', () => {
  const ex = makeExercise(fux[0]);
  const line = ex.answer.map((n, i) => (i < 8 ? n : null));
  const verdict = judge(ex, line, 8, note('F5'));
  assert.equal(verdict.allowed, false);
  assert.deepEqual(verdict.reasons.map((m) => m.id), ['firstDissonance']);
});

for (const data of drills) {
  test(`${data.id}: every mistake can be found and named`, () => {
    const drill = makeDrill(data, fux);
    assert.equal(drill.mistakes.length, { single: 1, mixed: 3 }[data.group], drill.mistakes.map((m) => m.id).join());
    const texts = data.choices.map((id) => reasons[id]);
    assert.ok(texts.every(Boolean));
    assert.equal(new Set(texts).size, texts.length);
    for (const mistake of [...drill.mistakes]) {
      assert.ok(data.choices.includes(mistake.id), mistake.id);
      const { slots } = drill.ex;
      guessBar(drill, slots.findIndex((s) => s.bar === slots[mistake.bar].bar)); // any note of the bar will do
      assert.ok(drill.asking, 'found');
      assert.ok(guessReason(drill, drill.asking.id));
    }
    assert.ok(allFound(drill));
  });
}
