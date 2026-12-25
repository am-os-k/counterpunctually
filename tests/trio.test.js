// First species in three voices. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOICES, makeExercise, check, judge, openAt, placeOf, chordAt, chordKind } from '../js/trio.js';
import { makeDrill, allFound, guessBar, guessReason } from '../js/drills.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const fux = read('content/exercises/trio-fux.json');
const masters = read('content/exercises/trio-masters.json').filter((e) => !e.trio);
const one = read('content/exercises/trio-one.json');
const melodies = read('content/exercises/trio-melodies.json');
const drills = read('content/exercises/trio-drills.json');
const words = read('content/en/trio.json');
const all = { ...read('content/en/species1.json').reasons, ...words.reasons };
const twoVoices = read('content/exercises/melodies.json');

for (const data of [...fux, ...masters, ...one]) {
  test(`${data.id}: the answer has no mistakes, and guided mode allows it note by note`, () => {
    const ex = makeExercise(data), line = ex.answer.map(() => null);
    assert.deepEqual(check(ex, ex.answer).mistakes, []);
    for (let bar = 0; bar < ex.cantus.length; bar++) {
      for (const voice of ex.own) {
        const i = placeOf(ex, voice, bar);
        assert.ok(openAt(ex, line, i).some((n) => n.name === ex.answer[i].name), `${VOICES[voice]} ${bar + 1}`);
        line[i] = ex.answer[i];
      }
    }
  });
}

test('the melodies are the ones the course uses, in another octave at most, and their answers are right', () => {
  assert.equal(fux.length + melodies.length, 3 * twoVoices.length);
  for (const data of [...fux, ...one, ...melodies]) {
    const ex = makeExercise(data);
    const { notes } = twoVoices.find((m) => m.id === data.of);
    assert.deepEqual(ex.cantus.map((n) => n.name.slice(0, -1)), notes.map((n) => n.slice(0, -1)), data.id);
    for (const voice of VOICES) assert.equal(data.voices[voice].length, notes.length);
    assert.ok(!data.write.includes(data.firmus));
    assert.deepEqual(check(ex, ex.answer).mistakes, [], data.id);
  }
});

const made = (id) => makeExercise(fux.find((e) => e.id === id));
function changed(id, changes) {
  const ex = made(id);
  const line = [...ex.answer];
  for (const [place, name] of Object.entries(changes)) {
    const [voice, bar] = place.split(' ');
    line[placeOf(ex, VOICES.indexOf(voice), bar - 1)] = note(name);
  }
  return check(ex, line);
}
const ids = (list) => list.map((m) => m.id);

test('a fourth counts with the lowest voice only', () => {
  assert.deepEqual(ids(changed('trio-f-middle', { 'upper 8': 'A4' }).mistakes), ['trioFourth']);
  const ex = made('trio-d-upper');
  assert.equal(chordKind(chordAt(ex, ex.answer, 2)), 'triad');
});

test('the hidden fifth that Fux defends is only worth another look', () => {
  const ex = made('trio-d-upper');
  assert.ok(ids(check(ex, ex.answer).weak).includes('trioHiddenBass'));
});

test('in guided mode a note that leads nowhere is refused, with a reason', () => {
  const ex = made('trio-d-lower');
  const line = ex.answer.map(() => null);
  for (const name of ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4']) {
    const { allowed, reasons } = judge(ex, line, 9, note(name));
    assert.equal(allowed, !reasons.length);
  }
  assert.ok(openAt(ex, line, 9).length > 0);
});

// What is wrong, and in which bars.
const expected = {
  'trio-pupil-1': 'trioAllSame 1-2',
  'trio-pupil-2': 'trioUnison 9',
  'trio-pupil-3': 'seventhLeap 8-9',
  'trio-1': 'trioFourth 8',
  'trio-2': 'trioClash 9',
  'trio-3': 'trioParallel 2-3',
  'trio-4': 'trioHidden 2-3',
  'trio-5': 'trioClose 11',
  'trio-6': 'trioMinorEnd 10',
  'trio-mixed-1': 'trioClash 2, trioFourth 9, trioClose 13',
  'trio-mixed-2': 'trioFourth 1, trioHidden 4-5, trioClose 10',
  'trio-mixed-3': 'trioParallel 1-2, majorSixthLeap 5-6, trioDissonance 9',
  'trio-7': 'trioDissonance 5',
  'trio-8': 'trioParallel 5-6',
  'trio-9': 'trioStart 1',
  'trio-10': 'trioClash 7',
  'trio-11': 'majorSixthLeap 1-2',
  'trio-mixed-4': 'trioClash 5, trioHidden 7-8, trioMinorEnd 10',
  'trio-beethoven': 'trioHidden 1-2',
};
test('no drill is missing from this list', () => assert.deepEqual(drills.map((d) => d.id), Object.keys(expected)));

for (const data of drills) {
  test(`${data.id} has the intended mistakes and no others, and can be repaired`, () => {
    const drill = makeDrill(data, fux);
    const bar = (i) => drill.ex.slots[i].bar;
    assert.equal(drill.mistakes.map((m) => `${m.id} ${m.from === undefined ? '' : bar(m.from) + 1 + '-'}${bar(m.bar) + 1}`).join(', '), expected[data.id]);
    for (const id of [...drill.mistakes.map((m) => m.id), ...data.choices]) assert.ok(data.choices.includes(id) && all[id], id);
    assert.deepEqual(drill.mistakesIn(drill.ex.answer), []);
    for (const id in words.teacher[data.id]) assert.ok(drill.mistakes.some((m) => m.id === id));
    for (const m of [...drill.mistakes]) {
      // Any of the voices will do, when you point at the bar.
      guessBar(drill, bar(m.bar));
      assert.equal(drill.asking, m);
      assert.ok(guessReason(drill, m.id));
    }
    assert.ok(allFound(drill));
  });
}
