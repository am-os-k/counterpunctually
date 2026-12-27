import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { note, interval, fromMidi, respell } from '../js/music.js';
import { makeExercise, check, judge, openNotes, candidates } from '../js/species1.js';
import { shapeMarks } from '../js/melody.js';

const read = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url)));
const fux = read('content/exercises/species1-fux.json').map(makeExercise);
const words = read('content/en/species1.json');
const dorian = fux.find((e) => e.id === 'fux-d-above');
const ids = (r) => r.mistakes.map((m) => m.id);
const change = (bar, name) => dorian.answer.map((n, i) => (i === bar - 1 ? note(name) : n));

test('intervals', () => {
  const iv = (a, b) => interval(note(a), note(b)).label;
  assert.equal(iv('D4', 'A4'), 'P5');
  assert.equal(iv('E4', 'C#5'), 'M6');
  assert.equal(iv('E4', 'C5'), 'm6');
  assert.equal(iv('F4', 'B4'), 'A4');
  assert.equal(iv('B3', 'F4'), 'd5');
  assert.equal(iv('D4', 'F5'), 'm10');
  assert.equal(iv('F4', 'A5'), 'M10');
  assert.equal(iv('D4', 'D5'), 'P8');
  assert.equal(iv('Bb4', 'C#5'), 'A2');
});

test('black keys', () => {
  assert.equal(fromMidi(73).name, 'C#5');
  assert.equal(fromMidi(70).name, 'Bb4');
  assert.equal(fromMidi(68, -3).name, 'Ab4');
  assert.equal(fromMidi(71, -3).name, 'B4');
  assert.equal(fromMidi(70, 2).name, 'A#4');
  assert.equal(respell(note('C#5')).name, 'Db5');
  assert.equal(respell(note('Bb4')).name, 'A#4');
});

test("none of Fux's ten answers contains a mistake", () => {
  assert.equal(fux.length, 10);
  for (const ex of fux) assert.deepEqual(check(ex, ex.answer).mistakes, [], ex.id);
});

// One planted mistake per rule, all in the Dorian exercise.
const planted = [
  ['dissonance', 3, 'F4'], ['fourth', 4, 'G4'], ['startAbove', 1, 'F4'], ['ending', 11, 'A4'],
  ['closeAbove', 10, 'C5'], ['parallelPerfect', 9, 'C5', 10, 'B4'], ['hiddenPerfect', 4, 'F4', 5, 'D5'],
  ['tritoneLeap', 5, 'B4', 4, 'F4'], ['majorSixthLeap', 8, 'D5', 7, 'F4'], ['seventhLeap', 8, 'E5', 7, 'F4'],
  ['sixthDown', 4, 'F4', 3, 'C5', 5, 'E4'], ['foreignNote', 7, 'F#5'], ['unisonInside', 2, 'F4'],
  ['leadingNoteUp', 11, 'D4'], ['tooWideLeap', 5, 'E4', 6, 'F5'],
];
for (const [id, ...edits] of planted) {
  test('finds ' + id, () => {
    let line = dorian.answer;
    for (let k = 0; k < edits.length; k += 2) line = line.map((n, i) => (i === edits[k] - 1 ? note(edits[k + 1]) : n));
    if (id === 'parallelPerfect') line = change(2, 'C5').map((n, i) => (i === 2 ? note('B4') : n));
    if (id === 'sixthDown') line = change(4, 'F5').map((n, i) => (i === 4 ? note('A4') : n));
    assert.ok(ids(check(dorian, line)).includes(id), `${id} not in ${ids(check(dorian, line))}`);
  });
}

for (const ex of fux) {
  test('guided mode never leads into a dead end: ' + ex.id, () => {
    // Walk 60 random lines, always taking an offered note, in random bar order.
    let seed = 7;
    const random = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648), Math.floor((seed / 2147483648) * n));
    for (let run = 0; run < 60; run++) {
      const line = ex.cantus.map(() => null);
      const order = line.map((_, i) => i).sort(() => random(3) - 1);
      for (const i of order) {
        const open = openNotes(ex, line)[i];
        assert.ok(open.length, 'nothing left to choose');
        const pick = open[random(open.length)];
        assert.ok(judge(ex, line, i, pick).allowed);
        line[i] = pick;
      }
      assert.deepEqual(check(ex, line).mistakes, []);
    }
  });

  test("guided mode allows Fux's own answer: " + ex.id, () => {
    const line = ex.cantus.map(() => null);
    ex.answer.forEach((n, i) => {
      assert.ok(judge(ex, line, i, n).allowed, 'bar ' + (i + 1));
      line[i] = n;
    });
  });
}

