// Writing notes and rests: every length, from every place, over whatever is there. See docs/note-entry.md. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as florid from '../js/florid.js';
import * as trio from '../js/trio.js';
import * as trio5 from '../js/trio5.js';
import * as imitation from '../js/imitation.js';
import { CELLS, REST, cellOf, sizeOf, cellsIn, cutsOf, dotted, fitting, placesOf, put, restSizes, rhythmOf, rowOf, slotsFrom, tiesOf, withCuts } from '../js/rhythm.js';
import { note } from '../js/music.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/exercises/${name}.json`, import.meta.url)));
const SIZES = [8, 6, 4, 3, 2, 1];
const BARS = ['w', 'dq', 'qd', 'hh', 'th', 'qhq', 'hqq', 'qqqq', 'qeeqq', 'eeeeeeee', 'tete', 'W', 'Dq', 'qD', 'Hh', 'hH', 'qHq', 'QqQq', 'hEeq', 'EeEeEeEe'];
const names = (row) => row.map((n) => n?.name ?? '-');
const bar = (rhythm) => {
  const slots = slotsFrom(rhythm + 'w', 0);
  return rowOf(slots, slots.map((s, i) => (s.rest ? null : note(['C5', 'D5', 'E5'][i % 3]))), 2);
};
const empty = () => Array(cellsIn(2)).fill(null);
const written = (row, start = 0) => { const { slots, line } = placesOf(row, start); return rhythmOf(slots.map((s, i) => ({ ...s, rest: s.rest || !line[i] }))); };
// What the page keeps, and what it reads again.
const stored = (row) => withCuts(JSON.parse(JSON.stringify(names(row))).map((n) => (n === '-' ? null : n === 'r' ? REST : note(n))), JSON.parse(JSON.stringify(cutsOf(row))));

test('every length goes in at every place where it fits, over everything, and nothing else changes', () => {
  for (const there of [null, ...BARS]) for (let cell = 0; cell < CELLS; cell++) for (const size of SIZES.filter((s) => s <= CELLS - cell)) for (const n of [note('G4'), REST]) {
    const old = there ? bar(there) : empty(), row = put(old, cell, size, n), say = `${n.name} of ${size} at ${cell} over ${there}`;
    assert.ok(row.slice(cell, cell + size).every((x) => x?.midi === n.midi), say);
    assert.deepEqual(names(row.slice(0, cell)), names(old.slice(0, cell)), say + ': before it');
    const after = names(row.slice(cell + size)), was = names(old.slice(cell + size));
    // Only when you make the piece that begins here shorter, its own end becomes empty.
    after.forEach((name, k) => assert.ok(name === was[k] || (name === '-' && was[k] === names(old)[cell]), say + ': after it'));
    const { slots, line } = placesOf(row, 0);
    assert.equal(slots.reduce((sum, s) => sum + sizeOf(s), 0), 2 * CELLS, say + ': the bar is full');
    if (n !== REST) assert.equal(sizeOf(slots.find((s) => cellOf(s) === cell)), size, say + ': as one note');
    line.forEach((x, i) => assert.ok(!x || !slots[i].rest, say));
    const again = placesOf(stored(row), 0);
    assert.deepEqual([names(again.line), again.slots, tiesOf(again.slots, again.line)], [names(line), slots, tiesOf(slots, line)], say + ': kept');
  }
});

test('after a quarter rest that is there, a half note is a half note, and a half rest makes a dotted half', () => {
  const start = put(empty(), 0, 2, REST);
  assert.equal(written(put(start, 2, 4, note('G4'))), 'QhQW');
  assert.equal(rhythmOf(placesOf(put(start, 2, 4, REST), 0).slots).slice(0, 1), 'D');
  assert.deepEqual([restSizes(0, 6), restSizes(0, 8), restSizes(2, 8), restSizes(0, 4)], [[6], [8], [2, 4], [4]]);
});

test('a length that is too long becomes the longest one that fits, and a dot comes and goes', () => {
  assert.deepEqual([fitting(8, 4), fitting(4, 6), fitting(2, 7), fitting(3, 5), fitting(4, 2), fitting(6, 4)], [4, 2, 1, 3, 4, 4]);
  assert.deepEqual([4, 6, 2, 3, 8, 1].map(dotted), [6, 4, 3, 2, undefined, undefined]);
});

test('two notes of the same pitch in a bar stay two, and over the bar line they are held', () => {
  let row = put(put(empty(), 0, 2, note('G4')), 2, 2, note('G4'));
  assert.equal(written(row).slice(0, 2), 'qq');
  assert.equal(written(stored(row)).slice(0, 2), 'qq');
  row = put(put(empty(), 4, 4, note('G4')), 8, 8, note('G4'));
  const { slots, line } = placesOf(row, 0);
  assert.deepEqual(tiesOf(slots, line).at(-1), true);
});

