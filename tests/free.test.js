// Pieces without a cantus firmus, where every voice is yours and the piece grows. Run with: node --test
//
// The best proof that the green notes don't stand in your way are the old masters: their exercises, written note by note as if
// every voice was yours, with the cantus firmus as one of them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as free from '../js/free.js';
import * as species1 from '../js/species1.js';
import * as shorter from '../js/shorter.js';
import * as florid from '../js/florid.js';
import * as trio from '../js/trio.js';
import { note } from '../js/music.js';
import { cellOf } from '../js/rhythm.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/exercises/${name}.json`, import.meta.url)));
const ids = (marks) => marks.map((m) => m.id).join();

// An exercise with its answer as [slot, note] for every voice, from the top down.
function whole(e) {
  if (e.voices) {
    const ex = trio.makeExercise(e);
    const notes = ex.names.flatMap((_, v) => (ex.own.includes(v) ? ex.tracks[v].map((s, k) => [{ ...s, voice: v }, ex.answer[ex.starts[v] + k]]) : ex.voices[v].map((n, bar) => [{ bar, at: 0, length: 1, voice: v }, n])));
    return { names: ex.names, moving: ex.moving, notes };
  }
  const species = e.species ?? 1, ex = (species === 1 ? species1 : species === 5 ? florid : shorter).makeExercise(e), mine = ex.above ? 0 : 1;
  const slots = ex.answerSlots ?? ex.slots ?? ex.answer.map((_, bar) => ({ bar, at: 0, length: 1 }));
  const line = slots.map((s, k) => [{ ...s, voice: mine }, ex.answer[k]]), cantus = ex.cantus.map((n, bar) => [{ bar, at: 0, length: 1, voice: 1 - mine }, n]);
  return { names: trio.TWO, moving: species === 1 ? -1 : mine, notes: mine ? [...cantus, ...line] : [...line, ...cantus] };
}
// Writes it in the order of time and tells which notes were refused on the way.
function writeAll(e) {
  const species = e.species ?? e.trio ?? 1, { names, moving, notes: given } = whole(e), last = given.at(-1)[0].bar, divided = Boolean(e.divided || (e.rhythm && species < 5));
  // Some of his melodies lie deeper than the staves here. Then everything goes up an octave.
  const low = names.length === 2 && given.some(([s, n]) => n && n.midi < note(free.roomOf(names, s.voice)[0]).midi);
  const notes = low ? given.map(([s, n]) => [s, n && { ...n, ...note(n.name.replace(/\d/, (o) => Number(o) + 1)) }]) : given;
  // There two voices have shorter notes or the one before the end is long, or one goes further than the staves here.
  if (divided || notes.some(([s, n]) => n && free.roomOf(names, s.voice).map((name) => note(name).midi).some((edge, k) => (k ? n.midi > edge : n.midi < edge)))) return null;
  const rest = species < 5 && moving >= 0 && Boolean(notes.find(([s]) => s.voice === moving)[0].at);
  let ex = free.makeExercise({ names, trio: species, final: e.final ?? notes.find(([s]) => s.bar === last)[1].name[0], moving: names[moving], rest }), line = ex.slots.map(() => null);
  const refused = [];
  for (const [slot, n] of notes.filter(([s, n]) => n && !s.rest).sort(([a], [b]) => a.bar + a.at - b.bar - b.at || (a.voice === moving) - (b.voice === moving))) {
    const bars = Math.max(free.barsFor(free.written(ex, line)), slot.bar + 2);
    if (bars !== ex.cantus.length) ({ ex, line } = free.resized(ex, line, bars));
    if (slot.bar < last || slot.voice !== moving) ex = { ...ex, size: slot.length * 8 };
    const place = ex.slots.findIndex((s) => s.voice === slot.voice && cellOf(s) <= cellOf(slot) && slot.bar + slot.at < s.bar + s.at + s.length);
    const { ex: there, line: put, place: at } = species < 5 ? { ex, line, place } : cellOf(ex.slots[place]) === cellOf(slot) ? { ex, line, place } : (() => { throw new Error('no place'); })();
    if (!free.judge(there, put, at, n).allowed) refused.push(`${slot.bar + 1}.${slot.at} voice ${slot.voice} ${n.name}: ${ids(free.judge(there, put, at, n).reasons)}`);
    ({ ex, line } = free.putIn(there, put, at, n));
  }
  return { ex, line, refused, bars: last + 1 };
}

