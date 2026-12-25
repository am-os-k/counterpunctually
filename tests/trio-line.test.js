// Third and fourth species in three voices. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOICES, makeExercise, placeOf } from '../js/trio.js';
import * as trio3 from '../js/trio3.js';
import * as trio4 from '../js/trio4.js';
import { makeDrill, allFound, guessBar, guessReason } from '../js/drills.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const twoVoices = read('content/exercises/melodies.json');
const reasons = Object.assign({}, ...['species1', 'species2', 'species3', 'trio', 'trio2', 'trio3', 'trio4'].map((name) => read(`content/en/${name}.json`).reasons));
const lessonReasons = read('content/en/lessons.json').reasons;

// For each species: its rules, how many notes a bar has, how many melodies have a worked-out answer, and the mistakes
// in each drill with the bars they are in.
const species = {
  3: {
    rules: trio3, count: 4, melodies: 78,
    expected: {
      'trio3-1': 'trio3Leap 9',
      'trio3-2': 'trioFourth 9',
      'trio3-3': 'cambiataTurn 3',
      'trio3-4': 'trioParallel 8-9',
      'trio3-5': 'trio3Row 4',
      'trio3-6': 'trioHidden 3-4',
      'trio3-7': 'trioDissonance 3',
      'trio3-8': 'trioClose 10',
      'trio3-9': 'trioClash 5',
      'trio3-10': 'repeated2 1-2',
      'trio3-11': 'trioMinorEnd 11',
      'trio3-mixed-1': 'cambiataTurn 3, trioParallel 8-9, trioClose 10',
      'trio3-mixed-2': 'trioDissonance 4, trio3Row 7, trioParallel 11-12',
      'trio3-mixed-3': 'trioDissonance 3, trioFourth 6, cambiataTurn 10',
      'trio3-mixed-4': 'trioParallel 2-3, trioFourth 8, trioClose 10',
    },
  },
  4: {
    rules: trio4, count: 2, melodies: 75,
    expected: {
      'trio4-1': 'notHeld4 4-5',
      'trio4-2': 'trioFourth 8',
      'trio4-3': 'resolution4 7-8',
      'trio4-4': 'unprepared4 6',
      'trio4-5': 'trio4Close 9-10',
      'trio4-6': 'heldParallel4 2-3',
      'trio4-7': 'trioClose 10',
      'trio4-8': 'trio4Seventh 3',
      'trio4-9': 'trioParallel 7-8',
      'trio4-10': 'trioDissonance 8',
      'trio4-11': 'trioMinorEnd 10',
      'trio4-12': 'trioPassLeap 4',
      'trio4-mixed-1': 'heldParallel4 2-3, notHeld4 7-8, trioClose 10',
      'trio4-mixed-2': 'trioDissonance 3, resolution4 7-8, trioMinorEnd 10',
      'trio4-mixed-3': 'trio4Seventh 3, notHeld4 7-8, trioClose 10',
      'trio4-mixed-4': 'trioDissonance 3, trioPassLeap 4, unprepared4 9',
    },
  },
};

