// The rules of simple fugues in two voices, tried on the pieces of Fux and Bellermann. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REST, makeExercise, check, judge, isGiven, toRow, fromRow, putIn, sungIn } from '../js/imitation.js';
import { CLOSES, answerOf, roundOf, wholeOf, entriesIn, closesIn } from '../js/fugue.js';
import { makeDrill, allFound, guessBar } from '../js/drills.js';
import { withPlaces } from '../js/trio.js';
import { nameAll } from './naming.js';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const pieces = read('content/exercises/fugue2.json'), themes = read('content/exercises/fugue2-themes.json'), drills = read('content/exercises/fugue2-drills.json');
const words = read('content/en/fugue2.json'), more = read('content/en/fugue3.json');
const ids = (marks) => marks.map((m) => m.id);
const rounds = pieces.flatMap((piece) => piece.rounds.flatMap((round, i) => (round.asIs ? [] : [[piece, i + 1]])));
const sources = rounds.map(([piece, number]) => roundOf(piece, number));
const oneVoice = [...themes.map(answerOf), ...sources];

test('all fugues by Fux and Bellermann pass, round by round and as a whole', () => {
  assert.equal(pieces.filter((p) => p.answerBy === 'Fux').length, 7);
  for (const data of [...oneVoice, ...rounds.map(([piece, number]) => roundOf(piece, number, 'both')), ...pieces.map(wholeOf)]) {
    const ex = makeExercise(data);
    assert.deepEqual(ids(check(ex, ex.answer).mistakes), [], data.id);
  }
});

test('the theme is found where each round says that it enters, and the closes too', () => {
  for (const piece of pieces) {
    const ex = makeExercise(wholeOf(piece)), sung = sungIn(ex, ex.answer);
    const found = entriesIn(ex.plan, sung).map(({ voice, start }) => `${ex.names[voice]} ${start / 8 + 1}`);
    for (const { enters } of piece.rounds) for (const name of ex.names) assert.ok(found.includes(`${name} ${enters[name]}`), `${piece.id}: ${name} ${enters[name]} in ${found}`);
    const closes = closesIn(sung);
    piece.rounds.forEach(({ close, asIs }, i) => {
      if (asIs) return;
      const letter = closes.find((c) => c.cell === (close - 1) * 8)?.letter;
      assert.ok((i === 2 ? piece.final : CLOSES[i][piece.final]).includes(letter), `${piece.id} round ${i + 1} on ${letter}`);
    });
  }
});

test('a line is stored and read again without a change', () => {
  for (const data of [...oneVoice, ...pieces.map(wholeOf)]) {
    const ex = makeExercise(data), again = fromRow(ex, toRow(ex, ex.answer));
    assert.deepEqual(again.slots, ex.slots, data.id);
    assert.deepEqual(again.line.map((n) => n?.name), ex.answer.map((n) => n?.name), data.id);
  }
});

test('guided mode offers every note of the old teachers', () => {
  for (const data of oneVoice) {
    const whole = makeExercise(data);
    let ex = whole, { slots, line } = fromRow(ex, ex.given);
    ex = withPlaces(ex, slots);
    whole.slots.forEach((slot, k) => {
      if (isGiven(whole, slot)) return;
      const i = ex.slots.findIndex((s) => s.bar === slot.bar && s.at === slot.at), n = slot.rest ? REST : whole.answer[k];
      assert.ok(i >= 0, data.id);
      // The app always has one whole note in the last bar.
      if (slot.bar === whole.cantus.length - 1) assert.equal(slot.length, 1, data.id);
      if (!slot.rest) {
        const { allowed, reasons } = judge({ ...ex, size: slot.length * 8 }, line, i, n);
        assert.ok(allowed, `${data.id} bar ${slot.bar + 1} ${n.name}: ${ids(reasons)}`);
      }
      ({ ex, line } = putIn(ex, line, i, n, Math.max(1, slot.length * 8)));
    });
  }
});

