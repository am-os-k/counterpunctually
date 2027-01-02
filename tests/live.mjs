// The main site and its beta as bunny.net shows them: at the root of a domain and under beta/, each address a folder.
// First `npm install`, `node tools/build.mjs` and `node tools/build.mjs beta`, then:
//
//     node tests/live.mjs
//
// For an address without the "/" at its end, a server either sends the browser on to the one with it, or says that
// there is no such page. The app has to work with both.

import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cutOff, openBrowser } from './which-browser.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const isFile = (path) => Boolean(statSync(join(DIST, path), { throwIfNoEntry: false })?.isFile());

const PAGES = ['', 'cantus-firmus/ideas', 'cantus-firmus/own-1', 'first-species/fux-d-above', 'fifth-species/real', 'sources/bellermann-melody', 'about', 'how-it-works', 'your-work', 'install',
  'beta/', 'beta/cantus-firmus/ideas', 'beta/three-voices-first-species/ideas', 'beta/compose', 'beta/your-work'];
// Addresses that lead somewhere else, and where.
const MOVED = { 'cantus-firmus': '#cantus', 'lesson.html?lesson=cantus-ideas': 'cantus-firmus/ideas' };

// Never longer than this: a test that hangs would use up the time of the whole job, and tests/twice.sh couldn't try again.
setTimeout(() => { console.error('tests/live.mjs took too long'); process.exit(1); }, 4 * 60000).unref();

// Waits until the copy on the device is complete. page.evaluate has no time limit of its own, and when the worker
// fails to install, "ready" never comes. A reload makes the browser try again.
async function copied(page) {
  for (let tries = 1; tries <= 3; tries++) {
    const ready = await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((done) => setTimeout(done, 20000, false))]));
    if (ready) return;
    console.log(`the offline copy isn't ready after try ${tries}`);
    await page.reload();
  }
  assert.fail('the offline copy was never ready');
}

const browser = await openBrowser();
for (const redirects of [true, false]) {
  const server = createServer((request, response) => {
    const { pathname, search } = new URL(request.url, 'http://x');
    const path = decodeURIComponent(pathname).slice(1);
    if (redirects && path && !path.endsWith('/') && !isFile(path) && isFile(join(path, 'index.html'))) {
      return response.writeHead(301, { Location: pathname + '/' + search }).end();
    }
    const file = [!path || path.endsWith('/') ? path + 'index.html' : path].find(isFile);
    response.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[extname(file ?? '404.html')] ?? 'text/plain' }).end(readFileSync(join(DIST, file ?? '404.html')));
  }).listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  const home = `http://127.0.0.1:${server.address().port}/`;

  // Without the server's "/" the first try is a 404, which the console reports.
  const expected = (text) => cutOff(text) || (!redirects && /status of 404|404 \(Not Found\)/.test(text));
  const problems = [];
  let context = await browser.newContext();
  context.on('weberror', (e) => { if (!cutOff(e.error().message)) problems.push(e.error().stack); });
  let page = await context.newPage();
  const listen = () => page.on('console', (m) => { if (m.type() === 'error' && !expected(m.text())) problems.push('console: ' + m.text()); });
  listen();
  // With or without the server's "/", it is the same address.
  const plain = (address) => address.replace(/^(\/[^?#]*[^/?#])\/(?=$|[#?])/, '$1');
  const at = async (address) => {
    try { await page.waitForURL((url) => plain(url.href.slice(home.length - 1)) === plain('/' + address), { timeout: 10000 }); }
    catch { assert.fail(`expected ${address || 'the first page'}, but this is ${page.url()}`); }
  };
  const shows = async (address) => {
    await at(address);
    await page.waitForFunction(() => document.querySelector('#more .menu button') && document.title);
    assert.notEqual(await page.evaluate(() => document.documentElement.dataset.item), 'not-found', address);
  };
  const visit = async (pages) => {
    for (const path of pages) { await page.goto(home + path); await shows(path); }
    for (const [from, to] of Object.entries(MOVED)) { await page.goto(home + from); await shows(to); }
    assert.deepEqual(problems.splice(0), []);
  };

  await visit(PAGES);
  // Its "What's new" is the main site's own list.
  const news = await (await fetch(home + 'content/en/whats-new.html')).text();
  assert.equal(news, readFileSync(new URL('../content/en/whats-new-main.html', import.meta.url), 'utf8'));
  console.log(`✓ pages and moved links, ${redirects ? 'with' : 'without'} the server's "/"`);

  // What is saved in the beta is there on the main site, also pieces of a kind that the main site doesn't offer.
  await page.goto(home + 'beta/');
  await shows('beta/');
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('beta')));
  await page.evaluate(async () => {
    const { store } = await import('/beta/js/store.js');
    store.set('done.cantus-ideas', true);
    store.set('work.p1', { kind: 'trio', item: 'trio1-ideas', made: 1, final: 'D', bars: 6, free: true, moving: 'top', cantus: null, line: null });
    store.set('work.c1', { kind: 'compose', made: 1, signature: 0, voices: [{ clef: 'treble', line: 'C4' }] });
    store.set('last', 'trio1-ideas');
  });
  for (const path of ['', 'your-work', 'cantus-firmus/ideas']) { await page.goto(home + path); await shows(path); }
  await page.goto(home);
  await shows('');
  assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains('beta'))));
  assert.equal(await page.evaluate(async () => (await import('/js/store.js')).store.get('done.cantus-ideas')), true);
  assert.deepEqual(problems.splice(0), []);
  console.log('✓ progress from the beta on the main site');

  await page.goto(home + 'no-such-page');
  await page.waitForFunction(() => document.documentElement.dataset.item === 'not-found');
  problems.length = 0;

  // Then the copy on the device takes over, and everything works without the server. This starts on a clean device:
  // WebKit on Linux can leave the worker "installing" for ever when pages were left quickly while it began.
  await context.close();
  context = await browser.newContext();
  context.on('weberror', (e) => { if (!cutOff(e.error().message)) problems.push(e.error().stack); });
  page = await context.newPage();
  listen();
  await page.goto(home);
  await copied(page);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.goto(home + 'beta/');
  await shows('beta/');
  await copied(page);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith('/beta/sw.js'));
  // Neither has thrown away the copy of the other.
  const names = await page.evaluate(() => caches.keys());
  assert.deepEqual(names.map((name) => name.startsWith('counterpunctually.beta-')).sort(), [false, true], names.join(' '));
  server.closeAllConnections();
  server.close();
  // The pictures of a source text are only kept once they have been looked at, so that page is left out.
  await visit(PAGES.filter((path) => !path.startsWith('sources/')));
  console.log('✓ the same offline');
  await context.close();
}
await browser.close();
