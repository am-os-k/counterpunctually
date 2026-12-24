// Backup files, and combining the work of two devices. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { combine, FORMAT, makeBackup, readBackup } from '../js/store.js';

const line = (name) => ({ guided: [name, null], practice: [null, null], test: [null, null] });
const mine = {
  passed: { value: ['own-1', 'fux-d-above'], changed: 200 },
  'lines.own-1': { value: line('D4'), changed: 100 },
  'lines.own-2': { value: line('E4'), changed: 300 },
};
const other = {
  passed: { value: ['fux-d-above', 'own-3'], changed: 100 },
  'lines.own-1': { value: line('F#4'), changed: 150 },
  'lines.own-2': { value: line('G4'), changed: 250 },
  'lines.own-3': { value: line('Bb3'), changed: 50 },
};

test('ticks add up, and the newest line wins', () => {
  const both = combine(mine, other);
  assert.deepEqual(both.passed.value, ['own-1', 'fux-d-above', 'own-3']);
  assert.equal(both['lines.own-1'].value.guided[0], 'F#4');
  assert.equal(both['lines.own-2'].value.guided[0], 'E4');
  assert.equal(both['lines.own-3'].value.guided[0], 'Bb3');
});

test('combining in either order, or twice, gives the same work', () => {
  const sorted = (entries) => Object.fromEntries(Object.entries(entries).map(([k, e]) => [k, k === 'passed' ? [...e.value].sort() : e.value]).sort());
  assert.deepEqual(sorted(combine(mine, other)), sorted(combine(other, mine)));
  assert.deepEqual(combine(combine(mine, other), other), combine(mine, other));
});

test('a backup comes back as it was', () => {
  assert.deepEqual(readBackup(JSON.stringify(makeBackup(mine, '1.2.3'))), mine);
});

test('a wrong or newer file is refused', () => {
  const file = makeBackup(mine, '1.2.3');
  for (const text of ['', 'null', '[]', '{}', JSON.stringify({ ...file, app: 'visuallychess' }), JSON.stringify({ ...file, entries: [] })]) {
    assert.throws(() => readBackup(text), { message: 'wrong' });
  }
  assert.throws(() => readBackup(JSON.stringify({ ...file, format: FORMAT + 1 })), { message: 'newer' });
});

test('only what the app writes itself is taken from a file', () => {
  const entries = {
    passed: { value: ['own-1', '<b>', 5], changed: 1e99 },
    'lines.own-1': { value: { guided: ['H9'], practice: ['D4'] }, changed: 1 },
    'lines.../x': { value: line('D4'), changed: 1 },
    theme: { value: 'dark', changed: 1 },
    last: { value: { a: 1 }, changed: 1 },
  };
  const good = readBackup(JSON.stringify(makeBackup(entries, '1')));
  assert.deepEqual(Object.keys(good), ['passed', 'lines.own-1']);
  assert.deepEqual(good.passed.value, ['own-1']);
  assert.ok(good.passed.changed <= Date.now());
  assert.deepEqual(good['lines.own-1'].value, { practice: ['D4'] });
});
