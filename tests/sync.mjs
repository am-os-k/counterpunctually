// Two devices that sync through the function in server/, in a real browser. First `npm install`, then:
//
//     node tests/sync.mjs
//
// It uses Chrome, or the browser that CHROME points to.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';
import { startFakes } from './fake-scaleway.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg' };
let fakes;
const site = createServer((request, response) => {
  const path = new URL(request.url, 'http://x').pathname.slice(1) || 'index.html';
  try {
    let data = readFileSync(new URL('../' + path, import.meta.url));
    if (path === 'js/sync.js') data = String(data).replace(/SERVER = '.*'/, `SERVER = '${fakes.address}'`);
    response.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'text/plain' }).end(data);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => site.listen(0, '127.0.0.1', done));
const home = `http://127.0.0.1:${site.address().port}`;
fakes = await startFakes(home);

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const problems = [];
async function device() {
  const context = await browser.newContext();
  context.on('weberror', (e) => problems.push(e.error().stack));
  const page = await context.newPage();
  await page.goto(home);
  await ready(page);
  return page;
}
const ready = (page) => page.waitForFunction(() => document.querySelector('#more .menu button') && document.title);
const menu = async (page, name) => { await page.click('#more summary'); await page.click(`#more .menu button:has-text("${name}")`); };
const click = (page, name) => page.click(`#dialog-body button:has-text("${name}")`);
const put = (page, entries) => page.evaluate(async (all) => { const { store } = await import('./js/store.js'); for (const [key, value] of Object.entries(all)) store.set(key, value); }, entries);
const get = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem('cc.' + k)), key);
const bothDone = async (page) => (await get(page, 'done.fux-d-above')) && get(page, 'done.own-2');
const arrived = (page, key) => page.waitForFunction((k) => JSON.parse(localStorage.getItem('cc.sync')).sent[k] === JSON.parse(localStorage.getItem('cc.changed'))[k], key, { timeout: 20000 });
const later = (page) => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc.sync')); localStorage.setItem('cc.sync', JSON.stringify({ ...s, at: Date.now() - 3600000 })); });
const until = (page, key, value) => page.waitForFunction(([k, v]) => localStorage.getItem('cc.' + k) === v, [key, JSON.stringify(value)]);
const say = (name) => console.log('✓ ' + name);
const line = (note) => ({ guided: [note, null] });

try {
  const mac = await device();
  await put(mac, { 'done.fux-d-above': true, 'lines.own-1': line('D4'), settings: { bpm: 100 } });
  await menu(mac, 'Sync between');
  await click(mac, 'Make a code');
  const code = await mac.textContent('#dialog p.code');
  assert.match(code, /^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
  const stored = [...fakes.files.entries()].flat().join(' ');
  assert.ok(!stored.includes(code) && !stored.includes(code.replaceAll('-', '')) && !stored.includes('fux'), 'the server can read neither the code nor the progress');
  say('a code is made, and the server cannot read what it keeps');

  const phone = await device();
  await put(phone, { 'done.own-2': true, settings: { bpm: 60 } });
  await menu(phone, 'Sync between');
  await phone.fill('#dialog input.code', code.slice(0, -1) + (code.endsWith('7') ? '8' : '7'));
  await click(phone, 'Connect');
  await phone.waitForSelector('#dialog .bad:has-text("typing mistake")');
  await phone.fill('#dialog input.code', code.toLowerCase());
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
  await mac.reload();
  await until(mac, 'lines.own-1', line('E4'));
  say('changes travel by themselves, after a pause and when a page opens');

  await mac.waitForTimeout(500);
  await put(phone, { 'compositions.1': { from: 'a newer version' }, 'done.own-2': null });
  await arrived(phone, 'compositions.1');
  await later(mac);
  await mac.reload();
  await until(mac, 'compositions.1', { from: 'a newer version' });
  await until(mac, 'done.own-2', null);
  await put(phone, { 'done.own-2': true });
  await arrived(phone, 'done.own-2');
  await later(mac);
  await mac.reload();
  await until(mac, 'done.own-2', true);
  say('pieces from a newer version pass through, and something removed stays away');

  process.env.COMPACT_COUNT = '3';
  const boxOf = () => JSON.parse([...fakes.files.entries()].find(([name]) => name.startsWith('progress/'))[1]);
  assert.ok(boxOf().packages.length > 3);
  await later(mac);
  await mac.reload();
  for (let i = 0; i < 100 && boxOf().packages.length; i++) await mac.waitForTimeout(50);
  assert.ok(boxOf().base && !boxOf().packages.length);
  const third = await device();
  await menu(third, 'Sync between');
  await third.fill('#dialog input.code', code);
  await Promise.all([third.waitForEvent('load'), click(third, 'Connect')]);
  assert.ok(await bothDone(third));
  assert.deepEqual(await get(third, 'compositions.1'), { from: 'a newer version' });
  await third.context().close();
  say('many packages are replaced by one, and a new device still gets everything');

  fakes.files.clear();
  await later(mac);
  await mac.reload();
  for (let i = 0; i < 100 && !fakes.files.size; i++) await mac.waitForTimeout(50);
  assert.equal(boxOf().seq, 1);
  delete process.env.COMPACT_COUNT;
  say('a copy that got lost on the server is made again');

  await mac.waitForTimeout(500); // the page shows the news by opening again
  await ready(mac);
  await menu(mac, 'Sync between');
  await mac.click('#dialog details summary');
  await click(mac, 'Make a new code');
  await mac.waitForFunction((old) => document.querySelector('#dialog p.code').textContent !== old, code);
  await menu(phone, 'Sync between');
  await click(phone, 'Sync now');
  await phone.waitForSelector('#dialog .bad:has-text("no longer works")');
  assert.deepEqual(await get(phone, 'lines.own-1'), line('E4'));
  await phone.click('#dialog details summary');
  await click(phone, 'Stop on this device');
  await phone.fill('#dialog input.code', await mac.textContent('#dialog p.code'));
  await Promise.all([phone.waitForEvent('load'), click(phone, 'Connect')]);
  say('a new code replaces the old one, and nothing is lost');

  await mac.context().setOffline(true);
  await click(mac, 'Sync now');
  await mac.waitForSelector('#dialog .bad:has-text("No connection")');
  await mac.context().setOffline(false);
  await click(mac, 'Sync now');
  await mac.waitForFunction(() => !JSON.parse(localStorage.getItem('cc.sync')).problem);
  await mac.click('#dialog details summary');
  await click(mac, 'Remove the online copy');
  await mac.waitForSelector('#dialog input.code');
  assert.ok([...fakes.files.values()].every((file) => file === '{"gone":true}'));
  assert.ok(await bothDone(mac));
  say('without a connection it waits, and the online copy can be removed');

  await mac.click('#dialog form button');
  await menu(mac, 'feedback');
  await mac.fill('#dialog textarea', 'Lovely');
  await click(mac, 'Send');
  await mac.waitForSelector('#dialog p:has-text("Thank you")');
  assert.ok([...fakes.files.entries()].some(([name, file]) => name.startsWith('feedback/') && JSON.parse(file).message === 'Lovely'));
  say('feedback arrives');
  assert.deepEqual(problems, []);
} finally {
  await browser.close();
  site.close();
  fakes.stop();
}
console.log('Everything works.');
