// Rests in a line with a rhythm of your own. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeExercise, check, judge, openAt } from '../js/florid.js';
import * as trio from '../js/trio.js';
import * as trio5 from '../js/trio5.js';
import { REST, cellsIn, comesIn, placesOf, put, rhythmOf, rowOf, slotsFrom } from '../js/rhythm.js';
import { note } from '../js/music.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url)));
const swaps = read('exercises/swap'), albrechtsberger = swaps.find((e) => e.answerBy === 'Albrechtsberger');
const names = (row) => row.map((n) => n?.name ?? '-').join('');
const make = (rhythm, line, cantus, more) => makeExercise({ species: 5, position: 'above', final: 'D', part: true, rhythm, cantus: cantus.split(' '), answer: line.split(' ').map((n) => (n === '-' ? null : n)), ...more });
const found = (...args) => { const ex = make(...args), { mistakes, weak, full } = check(ex, ex.answer); return { mistakes: mistakes.map((m) => m.id), weak: weak.map((m) => m.id), full }; };

test('a line that begins later in its first bar rests until then', () => {
  const empty = Array(cellsIn(2)).fill(null), late = (cell) => put(empty, cell, 4, note('C5'));
  assert.equal(names(comesIn(late(4), 2)), '--rrC5C5C5C5-');
  assert.equal(names(comesIn(late(6))), '----rrC5C5-');
  assert.equal(names(comesIn(late(4))), names(late(4)), 'nothing to add');
  assert.equal(names(comesIn(empty)), names(empty), 'no note yet');
  assert.equal(names(comesIn(put(empty, 8, 8, note('C5')))), '--------C5', 'the first bar is still to be written');
});

test('rests are stored and come back in pieces that can be drawn', () => {
  for (const rhythm of ['h hQq w', 'Q Hh w', 'h QqH w', 'h hqE w']) {
    const slots = slotsFrom(rhythm), line = slots.map((s) => (s.rest ? null : note('C5'))), back = placesOf(rowOf(slots, line, 3), 4);
    assert.ok(back.line.every((n, i) => Boolean(n) !== Boolean(back.slots[i].rest) || !n), rhythm);
    assert.equal(names(rowOf(back.slots, back.line, 3)), names(rowOf(slots, line, 3)), rhythm);
  }
  assert.equal(rhythmOf(placesOf(rowOf(slotsFrom('h qQHw'), [note('C5'), note('C5'), null, null, note('D5')], 3), 4).slots), 'hqQHw', 'a rest is never dotted');
});

test('a rest that is written stays beside another one, and a note takes the place of a rest', () => {
  const row = rowOf(slotsFrom('h hQq w'), [note('C5'), note('C5'), null, note('E5'), note('D5')], 3);
  assert.equal(rhythmOf(placesOf(put(row, 8, 4, REST), 4).slots), 'hHQqw');
  assert.equal(rhythmOf(placesOf(put(row, 12, 2, note('D5')), 4).slots), 'hhqqw');
});

test('the line may wait for half a bar, and then it sings on', () => {
  const cantus = 'D4 F4 E4';
  assert.deepEqual(found('h qqqq h', 'A4 A4 D5 C5 B4 G4', cantus).weak, []);
  assert.deepEqual(found('Qq qqqq h', '- D5 C5 A4 G4 F4 G4', cantus, { enters: 4 }).weak.filter((id) => /^rest/.test(id)), ['restLong']);
  assert.deepEqual(found('Qh hh h', '- D5 C5 A4 G4', cantus, { enters: 2 }).weak.filter((id) => /^rest/.test(id)), [], 'after a quarter rest that is given');
  const inside = found('h qQh h', 'A4 A4 - A4 G4', cantus);
  assert.deepEqual([inside.mistakes, inside.weak.filter((id) => /^rest/.test(id)), inside.full], [[], ['restInside'], true]);
});

test('a dissonance can’t stand beside a rest', () => {
  assert.deepEqual(found('h qqH h', 'A4 A4 G4 - G4', 'D4 F4 E4').mistakes, ['restDissonance']);
  assert.deepEqual(found('h qQqq h', 'A4 A4 - G4 F4 G4', 'D4 F4 E4').mistakes, ['restDissonance']);
  assert.deepEqual(found('h hH h', 'A4 A4 - G4', 'D4 F4 E4').mistakes, []);
  // The fifth is one only after the swap.
  assert.deepEqual(found('Qh hqQ h', '- D5 A4 C5 - G4', 'D4 F4 E4', { enters: 2, swap: 1 }).mistakes.filter((id) => id !== 'swapStart'), ['swapPass']);
});