for (const [number, { rules, count, melodies, expected }] of Object.entries(species)) {
  const { check, judge, openAt } = rules;
  const file = (name) => read(`content/exercises/trio${number}-${name}.json`);
  const masters = [...file('fux'), ...file('bellermann')], one = file('one'), made = file('melodies'), drills = file('drills');

  for (const data of [...masters, ...one]) {
    test(`${data.id}: the answer has no mistakes, and guided mode allows it note by note`, () => {
      const ex = makeExercise(data), line = ex.answer.map(() => null);
      assert.deepEqual(check(ex, ex.answer).mistakes, []);
      const inOrder = [...line.keys()].sort((a, b) => ex.slots[a].bar - ex.slots[b].bar || ex.slots[b].length - ex.slots[a].length);
      for (const i of inOrder) {
        assert.ok(openAt(ex, line, i).some((n) => n.name === ex.answer[i].name), `${VOICES[ex.slots[i].voice]} ${ex.slots[i].bar + 1}`);
        line[i] = ex.answer[i];
      }
    });
  }

  test(`species ${number}: the melodies are the ones the course uses, and their answers are right`, () => {
    assert.equal(made.length, melodies);
    for (const data of [...masters, ...one, ...made]) {
      const ex = makeExercise(data);
      const { notes } = twoVoices.find((m) => m.id === data.of);
      assert.deepEqual(ex.cantus.map((n) => n.name.slice(0, -1)), notes.map((n) => n.slice(0, -1)), data.id);
      for (const voice of VOICES) {
        const long = data.voices[voice].length;
        assert.ok(voice === data.moving ? [0, 1].includes(count * (notes.length - 1) + 1 - long) : long === notes.length, data.id);
      }
      assert.ok(data.write.includes(data.moving) && !data.write.includes(data.firmus));
      assert.deepEqual(check(ex, ex.answer).mistakes, [], data.id);
    }
  });

  test(`species ${number}: in guided mode every refusal has a reason, and an allowed note leaves a way to the end`, () => {
    const ex = makeExercise(masters[0]);
    const line = ex.answer.map(() => null);
    for (const i of [0, 4, 11, line.length - 2]) {
      const open = openAt(ex, line, i);
      assert.ok(open.length);
      for (const name of ['C3', 'D3', 'A3', 'C4', 'D4', 'F4', 'A4', 'D5']) {
        const { allowed, reasons } = judge(ex, line, i, note(name));
        assert.equal(allowed, !reasons.length);
        assert.ok(!allowed || open.some((n) => n.name === name));
      }
    }
  });

  test(`species ${number}: no drill is missing from the list`, () => assert.deepEqual(drills.map((d) => d.id), Object.keys(expected)));
  for (const data of drills) {
    test(`${data.id} has the intended mistakes and no others, and can be repaired`, () => {
      const drill = makeDrill(data, masters);
      const bar = (i) => drill.ex.slots[i].bar;
      assert.equal(drill.mistakes.map((m) => `${m.id} ${m.from === undefined || bar(m.from) === bar(m.bar) ? '' : bar(m.from) + 1 + '-'}${bar(m.bar) + 1}`).join(', '), expected[data.id]);
      for (const id of [...drill.mistakes.map((m) => m.id), ...data.choices]) assert.ok(data.choices.includes(id) && (reasons[id] ?? lessonReasons[id]), id);
      assert.deepEqual(drill.mistakesIn(drill.ex.answer), []);
      for (const m of [...drill.mistakes]) {
        guessBar(drill, drill.ex.slots.findIndex((s) => s.bar === bar(m.bar)));
        assert.equal(drill.asking, m);
        assert.ok(guessReason(drill, m.id));
      }
      assert.ok(allFound(drill));
    });
  }
}

const made = (id) => makeExercise(read(`content/exercises/${id.slice(0, 5)}-${/bell/.test(id) ? 'bellermann' : 'fux'}.json`).find((e) => e.id === id));
const ids = (list) => list.map((m) => m.id);

test('the cambiata: from the second quarter without a remark, from the fourth with one', () => {
  const ex = made('trio3-d-upper-1');
  assert.ok(!ids(check3(ex).weak).some((id) => /^trio3/.test(id)));
  assert.ok(ids(check3(made('trio3-bellermann-c-lower')).weak).includes('trio3Late'));
  const after = placeOf(ex, 0, 2, 0.75); // the A after C, B, G
  assert.equal(ex.answer[after].name, 'A4');
  assert.deepEqual(ids(trio3.check(ex, ex.answer.map((n, i) => (i === after ? note('C5') : n))).mistakes), ['cambiataTurn']);
});
const check3 = (ex) => trio3.check(ex, ex.answer);
