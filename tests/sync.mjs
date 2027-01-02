// Two devices that sync through the function in server/, in a real browser. First `npm install`, then:
//
//     node tests/sync.mjs
//
// It uses Chrome, or another browser: see which-browser.mjs.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { startFakes } from './fake-scaleway.mjs';
import { cutOff, openBrowser } from './which-browser.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg' };
let fakes;
const site = createServer((request, response) => {
  const path = new URL(request.url, 'http://x').pathname.slice(1) || 'index.html';
  try {
    let data = readFileSync(new URL('../' + path, import.meta.url));
    if (path === 'js/build.js') data = String(data).replace("'dev'", "'test'").replace("CHANNEL = ''", "CHANNEL = 'alpha'");
    if (path === 'js/sync.js') data = String(data).replace(/SERVER = '.*'/, `SERVER = '${fakes.address}'`);
    response.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'text/plain' }).end(data);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => site.listen(0, '127.0.0.1', done));
const home = `http://127.0.0.1:${site.address().port}`;
fakes = await startFakes(home);

const browser = await openBrowser();
// When new work has just come in, the app may be reloading itself. Firefox and WebKit then break off the reload of the test, and the page is loaded again all the same.
const reload = (page) => page.reload().catch((error) => {
  if (!/NS_BINDING_ABORTED|Navigation canceled by policy check|Frame load interrupted/.test(error.message)) throw error;
  return page.waitForLoadState();
});
const problems = [];
async function device() {
  const context = await browser.newContext();
  context.on('weberror', (e) => { if (!cutOff(e.error().message)) problems.push(e.error().stack); });
  const page = await context.newPage();
  await page.goto(home);
  await ready(page);
  return page;
}
const ready = (page) => page.waitForFunction(() => document.querySelector('.foot button') && document.title);
// Syncing has a page of its own, behind the link at the top. Feedback is at the bottom.
const menu = async (page, name) => {
  if (name !== 'Sync between') return page.click(`.foot button:has-text("${name}")`);
  await Promise.all([page.waitForEvent('load'), page.click('#more a')]);
  await page.waitForSelector('#save section h2');
};
const click = (page, name) => page.click(`:is(#save, #dialog-body) button:has-text("${name}")`);
const put = (page, entries) => page.evaluate(async (all) => { const { store } = await import('./js/store.js'); for (const [key, value] of Object.entries(all)) store.set(key, value); }, entries);
const get = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem('cc.' + k)), key);
const bothDone = async (page) => (await get(page, 'done.fux-d-above')) && get(page, 'done.own-2');
const arrived = (page, key) => page.waitForFunction((k) => JSON.parse(localStorage.getItem('cc.sync')).sent[k] === JSON.parse(localStorage.getItem('cc.changed'))[k], key, { timeout: 20000 });
// As if the last sync was an hour ago. A page that has just received something reloads itself, so it can take a second try.
const later = async (page) => {
  const set = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc.sync')); localStorage.setItem('cc.sync', JSON.stringify({ ...s, at: Date.now() - 3600000 })); });
  try { await set(); } catch (error) {
    if (!/context was destroyed/.test(error.message)) throw error;
    await ready(page);
    await set();
  }
};
const until = (page, key, value) => page.waitForFunction(([k, v]) => localStorage.getItem('cc.' + k) === v, [key, JSON.stringify(value)]);
const say = (name) => console.log('✓ ' + name);
const line = (note) => ({ guided: [note, null] });

