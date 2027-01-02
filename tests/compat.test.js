// tests/saved.json is what tests/compat.mjs gives the main site to read, so it has to have every kind of piece.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compare } from './compat.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the example of saved progress has every kind of piece, and is read as it is', async () => {
  const keys = Object.keys(JSON.parse(read('tests/saved.json')).entries);
  const kinds = [...read('js/store.js').matchAll(/kind === '([a-z]+)'/g)].map((m) => m[1]);
  assert.ok(kinds.length >= 8);
  assert.deepEqual(kinds.filter((kind) => !keys.some((key) => key.split('.')[0] === kind)), [], 'add one to tests/saved.json');
  const here = fileURLToPath(new URL('..', import.meta.url));
  await compare(here, here);
});