test('a line from an older version, without the places where notes begin, reads as before', () => {
  for (const [rhythm, notes] of [['h hqq qqqq w', 'C5 C5 B4 A4 G4 A4 B4 C5 D5'], ['h qeeqq dq w', 'C5 C5 B4 A4 B4 C5 D5 E5 D5']]) {
    const slots = slotsFrom(rhythm), row = rowOf(slots, notes.split(' ').map(note), 4);
    const plain = names(row).map((n) => (n === '-' ? null : note(n))), back = placesOf(plain);
    assert.equal(rhythmOf(back.slots), rhythm.replace(/ /g, ''));
    assert.deepEqual(withCuts(plain, undefined), plain);
    assert.deepEqual(withCuts(plain, 'o'), plain, 'cuts of another line are left alone');
  }
});

// The same through the checkers, in each kind of exercise that writes with them.
const KINDS = [
  ['fifth species', florid, florid.makeExercise(read('species5-fux')[0])],
  ['swapping the voices', florid, florid.makeExercise(read('swap')[0])],
  ['three voices', trio5, trio.makeExercise(read('trio5-fux')[0])],
  ['imitation', imitation, imitation.makeExercise(read('imitation')[0])],
  ['fugue', imitation, imitation.makeExercise(read('fugue2')[0])],
];
for (const [kind, rules, ex] of KINDS) test(`every length from every place in ${kind}`, () => {
  const row = Array.from({ length: rules.cellsOf(ex) }, (_, i) => ex.given?.[i] ?? null), first = rules.fromRow(ex, row);
  const laid = { ...rules.withPlaces(ex, first.slots), size: 4 };
  const isOwn = (s) => (rules === trio5 ? s.voice === ex.moving : rules !== imitation || !imitation.isGiven(ex, s));
  let tried = 0;
  for (const from of [null, 'note', 'rest']) {
    const start = laid.slots.findIndex((s) => isOwn(s) && !s.rest);
    for (const size of SIZES) for (const lead of [0, 1, 2, 3, 4, 5, 6, 7]) for (const n of ['note', REST]) {
      const cell = cellOf(laid.slots[start]), barStart = cell - (cell % CELLS) + CELLS; // a whole bar of your own
      const { voice } = laid.slots[start], at = barStart + lead;
      if (size > CELLS - lead) continue;
      let e = laid, line = first.line;
      const go = (c, length, what) => {
        const i = e.slots.findIndex((s) => s.voice === voice && cellOf(s) <= c && c < cellOf(s) + sizeOf(s));
        const next = rules.putIn({ ...e, size: length }, line, i, what, length);
        [e, line] = [{ ...next.ex, size: length }, next.line];
        return next.place;
      };
      const [, , pitch, other] = rules.candidates(e, start);
      if (from) go(barStart, 8, from === 'rest' ? REST : pitch);
      if (lead) go(barStart, lead === 5 || lead === 7 ? lead - 1 : lead, pitch); // as you do by writing up to here
      if (lead === 5 || lead === 7) go(at - 1, 1, pitch);
      const place = go(at, size, n === REST ? REST : other), say = `${size} at ${lead}, on ${from}`;
      if (n !== REST) assert.deepEqual([cellOf(e.slots[place]), sizeOf(e.slots[place]), line[place].name], [at, size, other.name], say);
      else assert.ok(e.slots[place].rest, say);
      const marks = rules.check(e, line);
      assert.ok(Array.isArray(marks.mistakes) && Array.isArray(marks.weak), say);
      rules.judge(e, line, place, other);
      const kept = rules.toRow(e, line), back = rules.fromRow(ex, withCuts(names(kept).map((x) => (x === '-' ? null : x === 'r' ? REST : note(x))), cutsOf(kept)));
      assert.deepEqual([back.slots, names(back.line)], [e.slots, names(line)], say + ': kept');
      tried++;
    }
  }
  assert.ok(tried > 150, String(tried));
});

test('a remark that every note would get is about the length, and leaves the colours alone', () => {
  let held = 0;
  for (const [kind, rules, ex] of KINDS.slice(0, 4)) for (const [i, slot] of ex.slots.entries()) {
    if (slot.bar > 3 || slot.bar >= ex.cantus.length - 1 || (rules === trio5 && slot.voice !== ex.moving) || (rules === imitation && imitation.isGiven(ex, slot))) continue;
    // The line of the author up to here, and then every length.
    const upTo = rules.fromRow(ex, rules.toRow(ex, ex.answer.map((n, k) => (k < i || ex.slots[k].voice !== slot.voice ? n : null))));
    const at = upTo.slots.findIndex((s) => s.voice === slot.voice && cellOf(s) === cellOf(slot));
    if (at < 0) continue;
    for (const size of SIZES.filter((s) => s <= CELLS - (cellOf(slot) % CELLS))) {
      const now = { ...rules.withPlaces(ex, upTo.slots), size };
      const remarks = rules.candidates(now, at).map((n) => rules.judge(now, upTo.line, at, n)).filter((v) => v.allowed).map((v) => v.weak.map((m) => m.id));
      if (remarks.length < 4) continue; // of so few it could be chance
      const shared = remarks[0].filter((id) => remarks.every((ids) => ids.includes(id)));
      assert.deepEqual(shared.filter((id) => !florid.ABOUT_LENGTHS.includes(id)), [], `${kind}, ${size} in place ${i}`);
      if (shared.includes('weakHeld')) held++;
    }
  }
  assert.ok(held > 10, 'the remark on a note held from a weak beat is among them');
});
