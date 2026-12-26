// Your own cantus firmus in the species. Run with: node --test
//
// MANY=300 in front of the command tries that many melodies in place of 60.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as melody from '../js/melody.js';
import * as species1 from '../js/species1.js';
import * as shorter from '../js/shorter.js';
import * as trio from '../js/trio.js';
import { note } from '../js/music.js';
import { placeOf, placesFor, practice } from '../js/practice.js';

// A stand-in for the browser's storage, with two melodies. The second is by Fux, but written again by you.
const own = ['D4', 'E4', 'F4', 'D4', 'G4', 'Bb4', 'A4', 'F4', 'G4', 'E4', 'D4'];
const byFux = ['D4', 'F4', 'E4', 'D4', 'G4', 'F4', 'A4', 'G4', 'F4', 'E4', 'D4'];
const nameOf = (notes) => notes.join('').toLowerCase();
const kept = new Map(Object.entries({
  'cc.format': '2', [`cc.melody.${nameOf(byFux)}`]: 'true', [`cc.melody.${nameOf(own)}`]: 'true', 'cc.melody.xyz': 'true', 'cc.melody.d4e4d4': 'null',
  'cc.changed': JSON.stringify({ [`melody.${nameOf(own)}`]: 5, [`melody.${nameOf(byFux)}`]: 9, 'melody.d4e4d4': 7 }),
}));
Object.defineProperty(globalThis, 'localStorage', { value: new Proxy({
  getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k),
}, { ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }) });
const read = (path) => readFileSync(new URL('../' + path, import.meta.url));
globalThis.fetch = async (path) => new Response(read(path));
const { mine, byId, linesAgainst, onward, stepOf, titleOf } = await import('../js/content.js');
const { addMelody, canKeep, myMelodies, noClose, removeMelody } = await import('../js/mine.js');
const { withoutNotes } = await import('../js/count.js');
const KINDS = [1, 2, 3, 4, 5, 'swap', 'trio', 'trio2', 'trio3', 'trio4', 'trio5', 'quartet', 'quartet2', 'quartet3', 'quartet4', 'quartet5'];

test('your melodies come back from what is stored, the oldest first, without what is wrong or removed', () => {
  assert.deepEqual(mine.map((m) => m.notes), [own, byFux]);
  assert.equal(mine[0].final, 'D');
});

test('each can be used in every species and every place, and only an old teacher gives an answer', () => {
  for (const melody of mine) for (const kind of KINDS) {
    const lines = linesAgainst(melody, kind);
    assert.deepEqual([...new Set(lines.map(({ e }) => placeOf(e)))], placesFor(kind), `${melody.id} ${kind}`);
    for (const { e, by } of lines) {
      assert.equal(Boolean(by), Boolean(e.figure || e.answerBy), e.id);
      if (melody === mine[0]) {
        assert.ok(!e.answer && e.id.length <= 60 && byId(e.id) === e && stepOf(e).id === 'more', e.id);
        assert.equal(e.address, 'exercise.html?exercise=' + e.id);
      }
    }
  }
  assert.ok(linesAgainst(mine[1], 1).every(({ by }) => by === 'Fux'));
  assert.equal(titleOf(byId(`second-mine-${nameOf(own)}-above`)), 'Your Dorian melody, line above');
});

test('the voice that moves depends on the notes alone, because progress is saved with it', () => {
  const movingIn = (list) => practice('trio2', list, []).filter((e) => e.of === mine[0].id).map((e) => e.moving);
  assert.deepEqual(movingIn([mine[0]]), movingIn([mine[1], mine[0]]));
});

test('a melody can be added, removed and put back', () => {
  const notes = ['C4', 'E4', 'D4', 'C4'];
  addMelody(notes);
  assert.deepEqual(myMelodies().at(-1).notes, notes);
  removeMelody({ notes });
  assert.equal(myMelodies().length, 2);
  addMelody(notes);
  assert.equal(myMelodies().length, 3);
  removeMelody({ notes });
  // The longest one in the first subject still fits, with every note flat.
  const { tunes } = JSON.parse(read('content/exercises/melody.json'));
  assert.ok(Math.max(...Object.values(tunes).map((t) => t.length)) * 2 + 11 <= 39 && canKeep(Array(13).fill('Bb4')) && !canKeep(['D4', 'F#4', 'D4']));
});

test('the counts never say what you wrote', () => {
  assert.equal(withoutNotes(`done.second-mine-${nameOf(own)}-above`), 'done.second-mine-above');
  assert.equal(withoutNotes('open.fux-d-above'), 'open.fux-d-above');
});

// Melodies without mistakes, as someone could write them. The same ones each time.
function* melodies(count) {
  let seed = 11;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const tunes = Object.values(JSON.parse(read('content/exercises/melody.json')).tunes);
  for (let k = 0; k < count;) {
    const ex = melody.makeMelody({ id: 'x', notes: tunes[k % tunes.length], blank: 'all' }), line = ex.answer.map(() => null);
    for (const i of line.keys()) {
      const open = melody.openNotes(ex, line)[i], near = i ? open.filter((n) => Math.abs(n.step - line[i - 1].step) < 3) : [];
      const from = near.length && random() < 0.75 ? near : open;
      line[i] = from[Math.floor(random() * from.length)];
    }
    if (melody.check(ex, line).mistakes.length) continue;
    k++;
    yield { id: 'mine-x', final: line[0].name[0], notes: line.map((n) => n.name) };
  }
}

test('guided mode finds a way against every melody, except where we say that no line can close', () => {
  const rules = { 1: species1, 2: shorter, 3: shorter, 4: shorter, trio };
  const closed = ['C4 E4 D4', 'G3 B3 A3', 'C4 A3 G3'].map((end) => ({ id: 'x', final: end.at(-2), notes: [...{ D: 'D4 F4 E4 D4 G4 F4 A4 G4', A: 'A3 C4 B3 D4 C4 E4 D4 C4', G: 'G3 B3 A3 C4 B3 D4 E4 D4' }[end.at(-2)].split(' '), ...end.split(' ')] }));
  let without = 0;
  for (const m of [...melodies(Number(process.env.MANY ?? 60)), ...closed]) for (const [kind, { makeExercise, openAt, openNotes }] of Object.entries(rules)) {
    for (const e of practice(kind, [m], [])) {
      const ex = makeExercise(e), line = (ex.slots ?? ex.cantus).map(() => null);
      const open = openAt ? openAt(ex, line, 0) : openNotes(ex, line)[0];
      const why = noClose(e);
      assert.equal(!open.length, Boolean(why), `${kind} ${placeOf(e)}: ${m.notes.join(' ')}`);
      if (why) without++;
      if (why) assert.equal((note(m.notes.at(-1)).midi - why.raised.midi + 12) % 12, 1);
    }
  }
  assert.ok(without >= 10);
});
