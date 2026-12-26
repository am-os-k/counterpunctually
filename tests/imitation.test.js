// The rules of imitation, tried on the pieces of Fux and Bellermann. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REST, LEAST, makeExercise, imitationIn, copied, check, judge, isGiven, toRow, fromRow, putIn } from '../js/imitation.js';
import { makeDrill, allFound, guessBar } from '../js/drills.js';
import { nameAll } from './naming.js';
import { withPlaces } from '../js/trio.js';
import { note } from '../js/music.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const pieces = read('content/exercises/imitation.json'), drills = read('content/exercises/imitation-drills.json');
const words = read('content/en/imitation.json');
const follower = (piece) => ({ ...piece, write: [piece.leads === 'upper' ? 'lower' : 'upper'] });
const ids = (marks) => marks.map((m) => m.id);
const NUMBERS = { unison: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, octave: 8 };

test('all pieces by Fux and Bellermann pass, whichever voices are yours', () => {
  assert.equal(pieces.length, 28);
  for (const piece of pieces) for (const data of [follower(piece), piece, { ...piece, whole: true }]) {
    const ex = makeExercise(data);
    assert.deepEqual(ids(check(ex, ex.answer).mistakes), [], piece.id);
  }
});

test('the checker recognises who follows whom, at which interval, and how far', () => {
  for (const piece of pieces) {
    const ex = makeExercise(follower(piece)), found = imitationIn(ex, ex.sung);
    assert.ok(found.count >= ex.aim && ex.aim >= LEAST, piece.id);
    assert.equal(found.kind, piece.interval === 'inversion' ? 'inverted' : 'direct', piece.id);
    if (piece.interval !== 'inversion') assert.equal(found.interval.number, NUMBERS[piece.interval], piece.id);
    assert.equal(copied(ex, ex.answer).own.length > 0, true);
    if (['unison', 'octave'].includes(piece.interval)) assert.ok(found.strict, piece.id);
  }
  const ex = makeExercise(follower(pieces.find((p) => p.id === 'imitation-fux-fifth')));
  const { above, delay } = imitationIn(ex, ex.sung);
  assert.deepEqual([above, delay], [true, 12]); // one bar and a half
});

test('the melody may come back in notes twice as long or half as long', () => {
  const kind = (upper, lower) => { const ex = makeExercise({ voices: { upper, lower }, leads: 'upper' }), { kind, count } = imitationIn(ex, ex.sung); return [kind, count]; };
  assert.deepEqual(kind('C5:h D5:h | E5:h D5:h | C5:w | C5:w | C5:w | C5:w', 'r:w | r:w | C4:w | D4:w | E4:w | D4:w').slice(0, 2), ['augmented', 4]);
  assert.deepEqual(kind('C5:w | D5:w | E5:w | D5:w | C5:w | C5:w', 'r:w | r:w | r:w | C4:h D4:h | E4:h D4:h | C4:w').slice(0, 2), ['diminished', 5]);
});

test('a line is stored and read again without a change, with its rests', () => {
  for (const piece of pieces) for (const data of [follower(piece), piece]) {
    const ex = makeExercise(data), again = fromRow(ex, toRow(ex, ex.answer));
    assert.deepEqual(again.slots, ex.slots, piece.id);
    assert.deepEqual(again.line.map((n) => n?.name), ex.answer.map((n) => n?.name), piece.id);
    const start = fromRow(ex, ex.given);
    start.slots.forEach((slot, i) => assert.equal(Boolean(start.line[i] || slot.rest), isGiven(ex, slot), piece.id));
  }
});

// Writes the old teacher's own voice from left to right, the way someone does it.
function replay(piece) {
  let ex = makeExercise(follower(piece)), { slots, line } = fromRow(ex, ex.given);
  const whole = ex;
  ex = withPlaces(ex, slots);
  whole.slots.forEach((slot, k) => {
    if (isGiven(whole, slot)) return;
    const i = ex.slots.findIndex((s) => s.bar === slot.bar && s.at === slot.at), n = slot.rest ? REST : whole.answer[k];
    assert.ok(i >= 0, piece.id);
    if (!slot.rest) {
      const { allowed, reasons } = judge({ ...ex, size: slot.length * 8 }, line, i, n);
      assert.ok(allowed, `${piece.id} bar ${slot.bar + 1} ${n.name}: ${ids(reasons)}`);
    }
    ({ ex, line } = putIn(ex, line, i, n, Math.max(1, slot.length * 8)));
  });
  assert.deepEqual(line.map((n) => n?.name), whole.answer.map((n) => n?.name), piece.id);
}
for (const by of ['fux', 'bellermann']) test(`guided mode offers every note of ${by}`, () => pieces.filter((p) => p.id.includes(by)).forEach(replay));

