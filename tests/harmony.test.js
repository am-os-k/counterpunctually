// Figured bass: Bach's chorales over his own figures. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { candidates, check, chordOver, figuresIn, judge, makeExercise, openAt, possible, readChord, sameAsAnswer, timeOf } from '../js/harmony.js';
import { makeDrill, allFound, guessBar } from '../js/drills.js';
import { nameAll } from './naming.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const [bach, one, drills] = ['bach', 'one', 'drills'].map((name) => ['figured', 'figured2', 'middle', 'bass'].flatMap((part) => read(`content/exercises/${part}-${name}.json`)));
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
    assert.equal(new Set(ex.sung.filter((notes) => notes.length).map((notes) => notes.at(-1).end)).size, 1);
    if (!ex.free) assert.equal(data.figures.split(' ').length * 4, ex.sung[0].at(-1).end - ex.sung[0][0].start);
    assert.deepEqual(check(ex, ex.answer).mistakes, []);
  });
  test(`${data.id}: guided mode never leads to a dead end, whichever of its notes you take`, () => {
    const ex = makeExercise(data), count = ex.slots.length / ex.own.length;
    for (let turn = 1; turn < (ex.own.length > 2 ? 2 : 6); turn++) { // with three voices of yours it takes long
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

test('a dissonance is held over, stays with one voice and goes down a step', () => {
  // The last four chords of a line, with a 9 that goes to an 8: only the third voice is changed.
  const end = { ...bach.find((e) => e.id === 'figured2-chorale-103-4'), whole: true }, ex = makeExercise(end);
  const found = (changes) => {
    const line = ex.answer.map((n, i) => (changes[i - ex.starts[2] + 1] && ex.slots[i].voice === 2 ? note(changes[i - ex.starts[2] + 1]) : n));
    const { mistakes, weak } = check(ex, line, true);
    return [...mistakes, ...weak].map((m) => m.id);
  };
  assert.deepEqual(found({}), []);
  assert.deepEqual(found({ 8: 'G3' }), ['hResolve']);
  assert.ok(found({ 6: 'G3' }).includes('hPrepare'));
  assert.deepEqual(chordOver(note('G3'), '7', 0).tense, [7]);
  assert.deepEqual(chordOver(note('B3'), '65', 0).tense, [5]);
  assert.deepEqual(chordOver(note('D3'), '43', 0).tense, [3]);
  assert.deepEqual(chordOver(note('D3'), '54', 0).tense, [4]);
  assert.deepEqual(chordOver(note('F3'), '642', 0).tense, []); // the bass has it
  assert.deepEqual(chordOver(note('F3'), '64', 0).tense, []);
});

test('without figures the notes are read as a chord', () => {
  const chord = (...names) => readChord(names.map(note)), kind = (...names) => { const c = chord(...names); return c && (c.bare ? 'bare' : `${c.root.name[0]} ${c.kind} ${c.tense}`); };
  assert.equal(kind('G4', 'E4', 'C4', 'C3'), 'C major ');
  assert.equal(kind('G4', 'C4', 'G3', 'E3'), 'C major ');
  assert.equal(kind('A4', 'C4', 'A3', 'E3'), 'A minor ');
  assert.equal(kind('F4', 'D4', 'B3', 'G3'), 'G seventh 7');
  assert.equal(kind('F4', 'D4', 'G3', 'B2'), 'G seventh 5');
  assert.equal(kind('G4', 'F4', 'C4', 'C3'), 'C held 4');
  assert.equal(kind('G4', 'C4', 'G3', 'C3'), 'bare');
  assert.equal(kind('G4', 'F#4', 'E4', 'C3'), null);
  assert.equal(kind('G#4', 'E4', 'C4', 'C3'), null); // an augmented triad
});

test('without figures: the chords that fit the tune and the bass, and the notes to choose from', () => {
  const ex = makeExercise(bach.find((e) => e.id === 'middle-chorale-141-1'));
  assert.deepEqual(possible(ex, 2).map(({ root, kind }) => `${root.name[0]}${root.name[1] === '#' ? '#' : ''} ${kind}`).sort(), ['C# minor', 'E major']);
  const names = candidates(ex, 0).map((n) => n.name);
  assert.ok(names.includes('D#4') && names.includes('G4'));
  assert.ok(!names.includes('Bb3') && !names.includes('F4'));
  const { reasons } = judge(ex, ex.slots.map(() => null), 2, note('A4'));
  assert.deepEqual(reasons.map((m) => m.id), ['hNoChord']);
});

test('without figures a line ends on a plain triad', () => {
  const ex = makeExercise({ ...bach.find((e) => e.id === 'middle-chorale-141-1'), whole: true });
  const line = [...ex.answer.slice(0, -1), note('D4')];
  assert.deepEqual(check(ex, line).mistakes.map((m) => m.id), ['hLast']);
});

const bassAlone = { write: ['fourth'], only: ['first', 'fourth'] };
test('a bass by itself: only the tune and the bass are there, and each rule finds its mistake', () => {
  const ex = makeExercise({ ...bach.find((e) => e.id === 'bass-chorale-2-1'), ...bassAlone, whole: true });
  assert.deepEqual(ex.voices.map((notes) => notes.length > 0), [true, false, false, true]);
  const found = (changes) => { const r = check(ex, ex.answer.map((n, i) => (changes[i + 1] ? note(changes[i + 1]) : n))); return [...r.mistakes, ...r.weak].map((m) => m.id); };
  assert.deepEqual(found({}), []);
  assert.deepEqual(found({ 7: 'F#3' }), ['hRub']);
  assert.deepEqual(found({ 9: 'G#2' }), ['hEnd']);
  assert.deepEqual(found({ 4: 'C#4' }), ['hWideLeap']);
  assert.deepEqual(found({ 2: 'F#3' }), ['hBassStays']);
});

test('Bach’s other versions are in the same key and bars, over the same tune', () => {
  for (const data of bach.filter((e) => e.versions)) {
    const ex = makeExercise(data), tune = (v) => v.beats.map(({ start }) => v.sung[0].find((r) => r.start <= start && start < r.end).n.name).join(' ');
    assert.ok(ex.versions.length > 1);
    for (const version of ex.versions) {
      assert.equal(tune(version), tune(ex), data.id);
      assert.equal(version.end, ex.end);
      assert.deepEqual(check(version, version.answer).mistakes, [], `${data.id}, chorale ${version.chorale}`);
    }
  }
});

// What is wrong, and in which bars.
const expected = {
  'figured-1': 'hSign 1', 'figured-2': 'hNoThird 2', 'figured-3': 'hForeign 1', 'figured-4': 'hParallel 2', 'figured-5': 'hNoFigure 1',
  'figured-6': 'hAugmented 2', 'figured-7': 'hParallel 1', 'figured-8': 'hWideLeap 2',
  'figured-mixed-1': 'hSign 1, hNoThird 2', 'figured-mixed-2': 'hForeign 1, hNoThird 2', 'figured-mixed-3': 'hNoThird 1, hSign 2',
  'figured2-1': 'hNoFigure 2', 'figured2-2': 'hPrepare 2', 'figured2-3': 'hResolve 2', 'figured2-4': 'hNoFigure 1', 'figured2-5': 'hResolveSeventh 1',
  'figured2-6': 'hPrepareSeventh 1', 'figured2-7': 'hResolve 2', 'figured2-8': 'hParallel 1',
  'middle-1': 'hNoThird 2', 'middle-2': 'hNoChord 1', 'middle-3': 'hParallel 1', 'middle-4': 'hResolve 2', 'middle-5': 'hAugmented 1',
  'middle-6': 'hPrepare 1', 'middle-7': 'hCross 1', 'middle-8': 'hWideLeap 2',
  'middle-mixed-1': 'hNoChord 1, hNoThird 2', 'middle-mixed-2': 'hParallel 1, hNoThird 2', 'middle-mixed-3': 'hNoThird 1, hResolve 2',
  'bass-1': 'hRub 2', 'bass-2': 'hParallel 2', 'bass-3': 'hEnd 2', 'bass-4': 'hWideLeap 1', 'bass-5': 'hRub 1', 'bass-6': 'hAugmented 1', 'bass-7': 'hParallel 2', 'bass-8': 'hEnd 2',
  'bass-mixed-1': 'hRub 1, hEnd 2', 'bass-mixed-2': 'hNoThird 1, hEnd 2', 'bass-mixed-3': 'hNoChord 1, hParallel 2',
  'figured2-mixed-1': 'hNoFigure 0, hPrepare 2', 'figured2-mixed-2': 'hNoFigure 1, hResolve 2', 'figured2-mixed-3': 'hNoFigure 1, hNoThird 2',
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
