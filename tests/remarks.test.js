// Remarks on one note go together, the close has its own warning, and the semitone hint only stands where it helps. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeExercise, check, candidates } from '../js/shorter.js';
import { sameNote, smallFix } from '../js/remarks.js';
import { note } from '../js/music.js';

const fux = JSON.parse(readFileSync(new URL('../content/exercises/species2-fux.json', import.meta.url)));
const ex = makeExercise(fux.find((e) => e.id === 'fux2-d-above'));
const lineOf = (names) => names.split(' ').map(note);
const crossedAtClose = lineOf('A4 B4 D5 C5 G4 A4 B4 A4 B4 C5 D5 A4 C5 A4 D5 E5 A4 B4 C#5 C#4 D4');

test('crossing at the close is a warning of its own, and four remarks on one note make one group', () => {
  const { mistakes, weak } = check(ex, crossedAtClose);
  assert.deepEqual(mistakes, []);
  assert.deepEqual(weak.map((m) => m.id), ['closeFifth', 'earlyLeadingNote', 'crossingClose', 'octaveDown', 'leadingNoteUp']);
  const groups = sameNote(weak.filter((m) => m.id !== 'crossingClose'));
  assert.deepEqual(groups.map((g) => [g.at, g.marks.length]), [[18, 4]]);
  assert.equal(smallFix(ex, crossedAtClose, groups[0].marks, { check, candidates }), null); // it takes a new bar before as well
});

test('a way out is named when one note settles it', () => {
  const line = ex.answer.with(5, note('E4'));
  const { mistakes, weak } = check(ex, line);
  assert.deepEqual(mistakes, []);
  const fix = smallFix(ex, line, weak, { check, candidates });
  assert.deepEqual(fix.map(({ i, n }) => [i, n.name]), [[5, 'G4']]);
  const after = check(ex, line.with(5, note('G4')));
  assert.deepEqual([after.mistakes, after.weak], [[], []]);
});

test('none of Fux’s answers in second species crosses at the close', () => {
  for (const data of fux) {
    const each = makeExercise(data);
    assert.ok(!check(each, each.answer).weak.some((m) => m.id === 'crossingClose'), data.id);
  }
});
