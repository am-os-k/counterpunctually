// Fifth species in three voices. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOICES, makeExercise, withPlaces } from '../js/trio.js';
import { check, judge, openAt, toRow, fromRow } from '../js/trio5.js';
import { slotsFrom } from '../js/rhythm.js';
import { makeDrill, allFound, guessBar, guessReason } from '../js/drills.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const file = (name) => read(`content/exercises/trio5-${name}.json`);
const fux = file('fux'), answers = [...fux, ...read('content/exercises/trio-masters.json').filter((e) => e.trio === 5), ...file('one')], made = file('melodies'), drills = file('drills');
const twoVoices = read('content/exercises/melodies.json');
const reasons = Object.assign({}, ...['species1', 'species2', 'species3', 'species5', 'trio', 'trio2', 'trio3', 'trio4', 'trio5'].map((name) => read(`content/en/${name}.json`).reasons), read('content/en/lessons.json').reasons);

for (const data of answers) {
  test(`${data.id}: the answer has no mistakes, and guided mode allows it note by note`, () => {
    const ex = makeExercise(data), line = ex.answer.map(() => null);
    assert.deepEqual(check(ex, ex.answer).mistakes, []);
    // Your work is kept as a row of eighth notes, and comes back as it was.
    const again = fromRow(ex, toRow(ex, ex.answer));
    assert.deepEqual(check(withPlaces(ex, again.slots), again.line).mistakes, []);
    assert.deepEqual(again.line.map((n) => n.midi).filter((m, i, all) => m !== all[i - 1]), ex.answer.map((n) => n.midi).filter((m, i, all) => m !== all[i - 1]));
    const inOrder = [...line.keys()].sort((a, b) => ex.slots[a].bar - ex.slots[b].bar || (ex.slots[a].voice === ex.moving) - (ex.slots[b].voice === ex.moving));
    for (const i of inOrder) {
      const now = { ...ex, size: ex.slots[i].length * 8 };
      assert.ok(openAt(now, line, i).some((n) => n.name === ex.answer[i].name), `${VOICES[ex.slots[i].voice]} ${ex.slots[i].bar + 1}, note ${i}`);
      line[i] = ex.answer[i];
    }
  });
}

test('the melodies are the ones the course uses, and their answers are right', () => {
  for (const data of made) {
    const ex = makeExercise(data);
    const { notes } = twoVoices.find((m) => m.id === data.of);
    assert.deepEqual(ex.cantus.map((n) => n.name.slice(0, -1)), notes.map((n) => n.slice(0, -1)), data.id);
    assert.ok(data.write.includes(data.moving) && !data.write.includes(data.firmus));
    const places = slotsFrom(data.rhythm, data.start);
    assert.deepEqual([places.length, places.at(-1).bar], [data.voices[data.moving].length, notes.length - 1], data.id);
    assert.deepEqual(check(ex, ex.answer).mistakes, [], data.id);
  }
});

test('in guided mode every refusal has a reason, and an allowed note is on the list', () => {
  const ex = { ...makeExercise(fux[0]), size: 4 };
  const line = ex.answer.map(() => null);
  for (const i of [0, 4]) {
    const open = openAt(ex, line, i);
    assert.ok(open.length);
    for (const name of ['C4', 'F4', 'A4', 'B4', 'D5', 'E5']) {
      const { allowed, reasons: why } = judge(ex, line, i, note(name));
      assert.equal(allowed, !why.length);
      assert.ok(!allowed || open.some((n) => n.name === name));
    }
  }
});

const expected = {
  'trio5-1': 'notHeld4 8-9',
  'trio5-2': 'resolution5 8-9',
  'trio5-3': 'unprepared4 3',
  'trio5-4': 'trio3Leap 3',
  'trio5-5': 'trioParallel 5-6',
  'trio5-6': 'heldParallel4 3-4',
  'trio5-7': 'trio4Seventh 3-4',
  'trio5-8': 'trioClose 10',
  'trio5-9': 'eighthsPlace 2',
  'trio5-10': 'trioFourth 5',
  'trio5-11': 'trioHidden 2-3',
  'trio5-12': 'trioMinorEnd 10',
  'trio5-mixed-1': 'heldParallel4 3-4, notHeld4 8-9, trioClose 10',
  'trio5-mixed-2': 'unprepared4 3, trioDissonance 8, trioClose 10',
  'trio5-mixed-3': 'trio4Seventh 3-4, trio3Leap 7, trioClose 10',
  'trio5-mixed-4': 'trio3Leap 3, resolution5 8-9, trioMinorEnd 10',
};
test('no drill is missing from the list', () => assert.deepEqual(drills.map((d) => d.id), Object.keys(expected)));
for (const data of drills) {
  test(`${data.id} has the intended mistakes and no others, and can be repaired`, () => {
    const drill = makeDrill(data, fux);
    const bar = (i) => drill.slots[i].bar;
    assert.equal(drill.mistakes.map((m) => `${m.id} ${m.from === undefined || bar(m.from) === bar(m.bar) ? '' : bar(m.from) + 1 + '-'}${bar(m.bar) + 1}`).join(', '), expected[data.id]);
    for (const id of [...drill.mistakes.map((m) => m.id), ...data.choices]) assert.ok(data.choices.includes(id) && reasons[id], id);
    assert.deepEqual(drill.mistakesIn(drill.ex.answer), []);
    for (const m of [...drill.mistakes]) {
      guessBar(drill, drill.slots.findIndex((s) => s.bar === bar(m.bar)));
      assert.equal(drill.asking, m);
      assert.ok(guessReason(drill, m.id));
    }
    assert.ok(allFound(drill));
  });
}
