// The exercises with an answer by Bellermann, Beethoven and others: their own lines have to pass the checker.
// Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as species1 from '../js/species1.js';
import * as shorter from '../js/shorter.js';
import * as florid from '../js/florid.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/exercises/${name}.json`, import.meta.url)));
const masters = read('masters');

for (const data of masters) {
  test(`${data.id}: the answer breaks no rule and stays open in guided mode`, () => {
    const { makeExercise, check, openNotes, openAt } = { 1: species1, 5: florid }[data.species] ?? shorter;
    const ex = makeExercise(data);
    assert.equal(ex.answer.length, ex.slots?.length ?? ex.cantus.length);
    assert.deepEqual(check(ex, ex.answer).mistakes.map((m) => m.id), []);
    const line = ex.answer.map(() => null);
    ex.answer.forEach((n, i) => {
      const open = openAt ? openAt({ ...ex, slots: ex.slots.slice(0, i + 1), size: ex.slots[i].length * 8 }, line.slice(0, i + 1), i) : openNotes(ex, line)[i];
      assert.ok(open.some((o) => o.name === n.name), `${n.name} at ${i + 1}`);
      line[i] = n;
    });
  });
}

test('every exercise says whose answer it is and where it stands, and no answer comes twice', () => {
  assert.ok(masters.every((e) => e.answerBy && e.page));
  const others = [1, 2, 3, 4, 5].flatMap((n) => [...read(`species${n}-fux`), ...read(`species${n}-melodies`)]);
  const lines = [...masters, ...others].map((e) => [e.species ?? 1, e.position, ...e.cantus, ...e.answer].join());
  assert.equal(new Set(lines).size, lines.length);
});