for (const kind of ['species1', 'species2', 'species3', 'species4', 'species5', 'trio', 'trio2', 'trio3', 'trio4', 'trio5', 'quartet', 'quartet2', 'quartet3', 'quartet4', 'quartet5']) {
  test(`${kind}: Fux can be written freely, note by note, on green notes only`, () => {
    let count = 0;
    for (const e of read(kind + '-fux').filter((each) => each.answer || each.voices)) {
      const made = writeAll(e);
      if (!made) continue;
      count++;
      assert.deepEqual(made.refused, [], e.id);
      assert.equal(ids(free.check(made.ex, made.line).mistakes), '', e.id + ', open');
      const end = free.resized(made.ex, made.line, made.bars, true);
      assert.ok(end.line.every((n, i) => n || end.ex.slots[i].rest), e.id);
      assert.equal(ids(free.check(end.ex, end.line).mistakes), '', e.id + ', ended');
    }
    assert.ok(count > 0, `only ${count}`);
  });
}

test('the piece grows and shrinks around your notes, and each length is stored in its own way', () => {
  for (const names of [trio.TWO, trio.VOICES, trio.FOUR]) for (const species of [1, 2, 3, 4, 5]) for (const rest of [false, true]) {
    if (rest && (species === 1 || species === 5)) continue;
    const moving = species > 1 ? names[1] : undefined, first = free.makeExercise({ names, trio: species, final: 'D', moving, rest });
    assert.equal(first.cantus.length, free.LEAST);
    assert.equal(free.barsOf(first, species === 5 ? 3 * 8 + 1 + (names.length - 1) * 4 : first.slots.length), 4);
    let ex = { ...first, size: 4 }, line = ex.slots.map(() => null);
    const i = ex.slots.findIndex((s) => s.voice === 1 && s.bar === 2);
    ({ ex, line } = free.putIn(ex, line, i, note('F4')));
    assert.equal(free.written(ex, line), 3);
    const long = free.resized(ex, line, 9), back = free.resized(long.ex, long.line, 4), at = (made) => made.line.flatMap((n, k) => (n ? `${n.name} ${made.ex.slots[k].bar} ${made.ex.slots[k].at} ${made.ex.slots[k].length}` : []));
    assert.deepEqual(at(long), at({ ex, line }));
    assert.deepEqual(at(back), at({ ex, line }));
    const end = free.resized(ex, line, 3, true), on = free.resized(end.ex, end.line, 5);
    assert.deepEqual(at(end), ['F4 2 0 1'], 'the last note is a whole one');
    assert.deepEqual(at(on).length, 1);
  }
});

test('what belongs to an ending is yellow as long as the piece goes on', () => {
  const ex = free.makeExercise({ names: trio.TWO, trio: 1, final: 'D', bars: 6 });
  const line = ['A4', 'F4', 'E4', 'D4', null, null, 'D4', 'D4', 'C#4', null, null, null].map((n) => n && note(n));
  const verdict = free.judge(ex, line, 9, note('D4')); // a unison
  assert.ok(verdict.allowed);
  assert.ok(ids(verdict.weak).includes('freeClose'));
  assert.equal(free.judge(ex, line, 0, note('F5')).allowed, false, 'and a leap of a sixth down is still wrong');
  assert.equal(free.judge(ex, line, 6, note('F4')).allowed, false, 'the lower voice begins at home');
});