test('no rest just before the last note, in guided mode either', () => {
  const ex = make('h hh hh w', 'A4 D5 A4 B4 C#5 D5', 'D4 F4 E4 D4', { part: false }), last = ex.answer.length - 2;
  assert.ok(judge(ex, ex.answer, last, REST).reasons.some((m) => m.id === 'restClose'));
  assert.ok(judge(ex, ex.answer, 2, REST).allowed);
});

test('Albrechtsberger: when the first note stands on the third beat, the second is a rest, and guided mode goes on', () => {
  const ex = makeExercise(albrechtsberger), bars = ex.cantus.length;
  const { slots, line } = placesOf(comesIn(put(Array(cellsIn(bars)).fill(null), 4, 4, note('C5')), 2), 2);
  assert.deepEqual(slots.slice(0, 2), [{ bar: 0, at: 0.25, length: 0.25, rest: true }, { bar: 0, at: 0.5, length: 0.5 }]);
  const now = { ...ex, slots, size: 4 };
  assert.deepEqual(check(now, line).mistakes, []);
  assert.ok(openAt(now, line, 2).length);
  assert.ok(openAt(now, line, 0).length, 'a note can still take the place of the rest');
});

test('three voices: the moving voice waits too', () => {
  const data = read('exercises/trio-masters').find((e) => e.id === 'trio5-albrechtsberger-e-middle'), ex = trio.makeExercise(data);
  const row = trio5.toRow(ex, ex.answer).fill(null), empty = trio5.fromRow(ex, row), bare = trio.withPlaces(ex, empty.slots);
  const i = empty.slots.findIndex((s) => s.voice === ex.moving && s.at === 0.5);
  const one = trio5.putIn(bare, empty.line, i, note('B4'), 4), back = trio5.fromRow(ex, trio5.waits(ex, trio5.toRow(one.ex, one.line)));
  const first = back.slots.findIndex((s) => s.voice === ex.moving);
  assert.deepEqual([back.slots[first].at, back.slots[first].rest, back.line[first + 1].name], [0.25, true, 'B4']);
});

test('every length of rest: eighth, quarter, half and a whole bar', () => {
  const row = rowOf(slotsFrom('h hh hh w'), ['C5', 'C5', 'A4', 'B4', 'C5', 'D5'].map(note), 4);
  for (const [size, letter] of [[1, 'E'], [2, 'Q'], [4, 'H'], [8, 'W']]) {
    const back = placesOf(put(put(row, 8, 8, null), 8, size, REST), 4);
    assert.equal(rhythmOf(back.slots)[1], letter);
    assert.equal(back.slots[1].rest, true);
  }
  assert.deepEqual(found('h W h', 'A4 - G4', 'D4 F4 E4').weak.filter((id) => /^rest/.test(id)), ['restInside']);
  assert.ok(found('h qqEeq h', 'A4 A4 G4 - A4 F4 G4', 'D4 F4 E4').weak.includes('restEighth'));
  assert.ok(found('h w h', 'A4 A4 G4', 'D4 F4 E4').weak.includes('wholeInside') || found('h w h', 'A4 C5 G4', 'D4 F4 E4').weak.includes('wholeInside'));
});

for (const [file, id] of [['trio5-fux', 'trio5-d-upper'], ['quartet5-fux', 'quartet5-d-second-first']]) {
  test(`${id}: the checker knows rests with more voices too`, () => {
    const ex = trio.makeExercise(read('exercises/' + file).find((e) => e.id === id)), at = (now, bar, k) => now.slots.findIndex((s) => s.voice === ex.moving && s.bar === bar && s.at === k);
    const rest = (bar, k, size) => {
      const { ex: now, line } = trio5.putIn(ex, ex.answer, at(ex, bar, k), REST, size), back = trio5.fromRow(ex, trio5.toRow(now, line));
      assert.equal(back.slots.filter((s) => s.rest).length, 1);
      return trio5.check(now, line);
    };
    const bars = ex.cantus.length, last = ex.slots.filter((s) => s.voice === ex.moving && s.bar === bars - 2).at(-1).at;
    assert.ok(rest(bars - 2, last).mistakes.some((m) => m.id === 'restClose'));
    const inside = Array.from({ length: bars - 4 }, (_, k) => rest(k + 2, 0, 8));
    assert.ok(inside.every(({ weak, full }) => full && weak.some((m) => m.id === 'restInside')));
    assert.ok(trio5.judge(ex, ex.answer, at(ex, 3, 0), REST).weak.some((m) => m.id === 'restInside'));
    // Somewhere in Fux's line a rest cuts off a dissonance.
    const cut = ex.slots.map((s, i) => (s.voice === ex.moving && s.bar && s.bar < bars - 1 ? trio5.judge(ex, ex.answer, i, REST) : null));
    assert.ok(cut.some((v) => v?.reasons.some((m) => m.id === 'restDissonance')));
    assert.ok(cut.some((v) => v?.allowed));
  });
}