test('sharps belong only to the modes that raise their leading note', () => {
  const phrygian = fux.find((e) => e.id === 'fux-e-above');
  const line = phrygian.answer.map((n, i) => (i === phrygian.answer.length - 2 ? note('D#5') : n));
  assert.ok(ids(check(phrygian, line)).includes('foreignNoteNoSharp'));
});

test('every blocked note comes with a reason, and every reason has words', () => {
  const source = readFileSync(new URL('../js/species1.js', import.meta.url), 'utf8');
  const used = new Set([...source.matchAll(/'([a-z]+[A-Za-z]+)', '(?:mistake|weak)'/g)].map((m) => m[1]));
  ['foreignNote', 'foreignNoteNoSharp', 'startAbove', 'startBelow', 'closeAbove', 'closeBelow', 'dissonance', 'fourth', 'parallelPerfect', 'hiddenPerfect',
    'tritoneLeap', 'chromaticStep', 'awkwardLeap', 'deadEnd', 'sameNote', 'twoLeaps', 'leapNotTurned', 'sameInterval', 'perfectRow',
    'twoPeaks', 'tritoneOutline', 'manyLeaps'].forEach((id) => used.add(id));
  for (const id of used) assert.ok(words.marks[id]?.title && words.marks[id]?.why, 'no words for ' + id);
  for (const n of candidates(dorian)) {
    const j = judge(dorian, dorian.cantus.map(() => null), 0, n);
    assert.ok(j.allowed || j.reasons.length);
  }
});

test('a cross relation is a mistake, whichever voice has the first note, and guided mode doesn’t offer it', () => {
  const cantus = ['D4', 'A4', 'E4', 'F4', 'D4', 'Bb4', 'G4', 'A4', 'F4', 'E4', 'D4'];
  const ex = makeExercise({ final: 'D', position: 'above', cantus });
  const line = ['D5', 'C5', 'G4', 'A4', 'B4', 'D5', 'E5', 'C5', 'D5', 'C#5', 'D5'].map(note);
  assert.deepEqual(check(ex, line).mistakes.map((m) => [m.id, m.from, m.bar, m.first.name, m.then.name]), [['crossRelation', 4, 5, 'B4', 'Bb4']]);
  const upTo = line.map((n, i) => (i < 4 ? n : null));
  assert.equal(judge(ex, upTo, 4, note('B4')).reasons[0].id, 'crossRelation');
  assert.ok(!openNotes(ex, upTo)[4].some((n) => n.name === 'B4'));
  const after = line.map((n, i) => (i === 6 ? note('B4') : n));
  assert.ok(check(ex, after).mistakes.some((m) => m.id === 'crossRelation' && m.from === 5 && m.bar === 6 && m.first.name === 'Bb4'));
});

test('three perfect consonances in a row get one remark, and two get none', () => {
  const ex = makeExercise({ final: 'D', position: 'above', cantus: ['D4', 'F4', 'E4', 'D4', 'G4', 'F4', 'E4', 'D4'] });
  const rows = (...names) => check(ex, names.map((n) => n && note(n))).weak.filter((m) => m.id === 'perfectRow').map((m) => [m.bar, m.bars]);
  assert.deepEqual(rows('D5', 'C5', 'G4', 'A4', 'B4', 'A4', 'C#5', 'D5'), []); // two at the start
  assert.deepEqual(rows('D5', 'C5', 'E5', 'F5', 'B4', 'A4', 'C#5', 'D5'), [[2, [0, 1, 2]]]);
  assert.deepEqual(rows('D5', 'C5', 'E5', 'D5', 'B4', 'A4', 'C#5', 'D5'), [[2, [0, 1, 2, 3]]]); // one remark, however long the row
  assert.deepEqual(rows('D5', 'C5', null, 'D5', 'G5', null, null, null), []); // an empty bar may still become a third
});

test('none of the old answers in first species has three perfect consonances in a row', () => {
  const masters = read('content/exercises/masters.json').filter((e) => e.species === 1).map(makeExercise);
  assert.equal(masters.length, 4);
  for (const ex of [...fux, ...masters]) assert.ok(!check(ex, ex.answer).weak.some((m) => m.id === 'perfectRow'), ex.id);
});

test('a note may stand for three bars, and the fourth gets a remark', () => {
  const same = (...names) => shapeMarks(names.map(note)).filter((m) => m.id === 'sameNote').map((m) => m.bars);
  assert.deepEqual(same('D4', 'A4', 'A4', 'A4', 'G4'), []);
  assert.deepEqual(same('D4', 'A4', 'A4', 'A4', 'A4', 'G4'), [[1, 2, 3, 4]]);
});
