// Figured bass: Bach's chorales over his own figures. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check, chordOver, figuresIn, judge, makeExercise, openAt, sameAsAnswer, timeOf } from '../js/harmony.js';
import { makeDrill, allFound, guessBar } from '../js/drills.js';
import { nameAll } from './naming.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const [bach, one, drills] = ['bach', 'one', 'drills'].map((name) => read(`content/exercises/figured-${name}.json`));
const words = read('content/en/harmony.json');
const chorale = (id) => bach.find((e) => e.id === 'figured-chorale-' + id);
const all = [...bach, ...one.map((e) => ({ ...bach.find((whole) => whole.id === e.of), ...e }))];
const names = (chord) => chord.notes.map(({ n }) => n.name.slice(0, -1)).join(' ');

test('figures become chords', () => {
  for (const [bass, word, signature, expected] of [
    ['G3', '.', 1, 'G B D'], ['D3', '.', -2, 'D F A'], ['D3', '#', -2, 'D F# A'], ['F#3', '6', 1, 'F# A D'], ['B2', '#6', 0, 'B D G#'],
    ['C4', '5', 0, 'C E G'], ['D3', '65', 0, 'D F A B'], ['G3', '7', 0, 'G B D F'], ['A3', '42', 0, 'A B D F'],
  ]) assert.equal(names(chordOver(note(bass), word, signature)), expected, `${bass} ${word}`);
  assert.deepEqual(figuresIn('#6'), [{ number: 6, alter: 1 }]);
  assert.deepEqual(figuresIn('.'), []);
});

for (const data of all) {
  test(`${data.id}: all voices are equally long, and Bach's own notes have no mistake`, () => {
    const ex = makeExercise({ ...data, whole: true });
    assert.equal(new Set(ex.sung.map((notes) => notes.at(-1).end)).size, 1);
    assert.equal(data.figures.split(' ').length * 4, ex.sung[0].at(-1).end - ex.sung[0][0].start);
    assert.deepEqual(check(ex, ex.answer).mistakes, []);
  });
  test(`${data.id}: guided mode never leads to a dead end, whichever of its notes you take`, () => {
    const ex = makeExercise(data), count = ex.slots.length / ex.own.length;
    for (let turn = 1; turn < 6; turn++) {
      const line = ex.slots.map(() => null);
      let luck = turn * 7;
      for (let k = 0; k < count; k++) for (const voice of ex.own) {
        const i = ex.starts[voice] + k, open = openAt(ex, line, i);
        assert.ok(open.length, `${voice} ${k}`);
        assert.ok(judge(ex, line, i, open[0]).allowed);
        line[i] = open[(luck = (luck * 31 + 11) % 997) % open.length];
      }
      assert.deepEqual(check(ex, line).mistakes, []);
      assert.ok(sameAsAnswer(ex, line) <= line.length);
    }
  });
}

test('a note that is refused comes with a reason', () => {
  const ex = makeExercise(chorale('248-5')), line = ex.slots.map(() => null);
  for (const name of ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F#4', 'G4', 'A4']) {
    const { allowed, reasons } = judge(ex, line, 1, note(name));
    assert.equal(allowed, !reasons.length);
  }
});

test('your notes stand on the beats, and an upbeat comes before the first bar', () => {
  const ex = makeExercise(chorale('103-3'));
  assert.equal(ex.begin, 0.75);
  assert.equal(timeOf(ex, ex.slots[0]), 0.75);
  assert.ok(ex.slots.every((slot) => (slot.at * 4) % 1 === 0));
});

// What is wrong, and in which bars.
const expected = {
  'figured-1': 'hSign 1', 'figured-2': 'hNoThird 2', 'figured-3': 'hForeign 1', 'figured-4': 'hParallel 2', 'figured-5': 'hNoFigure 1',
  'figured-6': 'hAugmented 2', 'figured-7': 'hParallel 1', 'figured-8': 'hWideLeap 2',
  'figured-mixed-1': 'hSign 1, hNoThird 2', 'figured-mixed-2': 'hForeign 1, hNoThird 2', 'figured-mixed-3': 'hNoThird 1, hSign 2',
};
test('each exercise with mistakes has exactly the ones it is meant to have, and Bach repairs them', () => {
  assert.deepEqual(drills.map((d) => d.id).sort(), Object.keys(expected).sort());
  for (const data of drills) {
    const drill = makeDrill(data, bach);
    const barOf = (m) => drill.slots[m.bar].bar + (drill.ex.begin ? 0 : 1);
    assert.equal(drill.mistakes.map((m) => `${m.id} ${barOf(m)}`).join(', '), expected[data.id], data.id);
    assert.deepEqual(drill.mistakesIn(drill.ex.answer), []);
    for (const id of [...data.choices, ...drill.mistakes.map((m) => m.id)]) assert.ok(words.reasons[id], id);
    for (const mistake of drill.mistakes) {
      assert.ok(data.choices.includes(mistake.id));
      guessBar(drill, mistake.bar);
      nameAll(drill);
    }
    assert.ok(allFound(drill));
  }
});
