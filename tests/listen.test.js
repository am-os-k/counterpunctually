// "Hear it, then name it": the bars are the old teachers' own, and every answer is true.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = (path) => new URL('../' + path, import.meta.url);
globalThis.fetch = async (path) => new Response(readFileSync(file(path))); // reads the course the way a page does
const { exercises, heard: answered, subjects, stepOf, titleOf } = await import('../js/content.js');
const { KINDS, findAll, makeHeard, pieceOf, pairsOf } = await import('../js/listen.js');
const { slotsFrom, tiesOf } = await import('../js/rhythm.js');
const { note, interval } = await import('../js/music.js');
const { quiz: text } = JSON.parse(readFileSync(file('content/en/lessons.json')));

const heard = exercises.filter((e) => e.from && e.quiz);

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

test('every species after the first, in two, three and four voices, has questions by ear before the mistakes', () => {
  const species = subjects.filter((s) => /^(species|trio|quartet)\d$/.test(s.id));
  assert.equal(species.length, 15);
  for (const subject of species.filter((s) => s.id !== 'species1')) {
    const ids = subject.steps.map((s) => s.id), ear = subject.steps[ids.indexOf('ear')];
    assert.equal(ids[ids.indexOf('ear') + 1], 'mistakes');
    for (const item of ear.items) assert.ok(item.byEar && item.from, subject.id);
  }
  // Each step by ear has short rounds, and further practice has the same kinds of question in longer ones.
  const further = species.filter((s) => s.id !== 'species1').flatMap((s) => {
    const short = s.steps.find((t) => t.id === 'ear').items, long = s.steps.find((t) => t.id === 'more').groups.flatMap((g) => g.items).filter((e) => e.from && e.quiz);
    assert.deepEqual(long.map((e) => e.quiz), short.map((e) => e.quiz), s.id);
    for (const item of short) assert.ok(item.count <= 5, item.id);
    return long;
  });
  assert.equal(heard.length, 2 * further.length);
});

for (const data of heard) {
  test(`${data.id}: every answer comes up, has its words, and stands in the old answer`, () => {
    const answers = data.answers ?? KINDS[data.quiz].answers, { bars } = KINDS[data.quiz], seen = new Set();
    assert.ok(text.ask[data.quiz] && titleOf(data) && ['ear', 'more'].includes(stepOf(data).id));
    for (const id of answers) assert.ok(text.answers[id] && text.because[data.quiz][id], id);
    for (let seed = 1; seed <= 25; seed++) {
      const questions = makeHeard(data, answered[data.from], seeded(seed * 7919));
      assert.equal(questions.length, data.count);
      for (const { answer } of questions) seen.add(answer);
      const names = questions.map((q) => JSON.stringify([q.excerpt.notes, q.excerpt.cantus, q.excerpt.voices]));
      assert.equal(new Set(names).size, names.length, 'nothing twice in one round');
      for (const { piece, bar, excerpt } of questions) {
        const parts = excerpt.voices ? piece.names.map((name) => excerpt.voices[name]) : excerpt.below ? [excerpt.cantus, excerpt.notes] : [excerpt.notes, excerpt.cantus];
        parts.forEach((part, v) => {
          const { slots, notes } = piece.voices[v];
          assert.deepEqual(part, notes.filter((_, i) => slots[i].bar >= bar && slots[i].bar < bar + bars).map((n) => n.name));
        });
      }
    }
    assert.deepEqual([...seen].sort(), [...answers].sort());
  });
}

// The moving voice of these bars: its notes and places, and which are held.
function lineOf(q) {
  const voice = q.piece.voices[q.piece.moving];
  return voice.slots.map((slot, i) => ({ ...slot, n: voice.notes[i] })).filter((s) => s.bar >= q.bar && s.bar < q.bar + 2);
}
const all = (kind, from) => findAll(kind, answered[from]);

test('a passing dissonance is reached and left by step in one direction', () => {
  for (const from of [2, 'trio2', 'quartet2']) for (const q of all('second', from).filter((q) => q.answer === 'passing')) {
    const [a, b, c] = lineOf(q).map((s) => s.n.step);
    assert.ok(Math.abs(b - a) === 1 && c - b === b - a, `${q.piece.e.id}, bar ${q.bar + 1}`);
  }
});

test('a suspension is prepared, held, and steps down', () => {
  for (const from of [4, 'trio4', 'quartet4', 'quartet5']) for (const q of all('suspension', from)) {
    const line = lineOf(q), i = line.findIndex((s) => s.bar === q.bar + 1);
    assert.equal(line[i - 1].n.midi, line[i].n.midi);
    assert.equal(line[i].n.step - line[i + 1].n.step, 1);
    const [[low, high]] = pairsOf(q);
    assert.equal(interval(low, high).kind, 'dissonant');
  }
});

test('the excerpt holds the notes that are held, and plays the others again', () => {
  for (const data of heard) for (const q of makeHeard({ ...data, count: 40 }, answered[data.from], seeded(5))) {
    const { rhythm, start, struck, notes, voices, moving } = q.excerpt;
    if (!rhythm) continue;
    const line = (notes ?? voices[moving]).map(note), slots = slotsFrom(rhythm, start);
    assert.equal(slots.length, line.length);
    const before = voices ? q.piece.names.slice(0, q.piece.moving).reduce((sum, name) => sum + voices[name].length, 0) : 0;
    const held = tiesOf(slots, line).map((tie, i) => tie && !struck.includes(before + i + 1));
    if ([2, 3].includes(q.piece.species)) assert.ok(!held.includes(true), q.piece.e.id);
    if (['held', 'suspension', 'release'].includes(data.quiz)) assert.ok(held[slots.findIndex((s) => s.bar === 1)], q.piece.e.id);
  }
});

test('the figures and suspensions are named as in the lessons', () => {
  const at = (kind, id, bar) => findAll(kind, exercises.filter((e) => e.id === id)).find((q) => q.bar === bar - 1)?.answer;
  assert.equal(at('figure', 'fux3-d-above', 3), 'cambiata');
  assert.equal(at('figure', 'fux3-d-below', 1), 'run');
  assert.equal(at('suspension', 'fux4-d-below', 2), '2-3');
  assert.equal(at('chord', 'trio-d-middle', 1), 'noFifth');
  assert.equal(at('chord', 'trio-d-middle', 3), 'bareSixth'); // E, E and C
  // Four voices never have a sixth without a third in the old answers, so there it is not on offer.
  for (const data of heard.filter((e) => e.quiz === 'chord')) {
    const offered = data.answers ?? KINDS.chord.answers;
    for (const q of all('chord', data.from)) assert.ok(offered.includes(q.answer), `${q.piece.e.id}, bar ${q.bar + 1}`);
  }
  assert.equal(pieceOf(exercises.find((e) => e.id === 'fux4-d-below')).moving, 1);
});
