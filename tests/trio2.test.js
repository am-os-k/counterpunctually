// Second species in three voices. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOICES, makeExercise, placeOf } from '../js/trio.js';
import { check, judge, openAt } from '../js/trio2.js';
import { makeDrill, allFound, guessBar, guessReason } from '../js/drills.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const fux = read('content/exercises/trio2-fux.json');
const masters = read('content/exercises/trio-masters.json').filter((e) => e.trio === 2);
const one = read('content/exercises/trio2-one.json');
const melodies = read('content/exercises/trio2-melodies.json');
const drills = read('content/exercises/trio2-drills.json');
const words = read('content/en/trio2.json');
const all = { ...read('content/en/species1.json').reasons, ...read('content/en/trio.json').reasons, ...words.reasons };
const twoVoices = read('content/exercises/melodies.json');

for (const data of [...fux, ...masters, ...one]) {
  test(`${data.id}: the answer has no mistakes, and guided mode allows it note by note`, () => {
    const ex = makeExercise(data), line = ex.answer.map(() => null);
    assert.deepEqual(check(ex, ex.answer).mistakes, []);
    const inOrder = [...line.keys()].sort((a, b) => ex.slots[a].bar - ex.slots[b].bar);
    for (const i of inOrder) {
      assert.ok(openAt(ex, line, i).some((n) => n.name === ex.answer[i].name), `${VOICES[ex.slots[i].voice]} ${ex.slots[i].bar + 1}`);
      line[i] = ex.answer[i];
    }
  });
}

test('the melodies are the ones the course uses, and their answers are right', () => {
  assert.equal(melodies.length, 77);
  for (const data of [...fux, ...one, ...melodies]) {
    const ex = makeExercise(data);
    const { notes } = twoVoices.find((m) => m.id === data.of);
    assert.deepEqual(ex.cantus.map((n) => n.name.slice(0, -1)), notes.map((n) => n.slice(0, -1)), data.id);
    for (const voice of VOICES) assert.equal(data.voices[voice].length, voice === data.moving ? 2 * notes.length - 2 : notes.length);
    assert.ok(data.write.includes(data.moving) && !data.write.includes(data.firmus));
    assert.deepEqual(check(ex, ex.answer).mistakes, [], data.id);
  }
});

const made = (id) => makeExercise(fux.find((e) => e.id === id));
const ids = (list) => list.map((m) => m.id);

test('a dissonance is fine in the weak half, but only in passing', () => {
  const ex = made('trio2-e-upper');
  const place = placeOf(ex, 0, 2, 0.5); // the G over D, on its way from F to A
  assert.equal(ex.answer[place].name, 'G4');
  const next = (name) => ids(check(ex, ex.answer.map((n, i) => (i === place + 1 ? note(name) : n))).mistakes);
  assert.ok(next('C5').includes('trioPassLeap'));
  assert.ok(next('F4').includes('trioPassBack'));
});

test('two fifths with a third between them are only worth a look', () => {
  const ex = made('trio2-e-middle');
  assert.equal(ids(check(ex, ex.answer).weak).filter((id) => id === 'trioThirdLeap').length, 2);
});

test('in guided mode every refusal has a reason, and an allowed note leaves a way to the end', () => {
  const ex = made('trio2-d-lower');
  const line = ex.answer.map(() => null);
  for (const i of [0, 4, 11, 25]) {
    const open = openAt(ex, line, i);
    assert.ok(open.length);
    for (const name of ['C3', 'D3', 'F3', 'A3', 'C4', 'D4', 'F4', 'A4']) {
      const { allowed, reasons } = judge(ex, line, i, note(name));
      assert.equal(allowed, !reasons.length);
      assert.ok(!allowed || open.some((n) => n.name === name));
    }
  }
});

// What is wrong, and in which bars.
const expected = {
  'trio2-1': 'trioPassBack 4',
  'trio2-2': 'trioPassLeap 4',
  'trio2-3': 'trioFourth 3',
  'trio2-4': 'trioDissonance 7',
  'trio2-5': 'trioHeldEarly 5-6',
  'trio2-6': 'trioBeats 3-4',
  'trio2-7': 'trioParallel 1-2',
  'trio2-8': 'trioClose 10',
  'trio2-9': 'trioClash 4',
  'trio2-10': 'trioHidden 7-8',
  'trio2-11': 'trioResolve 11',
  'trio2-12': 'trioMinorEnd 10',
  'trio2-mixed-1': 'trioFourth 1, trioBeats 3-4, trioClose 10',
  'trio2-mixed-2': 'trioParallel 1-2, trioFourth 5, trioPassLeap 8',
  'trio2-mixed-3': 'trioPassBack 4, seventhLeap 8-9, trioBeats 10-11',
  'trio2-mixed-4': 'trioHeldEarly 4-5, trioHidden 7-8, trioPassBack 9',
  'trio2-beethoven': 'trioHidden 3-4, trioBeats 3-4',
};
test('no drill is missing from this list', () => assert.deepEqual(drills.map((d) => d.id), Object.keys(expected)));

for (const data of drills) {
  test(`${data.id} has the intended mistakes and no others, and can be repaired`, () => {
    const drill = makeDrill(data, fux);
    const bar = (i) => drill.ex.slots[i].bar;
    assert.equal(drill.mistakes.map((m) => `${m.id} ${m.from === undefined || bar(m.from) === bar(m.bar) ? '' : bar(m.from) + 1 + '-'}${bar(m.bar) + 1}`).join(', '), expected[data.id]);
    for (const id of [...drill.mistakes.map((m) => m.id), ...data.choices]) assert.ok(data.choices.includes(id) && all[id], id);
    assert.deepEqual(drill.mistakesIn(drill.ex.answer), []);
    for (const m of [...drill.mistakes]) {
      guessBar(drill, drill.ex.slots.findIndex((s) => s.bar === bar(m.bar)));
      assert.equal(drill.asking, m);
      assert.ok(guessReason(drill, m.id));
    }
    assert.ok(allFound(drill));
  });
}
