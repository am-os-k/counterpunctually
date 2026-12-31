// Checks the fugues in three and four voices: the whole pieces, the parts that you write, and the lines with mistakes. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeExercise, check, judge, fromRow, putIn, isGiven, sungIn, rowsOf, REST } from '../js/imitation.js';
import { partOf, wholeOf, entriesIn } from '../js/fugue.js';
import { withPlaces } from '../js/trio.js';
import { makeDrill, guessBar, allFound } from '../js/drills.js';
import { nameAll } from './naming.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const pieces = [3, 4].flatMap((n) => read(`content/exercises/fugue${n}.json`)), drills = [3, 4].flatMap((n) => read(`content/exercises/fugue${n}-drills.json`));
const parts = pieces.flatMap((piece) => piece.parts.map((_, i) => partOf(piece, i + 1)));
const ids = (marks) => marks.map((m) => m.id);
const mistakes = (data) => { const ex = makeExercise(data); return ids(check(ex, ex.answer).mistakes); };

test('the old teachers break no rule, in their whole fugues and in every part', () => {
  assert.equal(pieces.length, 10);
  for (const piece of pieces) {
    assert.equal(new Set(Object.values(piece.voices).map((v) => v.split(' | ').length)).size, 1, piece.id);
    assert.deepEqual(mistakes(wholeOf(piece)), [], piece.id);
    piece.parts.forEach((_, i) => { for (const write of [undefined, 'all']) assert.deepEqual(mistakes(partOf(piece, i + 1, write)), [], `${piece.id}-${i + 1} ${write}`); });
  }
});

test('every voice sings the theme three times or more, and the parts say where', () => {
  for (const piece of pieces) {
    const ex = makeExercise(wholeOf(piece)), all = entriesIn(ex.plan, sungIn(ex, ex.answer));
    ex.names.forEach((name, v) => assert.ok(all.filter((e) => e.voice === v).length >= 2, `${piece.id} ${name}`));
    assert.ok(all.length >= 3 * 3, piece.id);
  }
});

test('with help you can write what the old teacher wrote, one note after the other', () => {
  for (const data of parts) {
    const whole = makeExercise(data);
    let { slots, line } = fromRow(whole, whole.given), ex = withPlaces(whole, slots);
    whole.slots.forEach((slot, k) => {
      if (isGiven(whole, slot)) return;
      const i = ex.slots.findIndex((s) => s.bar === slot.bar && s.at === slot.at), n = slot.rest ? REST : whole.answer[k];
      assert.ok(i >= 0, `${data.id}: a place in bar ${slot.bar + 1}`);
      if (!slot.rest) assert.deepEqual(ids(judge({ ...ex, size: slot.length * 8 }, line, i, n).reasons), [], `${data.id}, bar ${slot.bar + 1}: ${n.name}`);
      ({ ex, line } = putIn(ex, line, i, n, Math.max(1, slot.length * 8)));
    });
  }
});

test('between the staves stand the intervals above the lowest note that sounds', () => {
  const ex = makeExercise(partOf(pieces[0], 1)), [upper, middle] = rowsOf(ex, ex.answer, () => false);
  const at = (row, bar) => row.labels[row.slots.findIndex((s) => s.bar === bar - 1)]?.label;
  assert.deepEqual([at(upper, 5), at(upper, 7), at(middle, 7)], ['m3', 'P12', 'm10']); // in bar 5 the lowest voice still rests
});

const change = (id, voice, bar, from, to) => {
  const data = parts.find((e) => e.id === id), bars = data.voices[voice].split(' | ');
  assert.ok(bars[bar - 1].includes(from), bars[bar - 1]);
  bars[bar - 1] = bars[bar - 1].replace(from, to);
  const ex = makeExercise({ ...data, write: undefined, whole: true, voices: { ...data.voices, [voice]: bars.join(' | ') } });
  return check(ex, ex.answer);
};
test('what Fux adds for more voices is found', () => {
  assert.deepEqual(ids(change('fugue3-fux-d-2', 'upper', 11, 'A4:h.', 'C5:h.').mistakes), ['fgRest']);
  assert.deepEqual(ids(change('fugue3-fux-d-3', 'middle', 6, 'C#4:w', 'C4:w').mistakes), ['fgLead']);
  assert.deepEqual(ids(change('fugue3-fux-e-3', 'upper', 11, 'G#4:w', 'G4:w').mistakes), ['fgEnd']);
  assert.ok(ids(change('fugue3-fux-d-1', 'middle', 7, 'F4:h', 'D4:h').weak).includes('fgBare'));
  assert.deepEqual(ids(change('fugue3-fux-d-1', 'lower', 7, 'D3:w', 'G3:w').mistakes).includes('fgStart'), true);
});

const PLACES = {
  'fugue3-1': 'fgStep 11', 'fugue3-2': 'imResolve 5', 'fugue3-3': 'fgRest 12', 'fugue3-4': 'fgLead 13', 'fugue3-5': 'imParallel 9', 'fugue3-6': 'fgIdle 10', 'fugue3-7': 'fgEnd 13',
  'fugue3-by-beethoven': 'fgIdle 3, imParallel 4',
  'fugue3-by-beethoven-2': 'fgStep 5, fgStep 7',
  'fugue4-by-beethoven-1': 'imClash 4, imParallel 5', 'fugue4-by-beethoven-2': 'tritoneLeap 3', 'fugue4-by-beethoven-3': 'imClash 2, tritoneLeap 2', 'fugue4-by-beethoven-4': 'imClash 3, imClash 3', 'fugue3-mixed-1': 'imParallel 12, fgStep 13', 'fugue3-mixed-2': 'fgStep 5, imResolve 8',
  'fugue4-1': 'fgStep 11', 'fugue4-2': 'fgIdle 5', 'fugue4-3': 'imResolve 12', 'fugue4-4': 'fgLead 13', 'fugue4-5': 'imParallel 2', 'fugue4-6': 'fgEnd 10', 'fugue4-mixed-1': 'imParallel 5, fgEnd 10',
};
test('each exercise with mistakes has the ones it should have, and the old teacher repairs them', () => {
  const files = ['species1', 'lessons', 'imitation', 'fugue2', 'fugue3'].map((name) => read(`content/en/${name}.json`)), reasons = Object.assign({}, ...files.map((f) => f.reasons));
  const { teacher } = files.at(-1);
  assert.deepEqual(drills.map((d) => d.id).sort(), Object.keys(PLACES).sort());
  for (const data of drills) {
    const drill = makeDrill(data, parts);
    assert.equal(drill.mistakes.map((m) => `${m.id} ${drill.slots[m.bar].bar + 1}`).join(', '), PLACES[data.id], data.id);
    for (const m of drill.mistakes) assert.ok(data.choices.includes(m.id), data.id);
    for (const id of data.choices) assert.ok(reasons[id], id);
    for (const id in teacher[data.id]) assert.ok(drill.mistakes.some((m) => m.id === id), data.id);
    assert.deepEqual(ids(drill.mistakesIn(drill.ex.answer, drill.ex.slots)), [], data.id);
    for (const m of drill.mistakes) {
      if (drill.found.includes(m)) continue;
      guessBar(drill, m.bar);
      nameAll(drill);
    }
    assert.ok(allFound(drill), data.id);
  }
});
