// Which speed goes with what. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';

const kept = {};
globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } };
const { groupOf, speedOf, pieceSpeed, bpmOf, unitOf, chooseBpm, keepBpm } = await import('../js/tempo.js');

const bars = (...lengths) => lengths.map((length) => ({ length }));

test('the notes that keep the music moving decide the speed', () => {
  assert.equal(groupOf(bars(1, 1, 1, 1)), 'whole');
  assert.equal(groupOf([{}, {}]), 'whole');
  assert.equal(groupOf(bars(0.5, 0.5, 0.5, 0.5, 1)), 'half');
  assert.equal(groupOf(bars(0.25, 0.25, 0.25, 0.25, 1)), 'quarter');
  assert.equal(groupOf(bars(0.5, 0.25, 0.25, 0.25, 0.25, 0.125, 0.125, 0.5, 0.5, 0.5)), 'quarter', 'a few eighths are decoration');
  assert.equal(groupOf(bars(0.0625, 0.0625, 0.125, 0.25)), 'fast');
  assert.equal(groupOf([]), 'half');
});

test('each group and each real piece keeps its own speed', () => {
  const whole = speedOf('whole'), half = speedOf('half'), piece = pieceSpeed('fugue2-real', { title: 'Fugue', speed: 66 });
  assert.deepEqual([bpmOf(whole), bpmOf(half), bpmOf(piece)], [208, 172, 66]);
  chooseBpm(whole, 240);
  keepBpm(whole);
  chooseBpm(piece, 80);
  keepBpm(piece);
  assert.deepEqual([bpmOf(whole), bpmOf(half), bpmOf(piece)], [240, 172, 80]);
  assert.deepEqual(JSON.parse(kept['cc.settings']).speeds, { whole: 240, 'fugue2-real: Fugue': 80 });
  assert.deepEqual([unitOf(whole), unitOf(piece)], [2, 1]);
});
