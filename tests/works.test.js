// "Your work" and the pieces that are all your own. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as melody from '../js/melody.js';
import * as species1 from '../js/species1.js';
import * as shorter from '../js/shorter.js';
import * as florid from '../js/florid.js';
import * as free from '../js/free.js';
import * as trio from '../js/trio.js';
import * as trio2 from '../js/trio2.js';
import * as trio3 from '../js/trio3.js';
import * as trio4 from '../js/trio4.js';
import * as trio5 from '../js/trio5.js';
import * as quartet from '../js/quartet.js';
import * as quartet2 from '../js/quartet2.js';
import { cutsOf, withCuts, REST } from '../js/rhythm.js';
import { noClose } from '../js/mine.js';
import { placesFor, movesIn, placesIn, voicesOf, speciesOf, placesFreely } from '../js/practice.js';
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
const freeVoices = await import('../js/free-voices.js');
const { OPEN } = await import('../js/open-piece.js');
const { byId, stepOf, titleOf, subjects } = await import('../js/content.js');
const { pictureOf } = await import('../js/work-picture.js');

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
      line[i] = open.find((n) => i && n.midi !== line[i - 1].midi && Math.abs(n.step - line[i - 1].step) === 1) ?? open[open.length >> 1];
    }
    assert.deepEqual(rules.check(ex, line).mistakes, []);
    return line;
  };
  const closed = new Set();
  for (const final of works.MODES) for (const bars of works.lengthsFor(1)) for (const position of ['above', 'below']) {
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

const RULES = { 1: species1, 2: shorter, 3: shorter, 4: shorter, 5: florid, trio, trio2, trio3, trio4, trio5, quartet, quartet2, quartet3: trio3, quartet4: trio4, quartet5: trio5 };

test('every species has a piece of your own with and without help, for every number of voices', () => {
  const kinds = (step) => subjects.flatMap((s) => s.steps.filter((x) => x.id === step).flatMap((x) => x.items.at(-1).compose?.kind ?? []));
  assert.deepEqual(kinds('practice').map(String).sort(), [...Object.keys(RULES), ...Object.keys(OPEN)].sort());
  assert.deepEqual(kinds('test'), kinds('practice'));
});

// The line that comes from the green notes, one voice after the other as in the app. In fifth species as halves, or shorter where it must be.
function written(rules, ex) {
  let line = (ex.slots ?? ex.cantus).map(() => null);
  const mixed = (ex.species ?? ex.trio) === 5 && ex.slots;
  for (;;) {
    const empty = line.flatMap((n, i) => (n || ex.slots?.[i].rest ? [] : i));
    if (!empty.length) return { ex, line };
    const i = (mixed && ex.trio ? empty.find((k) => ex.slots[k].voice === ex.moving) : undefined) ?? empty[0];
    let open = [];
    for (const size of mixed ? [4, 2, 1] : [0]) {
      if (mixed) ex = { ...ex, size };
      if (rules === trio5) { // only the green ones, not those with an unclear way on
        open = rules.candidates(ex, i).filter((n) => { const { allowed, weak } = rules.judge(ex, line, i, n); return allowed && !weak.some((m) => m.id === 'notSure5'); });
      } else open = rules.openAt ? rules.openAt(ex, line, i) : rules.openNotes(ex, line)[i];
      if (open.length) break;
    }
    assert.ok(open.length, `${ex.id}, place ${i}: ${line.map((n) => n?.name ?? '.').join(' ')}`);
    const before = line[i - 1], n = open.find((o) => before && o.midi !== before.midi && Math.abs(o.step - before.step) === 1) ?? open[open.length >> 1];
    if (mixed) ({ ex, line } = rules.putIn(ex, line, i, n));
    else line[i] = n;
  }
}

test('a piece of every kind can be finished, kept and shown, with every voice in every place', () => {
  const melodies = [D, ['G3', 'A3', 'B3', 'D4', 'B3', 'A3', 'G3'], ['E4', 'G4', 'A4', 'G4', 'F4', 'E4'], ['A3', 'C4', 'D4', 'C4', 'B3', 'A3']];
  let turn = 0;
  for (const [kind, rules] of Object.entries(RULES)) for (const position of placesFor(kind)) {
    const all = movesIn(kind) ? placesFor(kind).filter((name) => name !== position) : [undefined];
    // The search for a way ahead takes long there, and longest with the free voice at the bottom.
    for (const moving of kind === 'quartet5' ? [all.at(-1)] : all) {
      const cantus = melodies[placesFor(kind).length > 2 ? 1 + (turn++ % 3) : turn++ % 4];
      const w = { kind: Number(kind) || kind, item: 'species1-own', final: cantus.at(-1)[0], bars: cantus.length, position, moving, cantus, line: null };
      works.saveWork({ id: 'every', ...w });
      const e = works.exercisesOf(works.workOf('every'))[1];
      const { ex, line } = written(rules, (e.voices ? trio : rules).makeExercise(e));
      assert.deepEqual(rules.check(ex, line).mistakes, [], `${kind} ${position} ${moving}`);
      const row = (e.species ?? e.trio) === 5 ? rules.toRow(ex, line) : line;
      assert.equal(row.length, placesIn(kind, cantus.length));
      works.finishPart(e, row.map((n) => n?.name ?? null), 'guided');
      const kept = works.workOf('every'), shown = pictureOf(kept);
      assert.ok(works.isFinished(kept));
      assert.deepEqual(shown.voices ? e.write.flatMap((name) => shown.voices[name]) : shown.notes, line.map((n) => n?.name ?? null), `${kind} ${position} ${moving}`);
    }
  }
  works.removeWork({ id: 'every' });
});

test('rests and repeated notes of fifth species come back as they were written', () => {
  const cantus = ['D4', 'F4', 'E4', 'D4'], w = { kind: 5, item: 'species5-own', final: 'D', bars: 4, position: 'above', cantus, line: null };
  works.saveWork({ id: 'rests', ...w });
  const e = works.exercisesOf(works.workOf('rests'))[1];
  let ex = florid.makeExercise(e), line = ex.slots.map(() => null);
  for (const [bar, at, n, size] of [[0, 0.5, note('A4'), 4], [1, 0, REST, 2], [1, 0.25, note('A4'), 2], [1, 0.5, note('A4'), 4], [2, 0, note('G4'), 4], [2, 0.5, note('C#5'), 4], [3, 0, note('D5'), 8]]) {
    ({ ex, line } = florid.putIn({ ...ex, size }, line, ex.slots.findIndex((s) => s.bar === bar && s.at === at), n, size));
  }
  const row = florid.toRow(ex, line);
  works.finishPart(e, row.map((n) => n?.name ?? null), 'guided', cutsOf(row));
  const kept = works.workOf('rests');
  assert.deepEqual(pictureOf(kept), { cantus, below: false, notes: ['A4', null, 'A4', 'A4', 'G4', 'C#5', 'D5'], rhythm: 'hQqhhhw', start: 4, tied: Array(7).fill(false) });
  assert.ok(withCuts(kept.line, kept.cuts));
  works.saveWork({ ...kept, line: kept.line.with(9, '<b>') });
  assert.equal(works.workOf('rests'), undefined);
  works.removeWork({ id: 'rests' });
});

test('a piece without a cantus firmus of every kind can be kept, shown and opened again', () => {
  const D3 = { upper: 'A4', middle: 'F4', lower: 'D3', first: 'A4', second: 'F4', third: 'A3', fourth: 'D3' };
  for (const kind of Object.keys(RULES)) for (const moving of speciesOf(kind) > 1 ? voicesOf(kind) : [undefined]) {
    const id = works.beginWork({ kind: Number(kind) || kind, item: 'species1-own', final: 'D', free: true, moving }), begun = works.workOf(id);
    assert.equal(works.partToWrite(begun), 'piece-' + id);
    assert.ok(!works.isFinished(begun));
    const [e] = works.exercisesOf(begun), ex = free.makeExercise({ ...e, bars: 5, ended: true });
    const line = ex.slots.map((s) => note(voicesOf(kind).length === 2 && s.voice ? 'D4' : D3[ex.names[s.voice]]));
    const row = ex.trio === 5 ? trio5.toRow(ex, line) : line;
    assert.equal(row.length, placesFreely(kind, 5), kind);
    works.finishPart(e, row.map((n) => n?.name ?? null), 'practice', cutsOf(row));
    const kept = works.workOf(id), [again] = works.exercisesOf(kept), shown = pictureOf(kept);
    assert.ok(works.isFinished(kept) && kept.bars === 5, kind);
    assert.equal(titleOf(again), 'Your piece in Dorian');
    assert.equal(free.barsOf(ex, again.written.practice.length), 5);
    assert.ok(again.written.cuts.ended.practice);
    const names = line.map((n) => n.name), of = (voice) => names.filter((_, i) => ex.slots[i].voice === voice);
    if (shown.voices) assert.deepEqual(ex.names.flatMap((name) => shown.voices[name]), names, kind);
    else assert.deepEqual([shown.notes, shown.cantus], ex.moving === 1 ? [of(1), of(0)] : [of(0), of(1)], kind);
    works.saveWork({ ...kept, line: kept.line.slice(1) });
    assert.equal(works.workOf(id), undefined, 'not with a note missing');
    works.removeWork({ id });
  }
});

test('an imitation, a canon and a fugue can be kept, shown and opened again', () => {
  for (const kind of Object.keys(OPEN)) {
    const canon = kind === 'canon' && { leads: 'lower', after: 8, at: 7 }, title = { imitation: 'imitation', canon: 'canon' }[kind] ?? 'fugue';
    const id = works.beginWork({ kind, item: 'imitation-own', final: 'D', free: true, ...canon }), [e] = works.exercisesOf(works.workOf(id));
    const ex = freeVoices.makeExercise({ ...e, bars: 5, ended: true }), row = freeVoices.toRow(ex, ex.slots.map((s) => (s.rest ? null : note('D4'))));
    assert.equal(row.length, placesFreely(kind, 5), kind);
    works.finishPart(e, row.map((n) => n?.name ?? null), 'practice', cutsOf(row));
    const kept = works.workOf(id), [again] = works.exercisesOf(kept), { imitated } = pictureOf(kept);
    assert.ok(works.isFinished(kept) && kept.bars === 5, kind);
    assert.equal(titleOf(again), `Your ${title} in Dorian`);
    assert.equal(imitated.answer.length, imitated.slots.length);
    assert.equal(imitated.voices.length, voicesOf(kind).length);
    if (canon) assert.deepEqual([again.leads, again.after, again.at], ['lower', 8, 7]);
    if (canon) for (const wrong of [{ after: 5 }, { at: 9 }, { leads: 'first' }]) {
      works.saveWork({ ...kept, ...wrong });
      assert.equal(works.workOf(id), undefined, JSON.stringify(wrong));
    }
    works.removeWork({ id });
  }
});
