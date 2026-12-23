// The rules for one melody, and the exercises of part 1. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makeMelody, check, openNotes, judge, candidates } from '../js/melody.js';
import { makeDrill } from '../js/drills.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const { tunes, exercises } = read('content/exercises/melody.json');
const course = read('content/course.json');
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
  assert.deepEqual(found({ 4: 'E4' }), ['repeated']);
  assert.deepEqual(found({ 4: 'F#4' }), ['sharpInMelody']);
  assert.deepEqual(found({ 6: 'C4' }), ['majorSixthLeap']);
  assert.deepEqual(found({ 3: 'A4' }), ['twoPeaks']);
  assert.ok(found({ 7: 'B4' }).includes('tritoneLeap'));
});

const drillMistakes = {
  'home-1': 'melodyEnd 12', 'home-2': 'sharpInMelody 10',
  'leaps-1': 'tritoneLeap 8-9', 'leaps-2': 'majorSixthLeap 7-8', 'leaps-3': 'leapNotTurned 7',
  'shape-1': 'twoPeaks 7', 'shape-2': 'twoLeaps 3', 'ending-1': 'melodyClose 10',
};
for (const data of all.filter((e) => e.changes)) {
  test(`${data.id} has exactly one mistake, the intended one`, () => {
    const drill = makeDrill(data, []);
    const names = drill.mistakes.map((m) => `${m.id} ${m.from === undefined ? '' : m.from + 1 + '-'}${m.bar + 1}`).join(', ');
    assert.equal(names, drillMistakes[data.id]);
    assert.ok(data.choices.includes(drill.mistakes[0].id));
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

test('the course lists every exercise once, and every lesson has its texts', () => {
  const listed = course.flatMap((part) => part.lessons ?? []);
  assert.deepEqual(listed.flatMap((l) => l.exercises), [...exercises, ...read('content/exercises/intervals.json')].map((e) => e.id));
  for (const part of course) assert.ok(lessons.parts[part.id]);
  for (const lesson of listed) {
    for (const block of lessons.lessons[lesson.id].blocks) if (block.notes) [...block.notes, ...(block.cantus ?? [])].forEach(note);
  }
});

test('every mark of a melody has an explanation', () => {
  for (const id of ['melodyStart', 'melodyEnd', 'melodyClose', 'sharpInMelody', 'repeated', 'wideRange', 'noLeaps']) assert.ok(lessons.marks[id], id);
  for (const id of ['tritoneLeap', 'chromaticStep', 'awkwardLeap', 'tooWideLeap', 'seventhLeap', 'majorSixthLeap', 'sixthDown', 'octaveDown', 'flatDown', 'twoLeaps', 'leapNotTurned', 'twoPeaks', 'tritoneOutline', 'manyLeaps', 'deadEnd']) assert.ok(species.marks[id], id);
});

test('files named in the pages exist', () => {
  for (const page of ['index.html', 'exercise.html', 'lesson.html', 'quiz.html']) {
    const text = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    for (const [, path] of text.matchAll(/(?:src|href)="([^"]+\.(?:js|css|svg))"/g)) assert.ok(existsSync(new URL('../' + path, import.meta.url)), path);
  }
  assert.ok(candidates(makeMelody({ notes: tunes.d, blank: 'all' })).length);
});
