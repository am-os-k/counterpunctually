// The path through the course, and every example on its pages. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makeMelody, check as checkMelody } from '../js/melody.js';
import { makeExercise, check as checkSpecies } from '../js/species1.js';
import { note } from '../js/music.js';

const url = (path) => new URL('../' + path, import.meta.url);
const read = (path) => JSON.parse(readFileSync(url(path)));
const course = read('content/course.json');
const { subjects, steps: stepNames, pages, marks } = read('content/en/lessons.json');
const species = read('content/en/species1.json');
const exercises = ['melody', 'intervals', 'species1-fux', 'species1-drills', 'species1-bellermann']
  .flatMap((name) => read(`content/exercises/${name}.json`).exercises ?? read(`content/exercises/${name}.json`));

const stepsOf = course.flatMap((subject) => (subject.steps ?? []).map((step) => ({ ...step, subject: subject.id })));
const itemsOf = (step) => [...(step.items ?? [step.page]), ...Object.values(step.groups ?? {}).flat()];

test('every exercise and every page has exactly one place on the path', () => {
  const placed = stepsOf.flatMap(itemsOf);
  assert.equal(new Set(placed).size, placed.length, 'nothing twice');
  assert.deepEqual([...placed].sort(), [...Object.keys(pages), ...exercises.map((e) => e.id)].sort());
});

test('every subject goes through the same six steps, and everything has a name', () => {
  for (const subject of course) {
    const text = subjects[subject.id];
    assert.ok(text.title && text.about);
    if (!subject.steps) continue;
    assert.deepEqual(subject.steps.map((s) => s.id), Object.keys(stepNames));
    assert.ok(text.done);
    for (const step of subject.steps) {
      assert.ok(text.steps[step.id]);
      for (const group in step.groups) assert.ok(pages[step.page].groups[group]);
    }
  }
});

test('the ideas have a text, and each question has a right answer and a reason', () => {
  for (const page of Object.values(pages)) {
    if (page.html) assert.ok(existsSync(url(`content/en/${page.html}.html`)));
    for (const q of page.questions ?? []) assert.ok(q.answers[q.right] && q.why && new Set(q.answers).size === q.answers.length);
  }
});

// What the checker says about a few bars taken by themselves. The rules for beginning and ending
// only count when the example is about them.
const ENDS = ['melodyStart', 'melodyEnd', 'melodyClose', 'startAbove', 'startBelow', 'ending', 'closeAbove', 'closeBelow', 'noLeaps', 'unisonInside', 'foreignNoteNoSharp'];
function findings({ notes, cantus, below }, rule) {
  let result;
  if (cantus) {
    const final = rule.id === 'end' ? 'E' : 'D';
    const ex = makeExercise({ cantus, answer: notes, position: below ? 'below' : 'above', final });
    result = checkSpecies(ex, ex.answer);
  } else {
    const home = rule.id === 'ground' ? notes[0] : notes.at(-1);
    const ex = { ...makeMelody({ notes, blank: 'all' }), home: note(home) };
    result = checkMelody(ex, ex.answer);
  }
  const ids = (list) => list.map((m) => m.id).filter((id) => rule.marks.includes(id) || !ENDS.includes(id));
  return { mistakes: ids(result.mistakes), weak: ids(result.weak) };
}

for (const [name, page] of Object.entries(pages)) {
  for (const rule of page.rules ?? []) {
    test(`${name}, "${rule.rule}": the bad examples break this rule and the good ones don't`, () => {
      for (const id of rule.marks) assert.ok(marks[id] ?? species.marks[id], id + ' has a text');
      for (const example of rule.examples) {
        const { mistakes, weak } = findings(example, rule);
        const shown = `${example.notes.join(' ')}: ${[...mistakes, ...weak]}`;
        for (const bar of example.bars ?? []) assert.ok(bar <= example.notes.length);
        assert.equal(example.cantus?.length ?? example.notes.length, example.notes.length);
        const hits = [...mistakes, ...weak].filter((id) => rule.marks.includes(id) || (rule.id === 'hidden' && id === 'parallelPerfect'));
        if (example.good) {
          assert.deepEqual(mistakes, [], shown);
          assert.deepEqual(hits, [], shown);
        } else {
          if (rule.marks.length && !rule.ear) assert.ok(hits.length, 'found: ' + shown);
          assert.ok(example.bars?.length, 'a bad example shows where it goes wrong');
          if (!rule.id.match(/hidden/)) assert.deepEqual(mistakes.filter((id) => !rule.marks.includes(id)), [], 'and nothing else is wrong: ' + shown);
        }
      }
    });
  }
}

test('every mark the checker can give leads to a page that explains it', () => {
  const explained = new Set(Object.values(pages).flatMap((page) => (page.rules ?? []).flatMap((rule) => rule.marks)));
  const missing = [...Object.keys(marks), ...Object.keys(species.marks)].filter((id) => !explained.has(id) && !['deadEnd', 'octaveDownMelody'].includes(id));
  assert.deepEqual(missing, []);
});

test('the full translations are complete, with all their pictures', () => {
  for (const [name, pictures] of [['bellermann-melody', 49], ['fux-first-species', 20]]) {
    const html = readFileSync(url(`content/en/sources/${name}.html`), 'utf8');
    const files = [...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(files.length, pictures);
    for (const file of files) assert.ok(existsSync(url(file)), file);
  }
});

test('the melodies to study break no rule', () => {
  const { studies } = pages['cantus-study'];
  assert.equal(studies.flatMap((s) => s.items).length, 19);
  for (const { items } of studies) {
    for (const { name, notes, say } of items) {
      const ex = makeMelody({ notes });
      assert.deepEqual(checkMelody(ex, ex.answer).mistakes, [], notes.join(' '));
      assert.equal(name, 'Ending on ' + notes.at(-1)[0]);
      assert.ok(say);
    }
  }
});