test('guided mode refuses what the rules forbid', () => {
  // Here the first voice sings five notes alone, and the second has to copy them all.
  const ex = makeExercise(follower(pieces.find((p) => p.id === 'imitation-fux-sixth')));
  const i = ex.slots.findIndex((s, k) => ex.answer.slice(0, k + 1).filter((n) => n && n !== REST).length === 5), line = ex.answer.map((n, k) => (k < i ? n : null));
  const other = note(ex.answer[i].name === 'G4' ? 'A4' : 'G4');
  assert.ok(ids(judge(ex, line, i, other).reasons).includes('imStep'));
  assert.ok(judge(ex, line, i, ex.answer[i]).allowed);
});

test('a copy of fewer than four notes only gets a remark, when the first voice sang fewer alone', () => {
  const ex = makeExercise(follower(pieces.find((p) => p.id === 'imitation-bellermann-fourth-2')));
  assert.equal(ex.need, 1);
  const i = ex.slots.findIndex((s) => s.bar === 3), line = ex.answer.map((n, k) => (k < i ? n : null));
  const { allowed, weak } = judge(ex, line, i, note('C4'));
  assert.ok(allowed);
  assert.ok(ids(weak).includes('imStepShort'));
  assert.deepEqual(ids(judge(ex, line, i, ex.answer[i]).weak), []);
});

test('a piece with other notes than the first voice sang is not an imitation', () => {
  for (const piece of pieces) {
    const ex = makeExercise(follower(piece)), first = ex.answer.findIndex(Boolean);
    const line = ex.answer.map((n, i) => (n && i > first && i < ex.answer.length - 1 ? ex.answer[first] : n));
    const { mistakes, weak } = check(ex, line);
    assert.ok(ids([...mistakes, ...weak]).some((id) => /^im(Step|Rhythm)/.test(id)), piece.id);
  }
});

const PLACES = {
  'imitation-1': 'imStepShort 5', 'imitation-2': 'imRhythm 4', 'imitation-3': 'imResolve 7', 'imitation-4': 'seventhLeap 4',
  'imitation-5': 'imParallel 5', 'imitation-6': 'imClose 6', 'imitation-7': 'imUnprepared 7', 'imitation-8': 'imHidden 7',
  'imitation-9': 'imClash 5', 'imitation-10': 'imEnd 9', 'imitation-11': 'imStep 2', 'imitation-12': 'imParallel 4',
  'imitation-mixed-1': 'imRhythm 4, imClose 7', 'imitation-mixed-2': 'imStep 2, imClose 6',
  'imitation-mixed-3': 'imHidden 7, imClash 8, imEnd 10', 'imitation-mixed-4': 'imClash 5, imClose 6',
};
test('each exercise with mistakes has the ones we put in, and the old teacher repairs them', () => {
  const lessons = read('content/en/lessons.json');
  assert.deepEqual(drills.map((d) => d.id).sort(), Object.keys(PLACES).sort());
  for (const data of drills) {
    const drill = makeDrill(data, pieces);
    assert.equal(drill.mistakes.map((m) => `${m.id} ${drill.slots[m.bar].bar + 1}`).join(', '), PLACES[data.id], data.id);
    for (const m of drill.mistakes) assert.ok(data.choices.includes(m.id), data.id);
    for (const id of data.choices) assert.ok(words.reasons[id] ?? lessons.reasons[id] ?? read('content/en/species1.json').reasons[id], id);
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

test('every remark has its words', () => {
  const source = readFileSync(new URL('../js/imitation.js', import.meta.url), 'utf8');
  for (const id of new Set(source.match(/'im[A-Z][A-Za-z]+'/g).map((s) => s.slice(1, -1)))) assert.ok(words.marks[id], id);
});
