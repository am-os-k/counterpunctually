// What has to stay in step before anything goes online. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const version = read('VERSION').trim();

test('the version is the same everywhere, and says what is new', () => {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(read('package.json')).version, version);
  assert.equal(/^## (\S+)/m.exec(read('CHANGELOG.md'))[1], version);
  assert.equal(/<h3[^>]*>([\d.]+)/.exec(read('content/en/whats-new.html'))[1], version);
  // The few words that stand beside the version once it is folded.
  assert.match(read('content/en/whats-new.html'), /<h2>What's new<\/h2>\s*<h3 data-about="[^"]+">/);
});

// content/en/whats-new-main.html is what the main site shows: an entry is added each time something is published there.
test('the main site has its own list of what is new', () => {
  assert.match(read('content/en/whats-new-main.html'), /<h2>What's new<\/h2>\s*<h3 data-about="[^"]+">/);
});

test('ids that people have progress under never disappear, and new ones are listed', async () => {
  const known = JSON.parse(read('content/ids.json'));
  globalThis.fetch = async (path) => new Response(read(path)); // reads the course the way a page does
  const now = (await import('../js/content.js')).inOrder.map((e) => e.id);
  assert.deepEqual(known.filter((id) => !now.includes(id)), [], 'these ids are gone');
  assert.deepEqual(now.filter((id) => !known.includes(id)), [], 'new ids: run "node tools/ids.mjs"');
});

test('every page can be installed and has the menu', () => {
  for (const name of readdirSync(new URL('..', import.meta.url)).filter((n) => n.endsWith('.html') && !['phone.html', 'stats.html'].includes(n))) {
    const page = read(name);
    for (const part of ['rel="manifest"', 'rel="apple-touch-icon"', 'name="theme-color"', 'beforeinstallprompt', "classList.add('ios-app')", 'id="more"']) {
      assert.ok(page.includes(part), `${name} needs ${part}`);
    }
  }
});
