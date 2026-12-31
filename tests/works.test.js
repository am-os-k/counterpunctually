// "Your work" and the pieces that are all your own. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as melody from '../js/melody.js';
import * as species1 from '../js/species1.js';
import { noClose } from '../js/mine.js';
import { note } from '../js/music.js';

const D = ['D4', 'F4', 'E4', 'D4', 'G4', 'F4', 'A4', 'G4', 'F4', 'E4', 'D4'];
const piece = { kind: 1, item: 'species1-own', made: 5, final: 'D', bars: 11, position: 'above', cantus: D, line: null };
const kept = new Map(Object.entries({
  'cc.format': '2', 'cc.work.p1': JSON.stringify(piece), 'cc.work.p2': JSON.stringify({ ...piece, kind: 'canon', made: 9 }), 'cc.work.p3': JSON.stringify({ ...piece, cantus: ['<b>'] }),
  'cc.work.p4': JSON.stringify({ ...piece, item: 'from-a-newer-version', made: 4 }),
  'cc.changed': '{"work.p1":5}',
}));
Object.defineProperty(globalThis, 'localStorage', { value: new Proxy({
  getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k),
}, { ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }) });
globalThis.fetch = async (path) => new Response(readFileSync(new URL('../' + path, import.meta.url)));
const { store, allEntries } = await import('../js/store.js');
const works = await import('../js/works.js');
const { byId, stepOf, titleOf } = await import('../js/content.js');

test('only pieces that this version knows are shown, and the others stay stored', () => {
  assert.deepEqual(works.works().map((w) => w.id), ['p1', 'p4']);
  assert.ok(allEntries()['work.p2'].value);
});

test('a piece opens as an exercise in the step where it began', () => {
  const e = byId('piece-p1');
  assert.equal(stepOf(e).id, 'practice');
  assert.equal(titleOf(e), 'Your piece in Dorian, second voice above');
  assert.equal(byId('piece-p1-cantus').next, 'piece-p1');
  assert.equal(byId('piece-p4'), undefined);
});

test('another cantus firmus asks for the second voice again', () => {
  const [cantus, line] = works.exercisesOf(works.workOf('p1')), voice = D.map(() => 'A4');
  works.finishPart(line, voice, 'guided');
  assert.ok(works.isFinished(works.workOf('p1')) && works.workOf('p1').finished);
  works.finishPart(cantus, D, 'guided');
  assert.deepEqual(works.workOf('p1').line, voice, 'the same notes change nothing');
  works.finishPart(cantus, [...D.slice(0, 5), 'A4', 'B4', ...D.slice(7)], 'practice');
  assert.equal(works.workOf('p1').line, null);
  assert.equal(works.exercisesOf(works.workOf('p1'))[0].opens, 'practice');
});

test('a melody written again is the same one while half of its notes are, and otherwise a new one', () => {
  const mine = () => works.works().filter((w) => w.item === 'own-1').map((w) => w.id).sort();
  works.keepMelody('own-1', D, 'guided');
  works.keepMelody('own-1', [...D.slice(0, 5), 'A4', 'B4', ...D.slice(7)], 'guided');
  assert.deepEqual(mine(), ['own-1']);
  works.keepMelody('own-1', ['D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'G4', 'F4', 'G4', 'E4', 'D4'], 'guided');
  assert.deepEqual(mine(), ['own-1', 'own-1-2']);
});

test('melodies from before come in once, and not again after you removed them', () => {
  const e = { id: 'own-2', notes: D };
  store.set('done.own-2', true);
  store.set('lines.own-2', { guided: D, practice: D.map(() => null) });
  works.takeEarlier([e], () => false);
  assert.ok(!works.workOf('own-2'));
  works.takeEarlier([e], () => true);
  assert.deepEqual(works.workOf('own-2').cantus, D);
  works.removeWork({ id: 'own-2' });
  works.takeEarlier([e], () => true);
  assert.ok(!works.workOf('own-2'));
});

test('a new melody of every mode and length can be finished, and so can a second voice to it', () => {
  // The first way that the green notes offer.
  const way = (rules, ex, count) => {
    const line = Array(count).fill(null);
    for (let i = 0; i < count; i++) {
      const open = rules.openNotes(ex, line)[i];
      assert.ok(open.length, `${ex.final} ${count}, bar ${i + 1}`);
      line[i] = open.find((n) => i && n.midi !== line[i - 1].midi && Math.abs(n.step - line[i - 1].step) === 1) ?? open[0];
    }
    assert.deepEqual(rules.check(ex, line).mistakes, []);
    return line;
  };
  const closed = new Set();
  for (const final of works.MODES) for (const bars of works.LENGTHS) for (const position of ['above', 'below']) {
    const w = { id: 'x', kind: 1, item: 'species1-own', final, bars, position };
    const melodyEx = melody.makeMelody(works.exercisesOf(w)[0]);
    assert.equal(melody.bestClef(melodyEx.range.map(note)), 'treble');
    const cantus = way(melody, melodyEx, bars).map((n) => n.name);
    const second = works.exercisesOf({ ...w, cantus })[1];
    if (noClose(second)) continue; // the app says so before you begin with the second voice
    way(species1, species1.makeExercise(second), bars);
    closed.add(final);
  }
  assert.deepEqual([...closed], works.MODES);
});
