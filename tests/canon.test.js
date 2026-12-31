// Canon in two voices: the second voice copies the first by itself. The canons of the old teachers are the test. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REST, makeExercise, check, judge, isGiven, isCopied, toRow, fromRow, putIn, withPlaces } from '../js/imitation.js';
import { makeDrill, guessBar, allFound } from '../js/drills.js';
import { nameAll } from './naming.js';
import { cellOf } from '../js/rhythm.js';
import { fromStep } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const pieces = read('content/exercises/canon.json'), drills = read('content/exercises/canon-drills.json');
const words = read('content/en/canon.json'), { notes } = read('content/en/albrechtsberger.json');
const ids = (marks) => marks.map((m) => m.id);
const names = (row) => row.map((n) => n?.name);
const starts = (ex, line, voice) => ex.slots.flatMap((s, i) => (s.voice === voice && !s.rest && line[i] ? [`${line[i].name} ${cellOf(s)} ${s.length}`] : []));

test('the copy that the app makes is the one that the old teacher wrote', () => {
  for (const piece of pieces) {
    const ex = makeExercise(piece), follow = 1 - ex.lead;
    const { slots, line } = fromRow(ex, toRow(ex, ex.answer));
    for (const voice of [ex.lead, follow]) assert.deepEqual(starts({ slots }, line, voice), starts(ex, ex.answer, voice), piece.id);
    // And it comes from the first voice alone.
    const row = toRow(ex, ex.answer), cells = row.length / 2;
    const without = row.map((n, k) => (Math.floor(k / cells) === follow && isCopied(ex, { voice: follow, bar: Math.floor((k % cells) / 8), at: (k % 8) / 8 }) ? null : n));
    const again = fromRow(ex, without);
    for (const voice of [ex.lead, follow]) assert.deepEqual(starts(again, again.line, voice), starts(ex, ex.answer, voice), piece.id);
  }
});

test('the old canons break no rule, or there is a note about it', () => {
  for (const piece of pieces) {
    const ex = makeExercise(piece);
    assert.deepEqual([...new Set(ids(check(ex, ex.answer).mistakes))], piece.keeps ?? [], piece.id);
    assert.equal(Boolean(notes[piece.id]), Boolean(piece.keeps), piece.id);
  }
});

test('guided mode offers every note of the old canons, and the copy grows along', () => {
  for (const piece of pieces.filter((p) => !p.keeps)) {
    const whole = makeExercise(piece), first = fromRow(whole, whole.given);
    let ex = withPlaces(whole, first.slots), line = first.line, written = 0;
    whole.slots.forEach((slot, k) => {
      if (isGiven(whole, slot)) return;
      const i = ex.slots.findIndex((s) => s.voice === slot.voice && s.bar === slot.bar && s.at === slot.at), n = slot.rest ? REST : whole.answer[k];
      assert.ok(i >= 0, `${piece.id} bar ${slot.bar + 1}: no place`);
      if (!slot.rest) {
        const { allowed, reasons } = judge({ ...ex, size: slot.length * 8 }, line, i, n);
        assert.ok(allowed, `${piece.id} bar ${slot.bar + 1} ${n.name}: ${ids(reasons)}`);
      }
      ({ ex, line } = putIn(ex, line, i, n, Math.max(1, slot.length * 8)));
      written++;
    });
    assert.ok(written, piece.id);
    assert.deepEqual(names(line), names(whole.answer), piece.id);
  }
});

test('guided mode looks at the copy too', () => {
  const piece = pieces.find((p) => p.id === 'canon-bellermann-second-open'), ex = makeExercise({ ...piece, whole: true, canon: {} });
  // Bar 2 of the first voice is alone, but two bars later it returns.
  const i = ex.slots.findIndex((s) => s.voice === ex.lead && s.bar === 1);
  const { reasons } = judge({ ...ex, size: 4 }, ex.answer, i, fromStep(ex.answer[i].step + 2, 0));
  assert.ok(ids(reasons).includes('imParallel'));
});

const PLACES = {
  'canon-1': 'caStep 4', 'canon-2': 'caRhythm 4', 'canon-3': 'imClash 2', 'canon-4': 'imHidden 5', 'canon-5': 'imParallel 3',
  'canon-6': 'imResolve 8', 'canon-7': 'imClash 5', 'canon-8': 'imClose 6', 'canon-mixed-1': 'caRhythm 4, imClash 5', 'canon-mixed-2': 'imClash 3, imClose 7',
};
test('each exercise with mistakes has the ones we put in, and the old teacher repairs them', () => {
  const lessons = read('content/en/lessons.json'), imitation = read('content/en/imitation.json');
  assert.deepEqual(drills.map((d) => d.id).sort(), Object.keys(PLACES).sort());
  for (const data of drills) {
    const drill = makeDrill(data, pieces);
    assert.equal(drill.mistakes.map((m) => `${m.id} ${drill.slots[m.bar].bar + 1}`).join(', '), PLACES[data.id], data.id);
    for (const m of drill.mistakes) assert.ok(data.choices.includes(m.id), data.id);
    for (const id of data.choices) assert.ok(words.reasons[id] ?? imitation.reasons[id] ?? lessons.reasons[id], id);
    assert.deepEqual(drill.mistakesIn(drill.ex.answer, drill.ex.slots), [], data.id);
    assert.notDeepEqual(drill.mistakesIn(drill.draft, drill.slots), [], data.id);
    for (const m of drill.mistakes) {
      if (drill.found.includes(m)) continue;
      guessBar(drill, m.bar);
      nameAll(drill);
    }
    assert.ok(allFound(drill), data.id);
  }
});
