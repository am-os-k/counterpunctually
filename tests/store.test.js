// Backup files, older formats, and combining the work of two devices. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// A stand-in for the browser's storage, filled as version 0.7.0 left it.
const kept = new Map(Object.entries({
  'cc.passed': '["own-1"]', 'cc.last': '"own-1"', 'cc.theme': 'dark', 'cc.changed': '{"passed":500}', 'other.app': '1',
}));
globalThis.localStorage = new Proxy({
  getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k),
}, { ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
const { FORMAT, allEntries, combine, makeBackup, readBackup, restore, store } = await import('../js/store.js');

const line = (name) => ({ guided: [name, null], practice: [null, null], test: [null, null] });
const mine = {
  'done.own-1': { value: true, changed: 200 },
  'done.own-2': { value: null, changed: 300 },
  'lines.own-1': { value: line('D4'), changed: 100 },
  'lines.own-2': { value: line('E4'), changed: 300 },
};
const other = {
  'done.own-2': { value: true, changed: 100 },
  'done.own-3': { value: true, changed: 100 },
  'lines.own-1': { value: line('F#4'), changed: 150 },
  'lines.own-2': { value: line('G4'), changed: 250 },
};

test('what version 0.7.0 stored is brought up to date', () => {
  assert.equal(store.get('done.own-1'), true);
  assert.ok(!kept.has('cc.passed') && kept.get('cc.theme') === 'dark' && kept.get('other.app') === '1');
  assert.equal(allEntries()['done.own-1'].changed, 500);
});

test('of every piece the newest wins, and what was removed stays removed', () => {
  const both = combine(mine, other);
  assert.deepEqual(Object.fromEntries(Object.entries(both).filter(([k]) => k.startsWith('done')).map(([k, e]) => [k, e.value])), { 'done.own-1': true, 'done.own-2': null, 'done.own-3': true });
  assert.equal(both['lines.own-1'].value.guided[0], 'F#4');
  assert.equal(both['lines.own-2'].value.guided[0], 'E4');
});

test('combining in any order, or twice, gives the same work', () => {
  const undated = (entries, letter) => ({ ...entries, 'lines.own-4': { value: line(letter), changed: 0 } });
  const [a, b] = [undated(mine, 'A4'), undated(other, 'B4')];
  assert.deepEqual(combine(a, b), combine(b, a));
  assert.deepEqual(combine(combine(a, b), b), combine(a, b));
});

test('work from another device is added here', () => {
  store.set('lines.own-1', line('C4'));
  const news = restore({ 'done.own-3': { value: true, changed: 5 }, 'lines.own-1': { value: line('D4'), changed: 5 } });
  assert.deepEqual(news, ['done.own-3']);
  assert.equal(store.get('lines.own-1').guided[0], 'C4');
  store.remove('done.own-3');
  assert.deepEqual(restore({ 'done.own-3': { value: true, changed: 5 } }), []);
  assert.equal(store.get('done.own-3', false), false);
});

test('a new change is always the newest, also when a clock was ahead', () => {
  const ahead = Date.now() + 3600e3;
  restore({ 'done.own-5': { value: true, changed: ahead } });
  store.remove('done.own-5');
  assert.ok(allEntries()['done.own-5'].changed > ahead);
});

test('a backup comes back as it was', () => {
  assert.deepEqual(readBackup(JSON.stringify(makeBackup(mine, '1.2.3'))), mine);
});

test('a wrong or newer file is refused', () => {
  const file = makeBackup(mine, '1.2.3');
  for (const text of ['', 'null', '[]', '{}', JSON.stringify({ ...file, app: 'visuallychess' }), JSON.stringify({ ...file, entries: [] }), JSON.stringify({ ...file, format: 0 })]) {
    assert.throws(() => readBackup(text), { message: 'wrong' });
  }
  assert.throws(() => readBackup(JSON.stringify({ ...file, format: FORMAT + 1 })), { message: 'newer' });
});

test('of the known pieces only what the app writes itself gets in, and unknown ones are kept', () => {
  const entries = {
    'done.own-1': { value: '<b>', changed: 1 },
    'lines.own-1': { value: { guided: ['H9'], practice: ['D4'] }, changed: 1e99 },
    'lines.../x': { value: line('D4'), changed: 1 },
    theme: { value: 'dark', changed: 1 },
    sync: { value: { code: 'x' }, changed: 1 },
    'melody.d4f4e4d4': { value: true, changed: 2 },
    'melody.h4': { value: true, changed: 2 },
    'melody.d4e4d4': { value: '<b>', changed: 2 },
    'compositions.7': { value: { from: 'the future' }, changed: 9 },
  };
  assert.deepEqual(readBackup(JSON.stringify(makeBackup(entries, '1'))), {
    'lines.own-1': { value: { practice: ['D4'] }, changed: 0 },
    'melody.d4f4e4d4': { value: true, changed: 2 },
    'compositions.7': { value: { from: 'the future' }, changed: 9 },
  });
});

// If this fails, the shape of the saved work has changed. Raise FORMAT in js/store.js, add a step to
// UPGRADES and a new file here. Never change an existing file: people have backups like it.
test('files of every format still open, and the newest format is written as in its example', () => {
  const files = readdirSync(new URL('formats/', import.meta.url)).map((name) => readFileSync(new URL('formats/' + name, import.meta.url), 'utf8'));
  assert.equal(files.length, FORMAT, 'every format has an example');
  const newest = JSON.parse(files.find((text) => JSON.parse(text).format === FORMAT)).entries;
  for (const text of files) assert.deepEqual(readBackup(text), newest);
  const kinds = (code) => new Set([...code.matchAll(/store\.set\('([a-z]+)/g)].map((m) => m[1]));
  const written = new Set(['page', 'content', 'exercise/open', 'lesson', 'quizpage', 'mine', 'settings'].flatMap((name) => [...kinds(readFileSync(new URL(`../js/${name}.js`, import.meta.url), 'utf8'))]));
  // A new kind of piece needs no new format, because older versions keep it as it is. Those that came after the example:
  const later = ['melody', 'path', 'real', 'skipped'];
  assert.deepEqual([...written].sort(), [...new Set(Object.keys(newest).map((key) => key.split('.')[0])), ...later].sort(), 'the example has every kind of piece the app writes');
});

test('a line with rests stays whole in a progress file', () => {
  const entries = { 'lines.own-1': { value: { guided: ['r', null, 'D4', 'Bb3'], draft: ['r', 'x'] }, changed: 100 } };
  const back = readBackup(JSON.stringify(makeBackup(entries, '1')));
  assert.deepEqual(back['lines.own-1'].value, { guided: ['r', null, 'D4', 'Bb3'] });
});

test('an older version that leaves out a line with rests does not remove it here', () => {
  const [whole, less] = [{ guided: ['r', 'D4'], draft: [null, null] }, { draft: [null, null] }].map((value) => ({ 'lines.own-1': { value, changed: 100 } }));
  assert.deepEqual(combine(whole, less), whole);
  assert.deepEqual(combine(less, whole), whole);
});
