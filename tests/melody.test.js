// The rules for one melody, and the exercises of part 1. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makeMelody, bestClef, check, openNotes, judge, candidates } from '../js/melody.js';
import { makeDrill } from '../js/drills.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const { tunes, exercises } = read('content/exercises/melody.json');
const lessons = read('content/en/lessons.json');
const species = read('content/en/species1.json');
const ids = (marks) => marks.map((m) => m.id);
const all = exercises.map((e) => ({ ...e, notes: tunes[e.tune] }));

for (const [name, notes] of Object.entries(tunes)) {
  test(`Fux's melody in ${name.toUpperCase()} has no mistakes, one highest note, and stays within an octave`, () => {
    const ex = makeMelody({ id: name, notes, blank: 'all' });
    const { mistakes, weak } = check(ex, ex.answer);
    assert.deepEqual(ids(mistakes), []);
    assert.ok(!ids(weak).includes('twoPeaks') && !ids(weak).includes('wideRange'));
  });
}

test('every kind of mistake is found', () => {
  const ex = makeMelody({ id: 'd', notes: tunes.d, blank: 'all' });
  const found = (changes) => {
    const line = [...ex.answer];
    for (const bar in changes) line[bar - 1] = note(changes[bar]);
    const { mistakes, weak } = check(ex, line);
    return ids([...mistakes, ...weak]);
  };
  assert.deepEqual(found({ 1: 'E4' }), ['melodyStart']);
  assert.deepEqual(found({ 11: 'F4' }), ['melodyEnd']);
  assert.deepEqual(found({ 10: 'C4' }), ['melodyClose']);
  assert.deepEqual(found({ 10: 'G4' }), ['melodyCloseLeap']);
  assert.deepEqual(found({ 4: 'E4' }), ['repeated']);
  assert.deepEqual(found({ 4: 'F#4' }), ['sharpInMelody']);
  assert.deepEqual(found({ 6: 'C4' }), ['majorSixthLeap']);
  assert.deepEqual(found({ 3: 'A4' }), ['chord', 'twoPeaks']);
  assert.ok(check(ex, [...ex.answer].map((n, i) => note(i === 4 ? 'D5' : i === 5 ? 'D4' : n.name))).mistakes.some((m) => m.id === 'octaveDown'));
  assert.ok(found({ 7: 'B4' }).includes('tritoneLeap'));
});

const drillMistakes = {
  'home-1': 'melodyEnd 12', 'home-2': 'sharpInMelody 10',
  'leaps-1': 'tritoneLeap 8-9', 'leaps-2': 'majorSixthLeap 7-8', 'leaps-3': 'leapNotTurned 7',
  'shape-1': 'twoPeaks 7', 'shape-2': 'twoLeaps 3', 'ending-1': 'melodyClose 10',
  'find-repeat': 'repeated 9-10', 'find-outline': 'tritoneOutline 12', 'find-chord': 'chord 7', 'find-down': 'sixthDown 4-5',
  'find-two': 'repeated 9-10, leapNotTurned 4', 'find-three': 'repeated 3-4, sharpInMelody 7, melodyCloseLeap 13',
};
for (const data of all.filter((e) => e.changes)) {
  test(`${data.id} has exactly the intended mistakes`, () => {
    const drill = makeDrill(data, []);
    const names = drill.mistakes.map((m) => `${m.id} ${m.from === undefined ? '' : m.from + 1 + '-'}${m.bar + 1}`).join(', ');
    assert.equal(names, drillMistakes[data.id]);
    for (const m of drill.mistakes) assert.ok(data.choices.includes(m.id));
    for (const id of data.choices) assert.ok(lessons.reasons[id] ?? species.reasons[id], id + ' needs a text');
    assert.deepEqual(drill.mistakesIn(drill.ex.answer), [], 'it can be repaired');
  });
}

for (const data of all.filter((e) => e.blank)) {
  test(`${data.id}: Fux's notes are on offer, and guided mode never leads into a dead end`, () => {
    const ex = makeMelody(data);
    const empty = ex.answer.map((_, i) => ex.given[i]);
    assert.ok(empty.includes(null));
    openNotes(ex, empty).forEach((open, i) => assert.ok(open.some((n) => n.name === ex.answer[i].name), 'bar ' + (i + 1)));
    for (let round = 0; round < 30; round++) {
      const line = [...empty];
      for (let i = 0; i < line.length; i++) {
        if (line[i]) continue;
        const open = openNotes(ex, line)[i];
        assert.ok(open.length, 'something is allowed in bar ' + (i + 1));
        const pick = open[(round * 7 + i * 3) % open.length];
        assert.ok(judge(ex, line, i, pick).allowed);
        line[i] = pick;
      }
      assert.deepEqual(ids(check(ex, line).mistakes), []);
    }
  });
}

