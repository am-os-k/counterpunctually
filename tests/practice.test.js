// The exercises without an answer, for every melody of the collection. Run with: node --test
//
// Each of them has to be possible: guided mode goes through some of them from the first note to the last. ALL=1 in front of
// the command goes through all of them, which takes some minutes. Do that after adding melodies.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as species1 from '../js/species1.js';
import * as shorter from '../js/shorter.js';
import * as trio from '../js/trio.js';
import * as trio2 from '../js/trio2.js';
import * as trio3 from '../js/trio3.js';
import * as trio4 from '../js/trio4.js';
import * as trio5 from '../js/trio5.js';
import * as florid from '../js/florid.js';
import * as quartet from '../js/quartet.js';
import * as quartet2 from '../js/quartet2.js';
import { placesFor } from '../js/practice.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url));
globalThis.fetch = async (path) => new Response(read(path));
const { exercises, linesAgainst } = await import('../js/content.js');
const collection = JSON.parse(read('content/exercises/melodies.json'));
const KINDS = [1, 2, 3, 4, 5, 'swap', 'trio', 'trio2', 'trio3', 'trio4', 'trio5', 'quartet', 'quartet2', 'quartet3', 'quartet4', 'quartet5'];

test('only an old teacher gives an answer, and every melody can be used everywhere', () => {
  for (const e of exercises.filter((e) => (e.cantus && e.position) || (e.voices && e.write))) {
    const answer = e.voices ? e.write.every((voice) => e.voices[voice]) : Boolean(e.answer);
    assert.equal(answer, Boolean(e.figure || e.answerBy), e.id);
  }
  for (const melody of collection) for (const kind of KINDS) {
    const lines = linesAgainst(melody, kind);
    assert.deepEqual([...new Set(lines.map(({ e }) => e.firmus ?? e.position))], placesFor(kind), `${melody.id} ${kind}`);
    for (const { e, by } of lines) assert.equal(Boolean(by), Boolean(e.figure || e.answerBy), e.id);
  }
});

test('the voice that moves stays the same, because progress is saved with it', () => {
  const moving = (id) => exercises.find((e) => e.id === id).moving;
  assert.deepEqual(['trio2-schenker-c-upper', 'trio2-bellermann-a2-upper', 'trio3-fux-e-lower', 'trio4-bellermann-c2-middle', 'trio5-fux-f-middle'].map(moving), ['middle', 'middle', 'middle', 'upper', 'upper']);
});

function goThrough(e, { makeExercise, check, judge, openAt, openNotes }, turn = 0) {
  const ex = makeExercise(e), line = (ex.slots ?? ex.cantus).map(() => null);
  const inOrder = [...line.keys()].sort((a, b) => (e.voices ? ex.slots[a].bar - ex.slots[b].bar || ex.slots[b].length - ex.slots[a].length : a - b));
  for (const i of inOrder) {
    const open = openAt ? openAt(ex, line, i) : openNotes(ex, line)[i];
    assert.ok(open.length, `${e.id}: nothing fits at ${i + 1}`);
    const n = open[(i * (7 + 5 * turn) + turn) % open.length];
    if (openAt) assert.ok(judge(ex, line, i, n).allowed, `${e.id}: ${n.name} is lit at ${i + 1}, but refused`);
    line[i] = n;
  }
  assert.deepEqual(check(ex, line).mistakes, [], e.id);
  return line;
}

// Fifth species is all species together, so there a line in half notes from fourth species has to do.
const rules = { 1: species1, 2: shorter, 3: shorter, 4: shorter, swap: florid, trio, trio2: { ...trio2, makeExercise: trio.makeExercise }, trio3: { ...trio3, makeExercise: trio.makeExercise },
  trio4: { ...trio4, makeExercise: trio.makeExercise }, quartet: { ...quartet, makeExercise: trio.makeExercise },
  quartet2: { ...quartet2, makeExercise: trio.makeExercise }, quartet3: { ...trio3, makeExercise: trio.makeExercise }, quartet4: { ...trio4, makeExercise: trio.makeExercise } };
for (const kind of KINDS.filter((kind) => rules[kind])) {
  test(`${kind}: there is always a way from the first note to the last`, () => {
    const made = collection.flatMap((melody) => linesAgainst(melody, kind)).filter(({ by }) => !by).map(({ e }) => e);
    const step = process.env.ALL ? 1 : { 1: 1, 2: 5, 4: 5 }[kind] ?? 41;
    made.filter((_, i) => i % step === 0).forEach((e) => {
      const line = goThrough(e, rules[kind]);
      if (kind === 'trio4') {
        const ex = trio.makeExercise({ ...e, trio: 5, rest: undefined });
        assert.equal(ex.answer, null);
        assert.ok([0, 1, 2, 3].some((turn) => !trio5.check(ex, turn ? goThrough(e, rules[kind], turn) : line).mistakes.length), e.id);
      }
      if (kind === 4) assert.equal(florid.makeExercise({ ...e, species: 5 }).slots.length, line.length);
    });
  });
}
