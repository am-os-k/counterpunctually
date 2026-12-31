// The mixed review: which ideas come up, and the questions made from the course. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, pickCards, COUNT } from '../js/review.js';

globalThis.fetch = async (path) => new Response(readFileSync(new URL('../' + path, import.meta.url))); // reads the course the way a page does
const { subjects } = await import('../js/content.js');
const { cardsOf, questionFor } = await import('../js/review-questions.js');

const cards = cardsOf(subjects.filter((s) => !s.branch && !s.unfinished && s.steps.length));
const types = (list) => Object.fromEntries(Object.entries(Object.groupBy(list, (c) => c.type)).map(([type, all]) => [type, all.length]));

test('what you missed comes back in the next round, what you knew later each time', () => {
  assert.deepEqual(after(undefined, false, 3), { level: 0, due: 4 });
  let card;
  for (const [round, due] of [[1, 3], [3, 7], [7, 15], [15, 31], [31, 47]]) {
    card = after(card, true, round);
    assert.equal(card.due, due);
  }
  assert.deepEqual(after(card, false, 50), { level: 0, due: 51 });
});

test('a round has eight ideas of several types, with what is due before what you knew', () => {
  const picked = pickCards(cards, () => undefined, 1);
  assert.equal(picked.length, COUNT);
  assert.equal(new Set(picked).size, COUNT);
  assert.deepEqual(types(picked), { mistake: 4, ear: 3, note: 1 });

  const mistakes = cards.filter((c) => c.type === 'mistake');
  const wrong = mistakes.slice(0, 2), known = new Set(mistakes.slice(2, 40).map((c) => c.id));
  const states = (id) => (wrong.some((c) => c.id === id) ? { level: 0, due: 5 } : known.has(id) ? { level: 3, due: 9 } : undefined);
  const next = pickCards(cards, states, 5);
  for (const card of wrong) assert.ok(next.includes(card), card.id);
  assert.ok(!next.some((c) => known.has(c.id)));
});

test('a few subjects are enough for a whole round', () => {
  const few = cardsOf(subjects.filter((s) => ['cantus', 'species1'].includes(s.id)));
  assert.equal(pickCards(few, () => undefined, 1).length, COUNT);
});

test('every idea has a question', () => {
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 3; round++) {
    for (const card of cards) {
      const q = questionFor(card, random);
      assert.ok(q, card.id);
      if (q.form === 'rule') assert.ok(q.choices.includes(q.drill.asking.id), `${card.id}: ${q.data.id}`);
      if (q.form === 'note') {
        assert.ok(q.choices.includes(q.right) && q.choices.length === 4, card.id);
        assert.equal(q.picture.notes.filter((n) => n === null).length, 1);
      }
      if (q.form === 'ear') assert.ok(q.answers.includes(q.question.answer), card.id);
    }
  }
});
