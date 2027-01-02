// Can the main site read what the beta saves? They are at one web address and share the progress in the browser.
//
//     node tests/compat.mjs <folder with the beta's code> [folder with the main site's code]
//
// Both folders are checkouts of this repository. .github/workflows/live.yml runs this before it publishes them.
// It reads tests/saved.json of the beta, which has a piece of every kind, with the main site's code.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function compare(beta, main) {
  const of = (folder) => import(pathToFileURL(join(resolve(folder), 'js/store.js')).href);
  const [theirs, ours] = [await of(beta), await of(main)];
  // Neither way round may one be too old for the other.
  assert.equal(ours.FORMAT, theirs.FORMAT, 'the main site and the beta save in different formats: publish them with the same FORMAT');
  const saved = JSON.parse(readFileSync(join(resolve(beta), 'tests/saved.json'), 'utf8'));
  const read = ours.readBackup(JSON.stringify(saved));
  for (const [key, entry] of Object.entries(saved.entries)) assert.deepEqual(read[key], entry, `the main site can't read "${key}" as the beta saves it`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await compare(process.argv[2], process.argv[3] ?? fileURLToPath(new URL('..', import.meta.url)));
  console.log('The main site reads everything the beta saves.');
}
