// The real Safari, on a Mac or in the iPhone simulator. First `node tools/build.mjs beta` and `sudo safaridriver --enable`, then:
//
//     node tests/safari.mjs            Safari on this Mac
//     node tests/safari.mjs iphone     Safari on a simulated iPhone, which comes with Xcode
//
// SHOTS=folder keeps pictures of the screens. The tests in writing.mjs go deeper, but can't use Safari itself.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const phone = process.argv[2] === 'iphone';
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const BASE = '/counterpunctually/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
let online = true;
const site = createServer((request, response) => {
  if (!online) { request.socket.destroy(); return; }
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).slice(BASE.length) || 'index.html';
  const file = [path, path + '.html', join(path, 'index.html')].find((name) => statSync(join(DIST, name), { throwIfNoEntry: false })?.isFile());
  response.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[extname(file ?? '404.html')] ?? 'text/plain' }).end(readFileSync(join(DIST, file ?? '404.html')));
});
await new Promise((done) => site.listen(0, '127.0.0.1', done));
const home = `http://localhost:${site.address().port}${BASE}`;

// Safari is steered over WebDriver: a small web server that comes with it.
const PORT = 4723;
const driver = spawn('safaridriver', ['-p', String(PORT), '--diagnose'], { stdio: 'inherit' });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let session = '';
async function ask(method, path, body) {
  const answer = await fetch(`http://localhost:${PORT}/session${session}${path}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  const { value } = await answer.json();
  if (value?.error) throw new Error(`${path}: ${value.error}: ${value.message}`);
  return value;
}
const run = (code, ...args) => ask('POST', '/execute/sync', { script: `return (${code})(...arguments)`, args });
async function until(code, ...args) {
  for (let i = 0; i < 150; i++) {
    const value = await run(code, ...args).catch(() => null);
    if (value) return value;
    await wait(100);
  }
  throw new Error('Waited in vain for ' + code);
}
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';
const click = async (selector) => {
  const found = await ask('POST', '/element', { using: 'css selector', value: selector });
  await ask('POST', `/element/${found[ELEMENT]}/click`, {});
};
const key = (value) => ask('POST', '/actions', { actions: [{ type: 'key', id: 'keys', actions: [{ type: 'keyDown', value }, { type: 'keyUp', value }] }] });
const ENTER = '\uE007', RIGHT = '\uE014', BACKSPACE = '\uE003';
async function go(path) {
  await ask('POST', '/url', { url: home + path });
  await until(() => document.querySelector('#more .menu button') && document.title);
}
async function shot(name) {
  if (!process.env.SHOTS) return;
  mkdirSync(process.env.SHOTS, { recursive: true });
  writeFileSync(join(process.env.SHOTS, `${name}-${phone ? 'iphone' : 'mac'}.png`), await ask('GET', '/screenshot'), 'base64');
}
const failed = [];
async function step(name, test) {
  try { await test(); console.log('✓ ' + name); } catch (error) {
    failed.push(name);
    console.log(`✗ ${name}\n${error.stack}`);
    await shot('failed-' + name.replace(/\W+/g, '-')).catch(() => {});
  }
}
const PAGES = ['', 'cantus-firmus/ideas', 'cantus-firmus/leaps', 'first-species/consonance-2',
  'first-species/fux-d-above', 'fifth-species/fux5-d-above', 'three-voices-first-species/d-upper', 'cantus-firmus/own-1', 'first-species/pupil-1', 'sources/bellermann-melody', 'install'];
const written = (bar, name) => until((i, n) => { const note = JSON.parse(localStorage.getItem('cc.lines.fux-d-above'))?.guided?.[i] ?? null; return note === n; }, bar, name);
const guided = () => run(() => JSON.parse(localStorage.getItem('cc.lines.fux-d-above'))?.guided ?? []);
const watch = () => run(() => {
  if (window.seen) return;
  window.seen = [];
  for (const type of ['touchstart', 'pointerdown', 'pointerup', 'pointercancel', 'click', 'focusin', 'focusout']) addEventListener(type, (e) => window.seen.push(`${Math.round(performance.now())} ${type} ${e.pointerType ?? ''} ${e.target.id || e.target.className?.baseVal || e.target.className || e.target.tagName}`), true);
});
const seen = async (name) => console.log(`  events, ${name}: ` + (await run(() => window.seen?.splice(0) ?? [])).join(' | '));

try {
  for (let i = 0; ; i++) {
    try { await fetch(`http://localhost:${PORT}/status`); break; } catch (error) { if (i > 120) throw error; await wait(1000); }
  }
  const wanted = phone ? { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceType': 'iPhone' } : { browserName: 'safari' };
  let made;
  for (let tries = 1; !made; tries++) { // Safari can take minutes to start for the first time
    try { made = await ask('POST', '', { capabilities: { alwaysMatch: wanted } }); } catch (error) {
      console.log(`  try ${tries}: ${error.message}`);
      if (tries === 6) throw error;
      await wait(10000);
    }
  }
  session = '/' + made.sessionId;
  console.log(made.capabilities.browserName, made.capabilities.browserVersion, made.capabilities.platformName, made.capabilities['safari:platformVersion'] ?? '');
  if (!phone) await ask('POST', '/window/rect', { width: 1200, height: 850 });

  await step('every page opens and fits', async () => {
    for (const path of PAGES) {
      await go(path);
      await wait(400);
      await shot('page-' + (path.replace(/\W+/g, '-') || 'home'));
      const wide = await run(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(wide <= 0, `${path} is ${wide} pixels too wide`);
    }
  });

  await step('writing on the piano, with the explanation', async () => {
    await go('first-species/fux-d-above');
    await watch();
    await click('.key[data-midi="69"]');
    await wait(3000);
    await seen('piano');
    await written(0, 'A4');
    await click('#next');
    await wait(1000);
    await click('.key[data-midi="71"]'); // B against F
    await until(() => document.querySelector('#panel .mark.mistake'));
    await shot('wrong-note');
    await click('#delete');
    await written(1, null);
  });

  await step('a tap or click on the score', async () => {
    await go('first-species/fux-d-above');
    await watch();
    const [x, y] = await until(() => {
      document.querySelector('.score-card').scrollIntoView();
      const spot = document.querySelector('.ghost.hint:not(.ledger)')?.getBoundingClientRect();
      return spot && [spot.left + spot.width / 2, spot.top + spot.height / 2].map(Math.round);
    });
    await ask('POST', '/actions', { actions: [{ type: 'pointer', id: 'hand', parameters: { pointerType: phone ? 'touch' : 'mouse' }, actions: [
      { type: 'pointerMove', x, y, duration: 0 }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 60 }, { type: 'pointerUp', button: 0 }] }] });
    await wait(3000);
    await seen('score');
    const second = (await guided())[1];
    if (phone) assert.equal(second ?? null, null, 'a finger only chooses the bar');
    else assert.ok(second, 'the mouse writes the note');
  });

  if (!phone) await step('letters and arrows', async () => {
    await go('first-species/fux-d-above');
    await click('#clear');
    await key('a');
    assert.equal((await guided())[0], 'A4');
    await key(ENTER);
    await key(RIGHT);
    await key('c');
    assert.ok((await guided())[2]);
    await key(BACKSPACE);
    assert.equal((await guided())[2], null);
  });

  await step('playing: the sound runs and the bar moves', async () => {
    await run(() => {
      const make = AudioContext.prototype.createDynamicsCompressor;
      AudioContext.prototype.createDynamicsCompressor = function () {
        const node = make.call(this);
        window.ear = this.createAnalyser();
        window.ear.fftSize = 32768;
        node.connect(window.ear);
        return node;
      };
    });
    await watch();
    await click('#play');
    await wait(3000);
    await seen('play');
    await until(() => document.querySelector('.playing-bar'));
    const state = await until(() => window.ear?.context.state);
    const loud = await until(() => { const wave = new Float32Array(32768); window.ear?.getFloatTimeDomainData(wave); return Math.max(...wave.map(Math.abs)) > 0.01; }).catch(() => false);
    console.log(`  sound engine: ${state}, heard: ${loud}`);
    const first = await run(() => document.querySelector('.playing-bar')?.getAttribute('x'));
    await until((x) => document.querySelector('.playing-bar') && document.querySelector('.playing-bar').getAttribute('x') !== x, first);
    await click('#play');
    await until(() => !document.querySelector('.playing-bar'));
    assert.ok(loud);
  });

  await step('the list of sounds keeps the focus', async () => {
    await go('first-species/fux-d-above');
    await watch();
    await click('#options summary');
    await until(() => document.querySelector('#options').open);
    await click('#sound');
    await wait(3000);
    await seen('sounds');
    assert.equal(await run(() => document.activeElement.id), 'sound');
    await go('first-species/fux-d-above');
  });

  await step('the windows and the menu', async () => {
    await click('#more summary');
    await shot('menu');
    await run(() => [...document.querySelectorAll('#more .menu button')].at(-1).click());
    await until(() => document.querySelector('#dialog').open);
    await shot('feedback');
    await click('#dialog form button');
    await until(() => !document.querySelector('#dialog').open);
  });

  await step('the dark theme', async () => {
    const colour = () => run(() => getComputedStyle(document.body).backgroundColor);
    const before = await colour();
    await click('#theme');
    await until((old) => getComputedStyle(document.body).backgroundColor !== old, before);
    await shot('other-theme');
  });

  await step('works without internet after one visit', async () => {
    await go('');
    await until(() => navigator.serviceWorker.controller);
    online = false;
    site.closeAllConnections();
    for (const path of PAGES.filter((p) => !p.startsWith('source'))) await go(path);
    online = true;
  });
} finally {
  online = true;
  if (session) await ask('DELETE', '').catch(() => {});
  driver.kill();
  site.closeAllConnections();
  site.close();
}
assert.deepEqual(failed, []);
console.log('Everything works.');
