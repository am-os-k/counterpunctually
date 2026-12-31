// Exercises by Beethoven and Albrechtsberger that our rules don't all accept. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeExercise } from '../js/trio.js';
import * as trio3 from '../js/trio3.js';
import { makeDrill } from '../js/drills.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const notes = read('content/en/albrechtsberger.json').notes;

test('an answer breaks only the rules that it says it does, and has a note about them', () => {
  for (const data of read('content/exercises/trio-masters.json').filter((e) => e.keeps)) {
    const ex = makeExercise(data);
    assert.deepEqual([...new Set(trio3.check(ex, ex.answer).mistakes.map((m) => m.id))], data.keeps, data.id);
    assert.ok(notes[data.id], data.id);
  }
});

const expected = { 'quartet2-beethoven-h21': 'quartetParallel 7-8' };

test('a corrected exercise has the teacher’s mistakes only, and his line has none', () => {
  for (const data of read('content/exercises/historical-drills.json')) {
    const drill = makeDrill(data, []);
    const bars = (m) => [...new Set([m.from, m.bar].filter((i) => i != null).map((i) => drill.slots[i].bar + 1))].join('-');
    assert.equal(drill.mistakes.map((m) => `${m.id} ${bars(m)}`).join(', '), expected[data.id], data.id);
    assert.deepEqual(drill.mistakesIn(drill.ex.answer), [], data.id);
    assert.ok(drill.mistakes.every((m) => data.choices.includes(m.id)), data.id);
  }
});