try {
  const mac = await device();
  await put(mac, { 'done.fux-d-above': true, 'lines.own-1': line('D4'), settings: { bpm: 100 } });
  await menu(mac, 'Sync between');
  await click(mac, 'Make a code');
  const code = await mac.textContent('#save p.code');
  assert.match(code, /^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
  const stored = [...fakes.files.entries()].flat().join(' ');
  assert.ok(!stored.includes(code) && !stored.includes(code.replaceAll('-', '')) && !stored.includes('fux'), 'the server can read neither the code nor the progress');
  say('a code is made, and the server cannot read what it keeps');

  const phone = await device();
  await put(phone, { 'done.own-2': true, settings: { bpm: 60 } });
  await menu(phone, 'Sync between');
  await phone.fill('#save input.code', code.slice(0, -1) + (code.endsWith('7') ? '8' : '7'));
  await click(phone, 'Connect');
  await phone.waitForSelector('#save .bad:has-text("typing mistake")');
  await phone.fill('#save input.code', code.toLowerCase());
  await Promise.all([phone.waitForEvent('load'), click(phone, 'Connect')]);
  await ready(phone);
  assert.ok(await bothDone(phone));
  assert.deepEqual(await get(phone, 'lines.own-1'), line('D4'));
  assert.equal((await get(phone, 'settings')).bpm, 60, 'the speed belongs to the device');
  say('a second device connects, and both keep their work');

  await click(mac, 'Sync now').then(() => mac.waitForEvent('load'));
  await ready(mac);
  assert.ok(await bothDone(mac));
  await put(phone, { 'lines.own-1': line('E4') });
  await until(mac, 'lines.own-1', line('D4'));
  await arrived(phone, 'lines.own-1');
  await later(mac);
  await reload(mac);
  await until(mac, 'lines.own-1', line('E4'));
  say('changes travel by themselves, after a pause and when a page opens');

  await mac.waitForTimeout(500);
  await put(phone, { 'compositions.1': { from: 'a newer version' }, 'done.own-2': null });
  await arrived(phone, 'compositions.1');
  await later(mac);
  await reload(mac);
  await until(mac, 'compositions.1', { from: 'a newer version' });
  await until(mac, 'done.own-2', null);
  await put(phone, { 'done.own-2': true });
  await arrived(phone, 'done.own-2');
  await later(mac);
  await reload(mac);
  await until(mac, 'done.own-2', true);
  say('pieces from a newer version pass through, and something removed stays away');

  process.env.COMPACT_COUNT = '3';
  const boxOf = () => JSON.parse([...fakes.files.entries()].find(([name]) => name.startsWith('progress/'))[1]);
  assert.ok(boxOf().packages.length > 3);
  await later(mac);
  await reload(mac);
  for (let i = 0; i < 100 && boxOf().packages.length; i++) await mac.waitForTimeout(50);
  assert.ok(boxOf().base && !boxOf().packages.length);
  const third = await device();
  await menu(third, 'Sync between');
  await third.fill('#save input.code', code);
  await Promise.all([third.waitForEvent('load'), click(third, 'Connect')]);
  assert.ok(await bothDone(third));
  assert.deepEqual(await get(third, 'compositions.1'), { from: 'a newer version' });
  await third.context().close();
  say('many packages are replaced by one, and a new device still gets everything');

  fakes.files.clear();
  await later(mac);
  await reload(mac);
  for (let i = 0; i < 100 && !fakes.files.size; i++) await mac.waitForTimeout(50);
  assert.equal(boxOf().seq, 1);
  delete process.env.COMPACT_COUNT;
  say('a copy that got lost on the server is made again');

  await mac.waitForTimeout(500); // the page shows the news by opening again
  await ready(mac);
  await menu(mac, 'Sync between');
  await mac.click('#save details summary');
  await click(mac, 'Make a new code');
  await mac.waitForFunction((old) => document.querySelector('#save p.code').textContent !== old, code);
  await menu(phone, 'Sync between');
  await click(phone, 'Sync now');
  await phone.waitForSelector('#save .bad:has-text("no longer works")');
  assert.deepEqual(await get(phone, 'lines.own-1'), line('E4'));
  await phone.click('#save details summary');
  await click(phone, 'Stop on this device');
  await phone.fill('#save input.code', await mac.textContent('#save p.code'));
  await Promise.all([phone.waitForEvent('load'), click(phone, 'Connect')]);
  say('a new code replaces the old one, and nothing is lost');

  await mac.context().setOffline(true);
  await click(mac, 'Sync now');
  await mac.waitForSelector('#save .bad:has-text("No connection")');
  await mac.context().setOffline(false);
  await click(mac, 'Sync now');
  await mac.waitForFunction(() => !JSON.parse(localStorage.getItem('cc.sync')).problem);
  await mac.click('#save details summary');
  await click(mac, 'Remove the online copy');
  await mac.waitForSelector('#save input.code');
  assert.ok([...fakes.files.values()].every((file) => file === '{"gone":true}'));
  assert.ok(await bothDone(mac));
  say('without a connection it waits, and the online copy can be removed');

  await menu(mac, 'feedback');
  await mac.fill('#dialog textarea', 'Lovely');
  await click(mac, 'Send');
  await mac.waitForSelector('#dialog p:has-text("Thank you")');
  assert.ok([...fakes.files.entries()].some(([name, file]) => name.startsWith('feedback/') && JSON.parse(file).message === 'Lovely'));
  say('feedback arrives');

  await mac.click('#dialog form button');
  await menu(mac, 'Sync between');
  await mac.waitForSelector('#save input.code');
  await mac.waitForTimeout(500);
  assert.ok(!(await mac.isVisible('#save summary:has-text("emailed")')), 'not offered while the server cannot email');
  process.env.EMAIL_CODE_KEY = 'k'.repeat(32);
  const byEmail = async (page) => {
    fakes.mails.length = 0;
    await menu(page, 'Sync between');
    await page.click('#save summary:has-text("emailed")');
    await page.fill('#save input[type=email]', 'me@example');
    await click(page, 'Email me my code');
    await page.waitForSelector('#save details .bad:has-text("look right")');
    await page.fill('#save input[type=email]', 'me@example.org');
    await click(page, 'Email me my code');
    await page.waitForSelector('#save details input.code');
    const code = /([0-9A-Z]{4}-){5}[0-9A-Z]{4}/.exec(fakes.mails[0].text)[0];
    await page.fill('#save details input.code', code);
    await Promise.all([page.waitForEvent('load'), page.click('#save details button:has-text("Connect")')]);
    await ready(page);
    return code;
  };
  const mailed = await byEmail(mac);
  assert.equal((await get(mac, 'sync')).code, mailed.replaceAll('-', ''));
  const other = await device();
  assert.equal(await byEmail(other), mailed);
  assert.ok(await bothDone(other), 'the second device gets the work');
  await menu(other, 'Sync between');
  await other.waitForSelector('#save strong:has-text("emailed to you again")');
  say('a code by email connects a first and a second device');

  process.env.COUNTS_KEY = 'numbers';
  const guest = await browser.newContext();
  await guest.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await guest.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Someone' }));
  const visitor = await guest.newPage();
  const counted = () => Object.values(JSON.parse([...fakes.files.entries()].find(([name]) => name.startsWith('counts/'))?.[1] ?? '{}')).length;
  const countFile = () => JSON.parse([...fakes.files.entries()].find(([name]) => name.startsWith('counts/'))[1]);
  await visitor.goto(home + '/lesson.html?lesson=cantus-ideas');
  await ready(visitor);
  await put(visitor, { 'done.cantus-ideas': true });
  for (let i = 0; i < 100 && !counted(); i++) await visitor.waitForTimeout(100);
  await reload(visitor);
  await ready(visitor);
  await visitor.goto(home + '/exercise.html?exercise=own-1');
  await ready(visitor);
  for (let i = 0; i < 100 && !countFile()['alpha.open.own-1']; i++) await visitor.waitForTimeout(100);
  const version = readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim();
  assert.deepEqual(countFile(), Object.fromEntries(['day', 'on.computer', 'version.' + version, 'week', 'month', 'new', 'open.cantus-ideas', 'done.cantus-ideas', 'open.own-1'].map((name) => ['alpha.' + name, 1])));
  say('a visit counts once a day, without saying whose it is');

  await visitor.click('#help');
  await visitor.click('#text label:has-text("Count this device")');
  await visitor.goto(home + '/exercise.html?exercise=own-2');
  await ready(visitor);
  await visitor.waitForTimeout(3500);
  assert.ok(!countFile()['alpha.open.own-2']);
  say('and not at all for who says no');

  await visitor.goto(home + '/stats.html');
  await visitor.fill('#stats input', 'wrong');
  await visitor.click('#stats button');
  await visitor.waitForSelector('#stats .bad:has-text("not the right key")');
  await visitor.fill('#stats input', 'numbers');
  await visitor.click('#stats button');
  await visitor.waitForSelector('#stats .tile strong:text-is("1")');
  assert.match(await visitor.textContent('#stats tr:has-text("(cantus-ideas)")'), /11$/);
  assert.ok(await visitor.isVisible('#stats .letter:has-text("Lovely")'));
  if (process.env.SHOT) await visitor.screenshot({ path: process.env.SHOT, fullPage: true });
  say('the private page shows the numbers and the messages, with the key');
  assert.deepEqual(problems, []);
} finally {
  await browser.close();
  site.close();
  fakes.stop();
}
console.log('Everything works.');
