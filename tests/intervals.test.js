// Part 2 (short questions) and Bellermann's melodies. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeQuestions, answerOf, problemOf, CHOICES } from '../js/quiz.js';
import { makeDrill } from '../js/drills.js';
import { makeExercise, check } from '../js/species1.js';
import { makeMelody, check as checkMelody } from '../js/melody.js';
import { interval, note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const fux = read('content/exercises/species1-fux.json');
const bellermann = read('content/exercises/species1-bellermann.json');
const intervals = read('content/exercises/intervals.json');
const { quiz: text, lessons } = read('content/en/lessons.json');

// The same "random" numbers every time.
function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

for (const data of intervals.filter((e) => e.quiz)) {
  test(`${data.id}: every question has the right answer, and every kind of answer comes up`, () => {
    const seen = new Set();
    for (let seed = 1; seed <= 25; seed++) {
      const questions = makeQuestions(data, fux, seeded(seed * 7919));
      assert.equal(questions.length, data.count);
      for (const { lower, upper, answer } of questions) {
        assert.equal(answerOf(data.quiz, lower, upper), answer);
        lower.forEach((n, i) => assert.ok(upper[i].midi >= n.midi && upper[i].alter === 0));
        seen.add(answer);
      }
    }
    assert.deepEqual([...seen].sort(), [...CHOICES[data.quiz]].sort());
    for (const id of CHOICES[data.quiz]) assert.ok(text.answers[id]);
  });
}

test('the problems are named as in the lessons', () => {
  const p = (lower, upper) => problemOf(lower.split(' ').map(note), upper.split(' ').map(note));
  assert.equal(p('D4 E4', 'A4 B4'), 'parallelPerfect');
  assert.equal(p('D4 E4', 'F4 B4'), 'hiddenPerfect');
  assert.equal(p('F4 E4', 'A4 B4'), 'fine');
  assert.equal(p('D4 E4', 'F4 A4'), 'fourth');
  assert.equal(p('D4 E4', 'F4 F4'), 'dissonance');
  assert.equal(p('D4 E4', 'F4 G4'), 'fine');
});

test('the examples in the lessons of part 2 show what the text says', () => {
  for (const id of ['consonance', 'motion', 'rules']) {
    for (const { good, cantus, notes } of lessons[id].blocks.filter((b) => b.cantus)) {
      const lower = cantus.map(note), upper = notes.map(note);
      const clean = lower.every((n, i) => interval(n, upper[i]).kind !== 'dissonant') && lower.slice(1).every((_, i) => problemOf(lower.slice(i, i + 2), upper.slice(i, i + 2)) === 'fine');
      assert.equal(clean, good, cantus + ' / ' + notes);
    }
  }
});

const expected = { 'find-2': 'hiddenPerfect 9', 'find-3': 'parallelPerfect 9', 'find-4': 'fourth 6' };
for (const data of intervals.filter((e) => e.changes)) {
  test(`${data.id} has exactly one mistake, the intended one`, () => {
    const { mistakes } = makeDrill(data, fux);
    assert.equal(mistakes.map((m) => `${m.id} ${m.bar + 1}`).join(), expected[data.id]);
    assert.ok(data.choices.includes(mistakes[0].id));
  });
}

for (const data of bellermann) {
  test(`${data.id}: a good melody, and an answer without mistakes`, () => {
    assert.deepEqual(checkMelody(makeMelody({ notes: data.cantus, blank: 'all' }), data.cantus.map(note)).mistakes, []);
    const ex = makeExercise(data);
    const { mistakes, weak } = check(ex, ex.answer);
    assert.deepEqual([...mistakes, ...weak], []);
  });
}
