// An imitation, a canon and a fugue of your own: empty staves that grow. The pieces by the old teachers, written there note by note, have to be allowed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as voices from '../js/free-voices.js';
import { makeExercise } from '../js/imitation.js';
import { wholeOf } from '../js/fugue.js';
import { note } from '../js/music.js';
import { cellOf, sizeOf, REST } from '../js/rhythm.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../content/exercises/${name}.json`, import.meta.url)));
const begin = (data) => {
  const ex = voices.makeExercise(data), { slots, line } = voices.fromRow(ex, ex.given);
  return { ex: voices.withPlaces(ex, slots), line };
};
const placeAt = (ex, voice, cell) => ex.slots.findIndex((s) => s.voice === voice && cellOf(s) <= cell && cell < cellOf(s) + sizeOf(s));
const put = ({ ex, line }, voice, cell, n, size) => voices.putIn(ex, line, placeAt(ex, voice, cell), n, size);
const ids = (marks) => marks.map((m) => m.id);

// Every note of a piece in the order of time, cut at the bar lines.
const notesOf = (old) => old.sung.flatMap((notes, voice) => notes.flatMap(({ n, start, end }) => {
  const parts = [];
  for (let at = start; at < end; at = Math.min(end, (Math.floor(at / 8) + 1) * 8)) parts.push({ voice, at, size: Math.min(end, (Math.floor(at / 8) + 1) * 8) - at, n: n ? { ...n, ...(at > start && { held: true }) } : REST });
  return parts;
})).filter(({ voice, at }) => at >= old.begins[voice]).sort((a, b) => a.at - b.at || old.begins[a.voice] - old.begins[b.voice]);

function rewrite(kind, piece, data = {}, counts = () => true) {
  const old = makeExercise({ ...piece, write: undefined, whole: true });
  let now = begin({ kind, final: old.final, ...data, bars: old.cantus.length + 2 });
  now.ex.ranges = Object.fromEntries(old.names.map((_, voice) => [voice, ['C2', 'C6']]));
  for (const { voice, at, size, n } of notesOf(old)) {
    if (!counts(old, voice, at)) continue;
    const ex = { ...now.ex, size }, i = placeAt(ex, voice, at);
    if (n !== REST) assert.deepEqual(ids(voices.judge(ex, now.line, i, n).reasons), [], `${piece.id}: bar ${Math.floor(at / 8) + 1}, voice ${voice}, ${n.name}`);
    now = voices.putIn(ex, now.line, i, n, size);
  }
  return now;
}
const ended = ({ ex, line }) => { const end = voices.resized(ex, line, voices.written(ex, line), true); return voices.check(end.ex, end.line); };

test('every imitation by Fux and Bellermann can be written on empty staves', () => {
  for (const piece of read('imitation')) assert.deepEqual(ids(ended(rewrite('imitation', piece)).mistakes), [], piece.id);
});

for (const count of [2, 3, 4]) {
  test(`and every fugue for ${count} voices`, () => {
    // In one of them a voice comes back from a rest without the theme.
    for (const piece of read('fugue' + count)) assert.deepEqual(ids(ended(rewrite('fugue' + count, wholeOf(piece))).mistakes).filter((id) => piece.id !== 'fugue2-fux-second-d' || id !== 'fgIdle'), [], piece.id);
  });
}

test('and the canons, as long as the copy goes on', () => {
  // One has a flat at the clef that isn't there in a piece of your own, and in two of them the one who leads begins after a rest.
  for (const piece of read('canon').filter((e) => !['canon-bellermann-long', 'canon-cherubini-join', 'canon-prout-fourth'].includes(e.id))) {
    const { names, lead, entry, canon } = makeExercise({ ...piece, write: undefined, whole: true });
    rewrite('canon', piece, { leads: names[lead], after: entry, at: canon.steps }, (_, voice, at) => voice === lead && at + entry < canon.free);
  }
});

test('the voice that sings first leads, and another one rests until its first note', () => {
  let now = begin({ kind: 'imitation', final: 'D' });
  for (const [k, name] of ['D4', 'F4', 'D4', 'E4'].entries()) now = put(now, 1, 4 * k, note(name), 4);
  const names = ({ ex, line }) => voices.openAt({ ...ex, size: 4 }, line, placeAt(ex, 0, 8));
  assert.ok(names(now).length > 3);
  now = put(now, 0, 8, note('A4'), 4);
  assert.ok(now.ex.slots.filter((s) => s.voice === 0 && s.bar === 0).every((s) => s.rest));
  assert.equal(voices.lengthToCome(now.ex, now.line, placeAt(now.ex, 0, 12)), 4);
  const next = voices.openAt({ ...now.ex, size: 4 }, now.line, placeAt(now.ex, 0, 12)).map((n) => n.name);
  assert.ok(next.length && next.every((name) => /^(C#?5|F#?4)$/.test(name)), next.join()); // the same way, or upside down
});

test('one voice has to begin alone', () => {
  let now = begin({ kind: 'imitation', final: 'D' });
  now = put(now, 1, 0, note('D4'), 8);
  assert.ok(ids(voices.judge({ ...now.ex, size: 8 }, now.line, placeAt(now.ex, 0, 0), note('A4')).reasons).includes('imAlone'));
});

test('a canon copies by itself, and leaves the last two bars free when it ends', () => {
  let now = begin({ kind: 'canon', final: 'D', leads: 'upper', after: 8, at: -4, bars: 6 });
  ['A4', 'C5', 'B4', 'A4'].forEach((name, bar) => { now = put(now, 0, 8 * bar, note(name), 8); });
  const copy = ({ ex, line }, cell) => line[placeAt(ex, 1, cell)]?.name;
  assert.deepEqual([8, 16, 24, 32].map((cell) => copy(now, cell)), ['D4', 'F4', 'E4', 'D4']);
  assert.equal(voices.written(now.ex, now.line), 4);
  const end = voices.resized(now.ex, now.line, 4, true);
  assert.deepEqual([8, 16, 24].map((cell) => voices.isCopied(end.ex, end.ex.slots[placeAt(end.ex, 1, cell)])), [true, false, false]);
  assert.equal(copy(voices.resized(end.ex, end.line, 6), 32), 'D4');
});

test('the length of a stored row tells how many bars there are', () => {
  for (const kind of ['imitation', 'fugue3', 'fugue4']) for (const bars of [4, 9, 20]) {
    const { ex, line } = begin({ kind, final: 'G', bars });
    assert.equal(voices.barsOf(ex, voices.toRow(ex, line).length), bars);
  }
});

test('a forbidden leap in a fugue gets a remark where the theme could begin, and a chromatic step is never right', () => {
  let now = begin({ kind: 'fugue2', final: 'D', bars: 8 });
  for (const [k, name] of ['D4', 'F4', 'E4'].entries()) now = put(now, 1, 8 * k, note(name), 8);
  for (const [k, name] of ['A4', 'C5', 'B4'].entries()) now = put(now, 0, 24 + 8 * k, note(name), 8);
  const verdict = (name) => voices.judge({ ...now.ex, size: 8 }, now.line, placeAt(now.ex, 0, 48), note(name));
  assert.ok(ids(verdict('Bb4').reasons).includes('chromaticStep'));
  assert.ok(ids(verdict('F4').weak).includes('fgMaybe')); // a tritone down
});
