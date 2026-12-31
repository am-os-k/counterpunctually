// In "Find the mistakes" every reason that is true counts, and one that comes close is explained. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { makeDrill, allFound, guessBar, guessReason, showNext } from '../js/drills.js';
import { trueReasons, nearMiss, choicesHere } from '../js/reasons.js';
import { roundOf, partOf } from '../js/fugue.js';

const read = (path) => JSON.parse(readFileSync(new URL('../content/' + path, import.meta.url)));
const all = readdirSync(new URL('../content/exercises', import.meta.url)).filter((f) => f.endsWith('.json')).flatMap((f) => {
  const data = read('exercises/' + f);
  if (data.tunes) return data.exercises.map((e) => ({ ...e, notes: data.tunes[e.tune] }));
  if (data[0]?.rounds) return data.flatMap((piece) => piece.rounds.map((_, i) => roundOf(piece, i + 1))); // fugues
  if (data[0]?.parts) return data.flatMap((piece) => piece.parts.map((_, i) => partOf(piece, i + 1)));
  return Array.isArray(data) ? data : [];
});
const drill = (id) => makeDrill(all.find((e) => e.id === id), all);
const texts = read('en/ui.json');

// The bar, counted from 1.
function choose(d, bar) {
  guessBar(d, d.slots ? d.slots.findIndex((s) => s.bar === bar - 1) : bar - 1);
  assert.ok(d.asking, `something is wrong in bar ${bar}`);
}

test('a second reason that is true counts as well, and is asked for', () => {
  const d = drill('trio3-mixed-3');
  choose(d, 6); // a fourth above the lowest voice is a dissonance with it too
  assert.deepEqual(trueReasons(d).sort(), ['trioDissonance', 'trioFourth']);
  assert.equal(guessReason(d, 'trioDissonance'), true);
  assert.deepEqual([d.asking.id, d.said, d.found.length], ['trioFourth', ['trioDissonance'], 0]);
  assert.equal(guessReason(d, 'trioFourth'), true);
  assert.deepEqual([d.asking, d.found.length], [null, 1]);
});

test('the line is only done when the second reason has been named, or given away', () => {
  for (const finish of [(d) => guessReason(d, 'trioAllSame'), showNext]) {
    const d = drill('trio-pupil-2');
    while (d.found.length < d.mistakes.length) {
      const open = d.mistakes.find((m) => !d.found.includes(m));
      guessBar(d, open.bar);
      guessReason(d, open.id);
      if (open.id === 'trioUnison') {
        assert.deepEqual(d.said, ['trioUnison']);
        assert.equal(allFound(d), false);
        finish(d);
        assert.deepEqual(d.also, finish === showNext ? ['trioAllSame'] : []);
        assert.equal(d.asking, null);
      }
    }
    assert.ok(allFound(d));
  }
});

test('two mistakes in the same bar can be named in any order', () => {
  for (const ids of [['trioHidden', 'trioBeats'], ['trioBeats', 'trioHidden']]) {
    const d = drill('trio2-beethoven');
    choose(d, 4);
    for (const id of ids) assert.equal(guessReason(d, id), true);
    assert.equal(d.asking, null);
    assert.deepEqual(d.found.map((m) => m.id), ids);
  }
});

test('the line that passes through a tritone without leaping it says so', () => {
  const d = drill('find-three');
  choose(d, 7);
  assert.deepEqual(trueReasons(d), ['sharpInMelody']);
  assert.equal(guessReason(d, 'tritoneLeap'), false);
  assert.deepEqual(d.near, ['nearTritone', { from: 'C', to: 'F♯', between: ['E'] }]);
  assert.equal(guessReason(d, 'seventhLeap'), false);
  assert.deepEqual(d.near, ['drillNotThat', {}]);
  assert.equal(guessReason(d, 'sharpInMelody'), true);
  assert.equal(d.near, null);
});

test('a leap to the last note can be found in both of its bars', () => {
  for (const bar of [13, 14]) {
    const d = drill('find-three');
    choose(d, bar);
    assert.equal(guessReason(d, 'melodyCloseLeap'), true);
  }
});

test('every line that explains a near miss has its words', () => {
  for (const data of all.filter((e) => e.changes && e.choices)) {
    const d = makeDrill(data, all);
    for (const m of d.mistakes) {
      guessBar(d, m.bar);
      for (const id of data.choices) if (!trueReasons(d).includes(id)) {
        const near = nearMiss(d, id);
        if (near) assert.ok(texts[near[0]], near[0]);
      }
    }
  }
});

test('only reasons that could be true in the bar are offered, and always at least four', () => {
  const first = /^(startAbove|startBelow|(melody|trio|quartet|swap)Start)$/, last = /^(ending|melodyEnd|(trio|quartet)(Minor)?End|imEnd|hEnd)$/;
  const before = /^(close(Held)?(Above|Below)2?|(trio|trio4|quartet|im)Close)$/;
  let asked = 0;
  for (const e of all.filter((e) => e.choices && e.changes)) {
    const d = makeDrill(e, all);
    const barOf = (i) => (d.slots ? d.slots[i].bar : i), end = Math.max(...d.draft.map((_, i) => barOf(i)));
    for (let i = 0; i < d.draft.length; i++) {
      Object.assign(d, { found: [] });
      guessBar(d, i);
      if (!d.asking) continue;
      asked++;
      const here = choicesHere(d), bar = barOf(i), where = `${e.id}, bar ${bar + 1}: ${here}`;
      assert.ok(here.length >= 4, where);
      assert.ok(here.includes(d.asking.id) && trueReasons(d).every((id) => here.includes(id)), where);
      for (const id of here.filter((id) => !trueReasons(d).includes(id))) {
        if (first.test(id)) assert.equal(bar, 0, where);
        if (last.test(id)) assert.equal(bar, end, where);
        if (before.test(id)) assert.equal(bar, end - 1, where);
      }
    }
  }
  assert.ok(asked > 400, String(asked));
});

test('after Fux Fig. 21, bar 6 has no reasons about the beginning or the close', () => {
  const d = drill('mixed-2');
  choose(d, 6);
  assert.ok(d.choices.includes('startBelow') && d.choices.includes('closeBelow'));
  assert.ok(!choicesHere(d).some((id) => /^(start|close)/.test(id)));
});