test('the first answer has to be the right one, and later the theme may begin elsewhere', () => {
  const answer = (id, lower) => { const data = answerOf(themes.find((e) => e.id === id)), ex = makeExercise({ ...data, voices: { ...data.voices, lower } }); return ids(check(ex, ex.answer).mistakes); };
  const rests = 'r:w | r:w | r:w | r:w | ';
  assert.deepEqual(answer('fugue2-theme-fux-d', rests + 'A3:w | C4:w | B3:w | A3:w'), []);
  assert.deepEqual(answer('fugue2-theme-fux-d', rests + 'G3:w | Bb3:w | A3:w | G3:w'), ['fgStart']);
  assert.deepEqual(answer('fugue2-theme-fux-d', rests + 'A3:w | C4:w | Bb3:w | A3:w'), ['fgTone']);
  assert.deepEqual(answer('fugue2-theme-fux-d', rests + 'A3:w | D4:w | B3:w | A3:w'), ['fgStep']);
  assert.deepEqual(answer('fugue2-theme-fux-d', rests + 'A3:w | C4:h B3:h~ | B3:w | A3:w'), ['fgRhythm']);
  // Fux begins on B in the second round of his fugue in A.
  assert.ok(sources.find((e) => e.id === 'fugue2-fux-a-2').voices.upper.includes('B3:h E4:h'));
});

const PLACES = {
  'fugue2-1': 'fgStep 6', 'fugue2-2': 'fgStart 4', 'fugue2-3': 'fgRhythm 5', 'fugue2-4': 'fgIdle 2', 'fugue2-5': 'imClose 7', 'fugue2-6': 'imParallel 6',
  'fugue2-7': 'imResolve 7', 'fugue2-8': 'imHidden 7', 'fugue2-9': 'seventhLeap 7',
  'fugue2-mixed-1': 'fgStep 8, imHidden 10', 'fugue2-mixed-2': 'fgStep 6, imClose 9', 'fugue2-mixed-3': 'imClash 1, fgIdle 3, imEnd 11',
  // What Albrechtsberger changed, and nothing else.
  'fugue2-by-beethoven-1': 'fgTone 6', 'fugue2-by-beethoven-2': 'seventhLeap 2, seventhLeap 3', 'fugue2-by-beethoven-3': 'tritoneLeap 3',
  'fugue2-by-beethoven-4': 'imClash 7, fgClose 9', 'fugue2-by-beethoven-5': 'imForeign 2, imForeign 2',
};
test('each exercise with mistakes has the ones it should have, and the old teacher repairs them', () => {
  const reasons = Object.assign({}, ...['species1', 'lessons', 'imitation', 'fugue2'].map((name) => read(`content/en/${name}.json`).reasons));
  assert.deepEqual(drills.map((d) => d.id).sort(), Object.keys(PLACES).sort());
  for (const data of drills) {
    const drill = makeDrill(data, sources);
    assert.equal(drill.mistakes.map((m) => `${m.id} ${drill.slots[m.bar].bar + 1}`).join(', '), PLACES[data.id], data.id);
    for (const m of drill.mistakes) assert.ok(data.choices.includes(m.id), data.id);
    for (const id of data.choices) assert.ok(reasons[id], id);
    for (const id in words.teacher[data.id]) assert.ok(drill.mistakes.some((m) => m.id === id), data.id);
    assert.deepEqual(ids(drill.mistakesIn(drill.ex.answer, drill.ex.slots)), [], data.id);
    for (const m of drill.mistakes) {
      if (drill.found.includes(m)) continue;
      guessBar(drill, m.bar);
      nameAll(drill);
    }
    assert.ok(allFound(drill), data.id);
  }
});

test('every remark has its words', () => {
  const source = readFileSync(new URL('../js/fugue.js', import.meta.url), 'utf8');
  for (const id of new Set(source.match(/'fg[A-Z][A-Za-z]+'/g).map((s) => s.slice(1, -1)))) assert.ok(words.marks[id] ?? more.marks[id], id);
});