test('B flat belongs to Dorian and Lydian only', () => {
  for (const [name, notes] of Object.entries(tunes)) {
    const ex = makeMelody({ id: name, notes, blank: 'all' });
    const flat = candidates(ex).find((n) => n.alter === -1) ?? note('Bb4');
    const line = ex.answer.map((n, i) => (i === 3 ? flat : n));
    const free = name === 'd' || name === 'f';
    assert.equal(candidates(ex).some((n) => n.alter === -1), free, name);
    assert.equal(ids(check(ex, line).mistakes).includes('sharpInMelody'), !free, name);
  }
});

test('every mark of a melody has an explanation', () => {
  for (const id of ['melodyStart', 'fourthNotTurned', 'melodyEnd', 'melodyClose', 'melodyCloseLeap', 'sharpInMelody', 'repeated', 'wideRange', 'noLeaps', 'chord', 'octaveDownMelody']) assert.ok(lessons.marks[id], id);
  for (const id of ['tritoneLeap', 'chromaticStep', 'awkwardLeap', 'tooWideLeap', 'seventhLeap', 'majorSixthLeap', 'sixthDown', 'octaveDown', 'flatDown', 'twoLeaps', 'leapNotTurned', 'twoPeaks', 'tritoneOutline', 'manyLeaps', 'deadEnd']) assert.ok(species.marks[id], id);
});

test('files named in the pages exist', () => {
  for (const page of ['index.html', 'exercise.html', 'lesson.html', 'quiz.html', 'source.html', 'about.html', 'how-it-works.html']) {
    const text = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    for (const [, path] of text.matchAll(/(?:src|href)="([^"]+\.(?:js|css|svg))"/g)) assert.ok(existsSync(new URL('../' + path, import.meta.url)), path);
  }
  assert.ok(candidates(makeMelody({ notes: tunes.d, blank: 'all' })).length);
});

test('an allowed note says what the notes after it make of it', () => {
  const ex = makeMelody({ id: 'g', notes: tunes.g, blank: 'all' });
  const line = (names) => ex.answer.map((_, i) => (names[i] ? note(names[i]) : null));
  const about = (names, i, name) => {
    const verdict = judge(ex, line(names), i, note(name));
    assert.ok(verdict.allowed);
    return ids(verdict.weak);
  };
  // The leap goes on in the next bar, after a fourth and after a fifth. With a turn, or with nothing after it, all is well.
  assert.deepEqual(about({ 8: 'G3', 10: 'D4' }, 9, 'C4'), ['fourthNotTurned']);
  assert.deepEqual(about({ 8: 'G3', 10: 'E4' }, 9, 'D4'), ['leapNotTurned']);
  assert.deepEqual(about({ 8: 'G3', 10: 'B3' }, 9, 'C4'), []);
  assert.deepEqual(about({ 8: 'G3' }, 9, 'C4'), []);
  // A run from F to B, three bars later. While its beginning or its end is still open, nothing is said.
  const run = { 2: 'G3', 3: 'F3', 5: 'A3', 6: 'B3', 7: 'A3' };
  assert.deepEqual(about(run, 4, 'G3'), ['tritoneOutline']);
  assert.deepEqual(about({ ...run, 7: null }, 4, 'G3'), []);
  assert.deepEqual(about({ ...run, 2: null }, 4, 'G3'), []);
  assert.deepEqual(about({ ...run, 7: 'C4' }, 4, 'G3'), []);
});

test('whatever a violin can play is in the treble clef', () => {
  const clef = (names) => bestClef(names.split(' ').map(note));
  assert.equal(clef('G3 A3 B3 A3 G3'), 'treble');
  assert.equal(clef('F3 A3 B3 A3 G3'), 'bass');
  assert.equal(clef('F3 A4 D5 C5 B4'), 'treble', 'one low note doesn’t put a high voice in the bass clef');
  assert.equal(clef('D3 D3 D4 D4 C4 C4 B3 B3 E4 E4 D4 D4 F4 F4 E4 E4 D4 D4 C#4 D4'), 'bass', 'Fux, Fig. 74: a low D is too far under the treble staff');
});
