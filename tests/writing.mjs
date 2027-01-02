// Reads, writes, listens and repairs in a real browser, as someone who takes the course.
// First `npm install` and `node tools/build.mjs alpha`, then:
//
//     node tests/writing.mjs
//
// It uses Chrome, or another browser: see which-browser.mjs. SHOTS=folder keeps pictures of the screens,
// and ONLY=phone runs just the steps with that in their name.

import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHONE, cutOff, engine, openBrowser } from './which-browser.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const BASE = '/counterpunctually/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const site = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).slice(BASE.length) || 'index.html';
  const file = [path, path + '.html', join(path, 'index.html')].find((name) => statSync(join(DIST, name), { throwIfNoEntry: false })?.isFile());
  response.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[extname(file ?? '404.html')] ?? 'text/plain' }).end(readFileSync(join(DIST, file ?? '404.html')));
});
await new Promise((done) => site.listen(0, '127.0.0.1', done));
const home = `http://127.0.0.1:${site.address().port}${BASE}`;
const read = (name) => JSON.parse(readFileSync(new URL(`../content/exercises/${name}.json`, import.meta.url)));
const fux = read('species1-fux').find((e) => e.id === 'fux-d-above');
const trio = read('trio-fux').find((e) => e.id === 'trio-d-upper');
const midi = (name) => ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[name[0]] + (name.includes('#') ? 1 : 0) + 12 * (Number(name.at(-1)) + 1);

const COMPUTER = { viewport: { width: 1280, height: 800 } };
const browser = await openBrowser();
console.log(engine, browser.version());
const problems = [];
let page;
async function open(options) {
  await page?.context().close();
  const context = await browser.newContext(options);
  // The checks walk the whole course, so they choose the full path.
  await context.addInitScript(() => { try { if (!localStorage.getItem('cc.path')) localStorage.setItem('cc.path', '"full"'); } catch {} });
  context.on('weberror', (e) => { if (!cutOff(e.error().message)) problems.push(`${e.error().stack || e.error()} (${e.page()?.url()})`); });
  // Listens to what the app really plays: the loudest moment in the last 0.7 seconds of the file that the player is in.
  await context.addInitScript(() => {
    window.strikes = []; // every note that is given to the mixer
    const files = new Map(), { createObjectURL } = URL, { play } = HTMLMediaElement.prototype;
    const RealBlob = window.Blob;
    window.Blob = class extends RealBlob {
      constructor(parts, options) { super(parts, options); if (options?.type === 'audio/wav') this.sound = new Int16Array(parts[0].buffer, 44); }
    };
    const Real = window.OfflineAudioContext;
    window.OfflineAudioContext = class extends Real {
      createBufferSource() {
        const node = super.createBufferSource(), start = node.start.bind(node);
        node.start = (when, from) => { // without a time it is all of it, already mixed
          if (when !== undefined) window.strikes.push({ when, sample: node.buffer.length });
          start(when, from);
        };
        return node;
      }
    };
    URL.createObjectURL = (file) => {
      const url = createObjectURL.call(URL, file);
      if (file.sound) files.set(url, file.sound);
      return url;
    };
    HTMLMediaElement.prototype.play = function () { window.speaker = this; return play.call(this); };
    window.soundNow = () => files.get(window.speaker.src);
    window.loudest = () => {
      const { speaker } = window, sound = speaker && !speaker.paused && files.get(speaker.src);
      if (!sound) return 0;
      const now = speaker.currentTime * 44100;
      return sound.subarray(Math.max(0, now - 30000), now).reduce((most, x) => Math.max(most, Math.abs(x)), 0) / 32767;
    };
  });
  page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !cutOff(m.text())) problems.push('console: ' + m.text()); });
}
async function go(path) {
  await page.goto(home + path);
  await page.waitForFunction(() => document.querySelector('#more .menu button') && document.title);
  await page.evaluate(() => document.fonts.ready);
}
async function shot(name) {
  if (!process.env.SHOTS) return;
  mkdirSync(process.env.SHOTS, { recursive: true });
  await page.screenshot({ path: join(process.env.SHOTS, `${name}-${engine}.png`) });
}
const saved = (id, mode) => page.evaluate(([i, m]) => JSON.parse(localStorage.getItem('cc.lines.' + i))?.[m], [id, mode]);
const text = (selector) => page.textContent(selector);
const key = (name) => page.keyboard.press(name);
// The lower part of a white key, where no black key covers it.
const piano = (name) => page.click(`.key[data-midi="${midi(name)}"]`, { position: { x: 8, y: name.includes('#') ? 20 : 80 } });
const heard = () => page.waitForFunction(() => window.loudest() > 0.01, null, { timeout: 15000 });
// Taps a button that stays pressed, once the page stands still.
const tapWhenStill = async (button) => {
  for (let last = null, now = {}; JSON.stringify(last) !== JSON.stringify(now); last = now, now = await page.locator(button).boundingBox()) await page.waitForTimeout(120);
  await page.tap(button);
  await page.waitForSelector(button + '[aria-pressed=true]');
};
// The number of the bar with the grey background.
const selected = () => page.evaluate(() => {
  const middle = (node) => { const r = node.getBoundingClientRect(); return r.left + r.width / 2; };
  const at = middle(document.querySelector('.selected-bar'));
  const numbers = [...document.querySelectorAll('.bar-number')];
  return 1 + numbers.map((n) => Math.abs(middle(n) - at)).reduce((best, x, i, all) => (x < all[best] ? i : best), 0);
});
const failed = [];
async function step(name, run) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  try {
    await run();
    assert.deepEqual(problems.splice(0), []);
    console.log('✓ ' + name);
  } catch (error) {
    problems.length = 0;
    failed.push(name);
    console.log(`✗ ${name}\n${error.stack}`);
    await shot('failed-' + name.replace(/\W+/g, '-')).catch(() => {});
  }
}

try {
  await open(COMPUTER);
  await step('guided: a green note is written by a click, and sounds', async () => {
    await go('first-species/fux-d-above');
    await shot('guided');
    const hint = await page.locator('.ghost.hint:not(.ledger)').first().boundingBox();
    const [x, y] = [hint.x + hint.width / 2, hint.y + hint.height / 2];
    await page.mouse.move(x, y);
    await page.waitForSelector('#tip:not([hidden])');
    await page.mouse.click(x, y);
    assert.ok((await saved('fux-d-above', 'guided'))[0], 'the note is written');
    await heard();
    assert.equal(await selected(), 1, 'it waits for Next');
    await key('Enter');
    assert.equal(await selected(), 2);
  });

  await step('guided: an allowed note says what the notes after it make of it', async () => {
    const [tune] = read('melody').exercises.filter((e) => e.id === 'shape-3');
    const row = read('melody').tunes[tune.tune].map((name, i) => (tune.blank.includes(i + 1) && i !== 8 ? null : i === 8 ? 'G3' : name));
    await page.evaluate((line) => localStorage.setItem('cc.lines.shape-3', JSON.stringify({ guided: line })), row);
    await go('exercise.html?id=shape-3');
    await key('ArrowRight');
    const strip = await page.locator('.bar-number').nth(9).boundingBox();
    await page.mouse.click(strip.x + strip.width / 2, strip.y + 100);
    if (await page.isEnabled('#delete')) await key('Backspace');
    assert.equal(await selected(), 10);
    assert.ok(await page.locator('.ghost.look').count() && await page.locator('.key.look').count(), 'some notes are yellow');
    await page.locator('.key.look[data-midi="60"]').waitFor(); // G C D: the fourth goes on
    await shot('later-notes-hints');
    await piano('C4');
    assert.match(await text('#panel .mark.weak'), /Bars 9 to 11: Leap of a fourth not turned back/);
    let note, top; // once the page has stopped scrolling
    do { top = note?.y; await page.waitForTimeout(300); note = await page.locator('.selected-bar').boundingBox(); } while (note.y !== top);
    for (let y = note.y; y < note.y + note.height && !/^C:.*\nBars 9 to 11: Leap of a fourth/.test(await text('#tip')); y += 2) await page.mouse.move(note.x + note.width / 2, y);
    assert.match(await text('#tip'), /^C: up a perfect fourth\nBars 9 to 11: Leap of a fourth/);
    await shot('later-notes-tip');
    await go('first-species/fux-d-above');
    assert.equal(await selected(), 2);
  });

  await step('guided: a wrong note is explained and does not stay', async () => {
    await key('b'); // against F
    await page.waitForSelector('#panel .mark.mistake');
    assert.ok(await page.isDisabled('#next'));
    await key('ArrowRight');
    assert.equal((await saved('fux-d-above', 'guided'))[1], null);
  });

  await step('letters, arrows, delete and undo', async () => {
    await page.click('[data-mode=practice]');
    await key('a');
    assert.equal(await selected(), 2);
    await key('ArrowLeft');
    await key('ArrowUp');
    assert.equal((await saved('fux-d-above', 'practice'))[0], 'B4');
    await key('-');
    assert.equal((await saved('fux-d-above', 'practice'))[0], 'Bb4');
    await key('Control+z');
    assert.equal((await saved('fux-d-above', 'practice'))[0], 'B4');
    await key('ArrowLeft');
    await key('Backspace');
    assert.equal((await saved('fux-d-above', 'practice'))[0], null);
    await page.click('#undo');
    assert.equal((await saved('fux-d-above', 'practice'))[0], 'B4');
    await page.click('#clear');
    assert.ok((await saved('fux-d-above', 'practice')).every((n) => n === null));
  });

  await step('the whole line on the piano, and Check', async () => {
    for (const name of fux.answer) await piano(name);
    assert.deepEqual(await saved('fux-d-above', 'practice'), fux.answer);
    await page.click('#check');
    await page.waitForSelector('#panel h2.good');
    assert.equal(await page.evaluate(() => localStorage.getItem('cc.done.fux-d-above')), 'true');
    await shot('checked');
  });

  await step('a finished exercise still offers Fux’s answer when you come back', async () => {
    await go('about');
    await go('first-species/fux-d-above');
    await page.click('[data-mode=practice]');
    assert.ok(await page.isVisible('[data-view=fux]'));
    await page.click('[data-view=fux]');
    assert.equal(await page.getAttribute('[data-view=fux]', 'aria-pressed'), 'true');
    assert.ok(await page.isDisabled('#clear'), 'Fux’s line is there to read, not to write');
    await shot('finished-again');
    await page.click('[data-view=mine]');
    assert.deepEqual(await saved('fux-d-above', 'practice'), fux.answer);
  });

  await step('playing: the bar moves on, and Space pauses it and goes on', async () => {
    await page.fill('#bpm', '160');
    await page.click('#play');
    const at = () => page.locator('.playing-bar').getAttribute('x');
    const first = await at();
    await heard();
    await page.waitForFunction((x) => { const bar = document.querySelector('.playing-bar'); return bar && bar.getAttribute('x') !== x; }, first);
    await key(' '); // pause: the mark stays where it is
    const held = await at();
    await page.waitForTimeout(900);
    assert.equal(await at(), held);
    await key(' ');
    await page.waitForSelector('#play[aria-label=Pause]');
    assert.equal(await at(), held, 'it goes on from there');
    await page.click('#stop');
    assert.equal(await page.locator('.playing-bar').count(), 0);
  });

  await step('every instrument sounds', async () => {
    for (const name of ['organ', 'harpsichord', 'recorder', 'piano']) {
      await page.waitForFunction(() => window.loudest() < 0.005);
      await page.selectOption('#sound', name);
      await heard();
    }
  });

  // Another sound while something plays: the rest of the notes come from other samples, and the music goes on where it was.
  const changesSound = async (list, name) => {
    const at = async () => Number(await page.locator('.playing-bar').getAttribute('x'));
    await page.waitForFunction(() => window.strikes.length > 0 && !window.speaker.paused && window.speaker.duration > 1 && window.speaker.currentTime > 0); // not the file from before, which is stopped
    const before = await at();
    const count = await page.evaluate(() => window.strikes.length);
    const rest = () => page.evaluate(() => window.speaker.duration - window.speaker.currentTime), toGo = await rest();
    const file = await page.evaluate(() => window.speaker.src);
    await list.selectOption(name);
    await page.waitForFunction((n) => window.strikes.length > n, count);
    const { old, now } = await page.evaluate((n) => ({ old: window.strikes.slice(0, n), now: window.strikes.slice(n) }), count);
    assert.ok(old.length > 2);
    assert.deepEqual(now.map((s) => s.when), old.map((s) => s.when), 'each note keeps its moment');
    assert.ok(!now.some((s) => old.some((o) => o.sample === s.sample)), 'the samples are those of the other instrument');
    await page.waitForFunction((file) => window.speaker.src !== file && window.speaker.currentTime > 0, file);
    assert.ok(await rest() < toGo && await rest() > toGo - 3, 'the music goes on where it was');
    assert.ok(await at() >= before, 'the music does not go back');
    await page.waitForFunction(() => window.loudest() > 0.01);
    await page.waitForFunction((name) => JSON.parse(localStorage.getItem('cc.settings')).sound === name, name);
  };
  await step('another sound while the exercise plays', async () => {
    await page.fill('#bpm', '100');
    await page.evaluate(() => (window.strikes = []));
    await page.click('#play');
    await changesSound(page.locator('#sound'), 'organ');
    await shot('sound-beside-speed');
    await page.click('#play');
    // A sound that can't be loaded: the one before it stays.
    await go('first-species/fux-d-above');
    await page.evaluate(() => {
      const real = window.fetch;
      window.fetch = (path, ...rest) => (String(path).includes('sounds/recorder') ? Promise.reject(new TypeError('no connection')) : real(path, ...rest));
    });
    await page.selectOption('#sound', 'recorder');
    await page.waitForFunction(() => document.querySelector('#notice').textContent);
    assert.equal(await page.inputValue('#sound'), 'organ');
    await page.selectOption('#sound', 'piano');
    await heard();
  });

  await step('a menu opens with the keyboard and closes with a click elsewhere', async () => {
    await page.focus('#more summary');
    await key('Enter');
    assert.ok(await page.isVisible('#more .menu'));
    await page.click('#title');
    assert.ok(!(await page.isVisible('#more .menu')));
    const here = page.url();
    await page.click('#help');
    await page.waitForSelector('#text #notes li');
    assert.match(page.url(), /how-it-works#notes$/);
    await shot('help');
    await page.click('#text .back');
    await page.waitForURL(here);
    await page.waitForSelector('#score svg');
  });

  await step('fifth species: notes of different lengths', async () => {
    await go('fifth-species/fux5-d-above');
    if (await page.isVisible('[data-mode=practice]')) await page.click('[data-mode=practice]');
    await key('a');
    await key('4');
    for (const letter of 'agfe') await key(letter);
    const line = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cc.lines.fux5-d-above'))).find((l) => l.some(Boolean)));
    assert.ok(line.filter(Boolean).length >= 5, JSON.stringify(line));
    await shot('fifth-species');
  });

  await step('a line is saved as a score and as a MIDI file', async () => {
    const save = async (kind) => {
      await page.click('#options summary');
      const [download] = await Promise.all([page.waitForEvent('download'), page.click(`[data-save=${kind}]`)]);
      return [download.suggestedFilename(), readFileSync(await download.path())];
    };
    await page.click('#options summary');
    await shot('save-as');
    await page.keyboard.press('Escape');
    const [scoreName, score] = await save('score');
    assert.equal(scoreName, 'fifth-species-fux5-d-above.musicxml');
    assert.match(String(score), /<part-name>Your line<\/part-name>.*\n.*<part-name>Cantus firmus</);
    assert.equal(String(score).match(/<measure /g).length, 2 * 11);
    const [midiName, file] = await save('midi');
    assert.equal(midiName, 'fifth-species-fux5-d-above.mid');
    assert.equal(file.subarray(0, 4).toString(), 'MThd');
    assert.equal(file[11], 3, 'the tempo and two voices');
    // The speed on the screen counts quarter notes, and both files have the same.
    const shown = Number(/\d+/.exec(await text('#bpm-text'))[0]), at = file.indexOf(Buffer.from([255, 81, 3])) + 3;
    assert.equal(shown, 2 * Number(await page.inputValue('#bpm')));
    assert.equal(Math.round(60e6 / file.readUIntBE(at, 3)), shown);
    assert.ok(String(score).includes(`<beat-unit>quarter</beat-unit><per-minute>${shown}</per-minute>`));
    // The same pitch twice in a bar: two notes, or one when they are tied. With a dot and a rest.
    await go('fifth-species/fux5-e-above');
    await page.click('[data-mode=practice]');
    await key('2');
    await key('b');
    for (const name of ['4', '.', 'c', '8', 'c', '4', '0']) await key(name);
    const pieces = async () => {
      const bar = String((await save('score'))[1]).split('<measure ')[2];
      return bar.split('<note>').slice(1).map((n) => [/<step>(.)/.exec(n)?.[1] ?? 'r', /<type>(\w+)/.exec(n)?.[1], n.includes('<dot/>') && 'dot', n.includes('type="start"') && 'tie'].filter(Boolean).join(' '));
    };
    const strikes = async () => { // how often a note begins in the first track with notes
      const file = (await save('midi'))[1], begin = file.indexOf('MTrk', file.indexOf('MTrk') + 4);
      return file.subarray(begin, file.indexOf('MTrk', begin + 4)).filter((b, i, all) => b === 72 && all[i + 1] === 80).length;
    };
    assert.deepEqual(await pieces(), ['C quarter dot', 'C eighth', 'r quarter', 'r quarter']);
    const apart = await strikes();
    await key('ArrowLeft');
    await key('ArrowLeft');
    await page.click('#tie');
    await shot('save-tied');
    assert.deepEqual(await pieces(), ['C quarter dot tie', 'C eighth', 'r quarter', 'r quarter']);
    assert.equal(await strikes(), apart - 1, 'held on, it sounds once');
    await go('first-species/fux-e-above');
    assert.ok(await page.isDisabled('[data-save=midi]'), 'nothing to save yet');
  });

  await step('three voices: both lines of Fux on the piano, and Check', async () => {
    await go('three-voices-first-species/d-upper');
    await page.click('[data-mode=practice]');
    for (const voice of trio.write) for (const name of trio.voices[voice]) await piano(name);
    assert.deepEqual(await saved('trio-d-upper', 'practice'), trio.write.flatMap((voice) => trio.voices[voice]));
    await page.click('#check');
    await page.waitForSelector('#panel h2.good');
    await page.click('#voices [data-voice=middle]');
    await page.click('#play');
    await page.waitForSelector('.playing-bar');
    await heard();
    await key(' ');
    await shot('three-voices');
  });

  // Every length from every place of a bar, over the notes that are there. phone: with taps in place of keys.
  const everyLength = async (path, phone) => {
    const press = async (button, name) => (phone ? page.tap(button) : key(name));
    await go(path);
    await page.evaluate(() => localStorage.clear());
    await go(path);
    await page.click('[data-mode=practice]');
    if (phone) {
      const [end, row] = await page.evaluate(() => [Math.max(...[...document.querySelectorAll('.edit button')].map((b) => b.getBoundingClientRect().right)), new Set([...document.querySelectorAll('.edit #lengths button, .edit #undo')].map((b) => Math.round(b.getBoundingClientRect().top / 20))).size]);
      assert.ok(end <= 390 && row === 1, `${path}: the buttons end at ${end}, on ${row} rows`);
      const second = await page.evaluate(() => ['#fold', '#to-before', '#to-after', '#check'].map((b) => Math.round(document.querySelector(b).getBoundingClientRect().top)));
      assert.equal(new Set(second).size, 1, `${path}: the arrows stand in one row with the piano button and Check`);
    }
    if (!(await page.isEnabled('#rest'))) await key('v');
    for (let i = 0; i < 60 && !(await page.isEnabled('[data-size="8"]')); i++) await key('ArrowRight');
    const [low, high] = await page.evaluate(() => { const keys = [...document.querySelectorAll('.key:not(.black):not(:disabled)')].map((k) => Number(k.dataset.midi)); return [keys[2], keys[4]]; });
    const play = (number) => page.click(`.key[data-midi="${number}"]`, { position: { x: 8, y: 80 } });
    const stored = () => page.evaluate(() => { const all = JSON.parse(localStorage.getItem('cc.lines.' + JSON.parse(localStorage.getItem('cc.last')))) ?? {}; return { names: all.practice ?? [], cuts: all.cuts?.practice ?? '' }; });
    await press('[data-size="1"]', '8');
    await press('#rest', '0');
    await press('#undo', 'Control+z');
    const before = (await stored()).names;
    for (let k = 0; k < 8; k++) await play(low);
    const full = await stored(), from = full.names.findIndex((n, i) => n !== before[i]), name = full.names[from];
    assert.deepEqual(full.names.slice(from, from + 8), Array(8).fill(name), path + ': eight eighth notes');
    await key('ArrowLeft');
    let done = 0;
    for (let at = 7; at >= 0; at--) {
      if (at < 7) await key('ArrowLeft');
      await press('#delete', 'Delete');
      for (const [size, dot] of [[8], [4, true], [4], [2, true], [2], [1]]) {
        const cells = dot ? size * 1.5 : size, button = `[data-size="${size}"]`;
        if (cells > 8 - at) {
          if (!dot) assert.ok(await page.isDisabled(button), `${path}: ${size} does not fit at ${at}`);
          continue;
        }
        for (const rest of [false, true]) {
          if (await page.getAttribute(button, 'aria-pressed') !== 'true') await press(button, String(8 / size));
          if (dot) await press('#dot', '.');
          if (rest) await press('#rest', '0');
          else await play(high);
          const { names } = await stored(), say = `${path}: ${rest ? 'a rest' : 'a note'} of ${cells} at ${at}`;
          const wrote = names.slice(from + at, from + at + cells);
          assert.ok(wrote.every((n) => n === (rest ? 'r' : wrote[0]) && n !== name && n), `${say}: ${names.slice(from, from + 8)}`);
          assert.deepEqual([names.slice(0, from + at), names.slice(from + at + cells)], [full.names.slice(0, from + at), full.names.slice(from + at + cells)], say + ', and nothing else');
          await press('#undo', 'Control+z');
          done++;
        }
      }
      await press('#undo', 'Control+z'); // the eighth note is back
    }
    assert.equal(done, 60);
    assert.equal((await stored()).names.join(), full.names.join());
    // And after opening it again there are still eight notes of one pitch, not one long one.
    const heads = () => page.locator('#score svg g.note').count(), count = await heads();
    await go(path);
    await page.click('[data-mode=practice]');
    assert.equal(await heads(), count);
  };
  const FREE = ['fifth-species/fux5-d-above', 'swapping-voices/fux-d-above', 'three-voices-fifth-species/d-upper', 'four-voices-fifth-species/one-d-second-first', 'imitation/fux-fifth'];
  await step('every length of note and rest from every place, with the keys', async () => {
    for (const path of FREE) await everyLength(path, false);
  });

  await step('the explanation of every bar, with other lengths than in the answer', async () => {
    await go('three-voices-fifth-species/albrechtsberger-e-middle');
    await page.click('[data-mode=practice]');
    const { upper, lower } = read('trio-masters').find((e) => e.id === 'trio5-albrechtsberger-e-middle').voices;
    const last = upper.slice(-3), halves = [...Array(2 * lower.length - 6).fill('B4'), last[0], last[0], last[0], last[1]];
    // Whole notes up to the close, which is held as in the answer, so there are fewer notes than there. A line is kept as eighths.
    const line = [...halves.flatMap((name) => Array(4).fill(name)), last[2], ...lower];
    await page.evaluate((practice) => localStorage.setItem('cc.lines.trio5-albrechtsberger-e-middle', JSON.stringify({ practice })), line);
    await go('three-voices-fifth-species/albrechtsberger-e-middle');
    await page.click('[data-mode=practice]');
    for (let i = 0; i < 50; i++) await key('ArrowRight');
    for (let i = 0; i < 50; i++) await key('ArrowLeft');
    assert.ok((await text('#panel')).length > 20);
  });

  await step('practice with a line that begins after a rest', async () => {
    for (const name of ['one-d-first-third', 'one-d-second-first']) {
      await go('four-voices-second-species/' + name);
      await page.click('[data-mode=guided]');
      await page.locator('#piano .key.allowed').first().click();
      assert.ok((await saved('quartet2-' + name, 'guided')).some(Boolean), name);
    }
  });

  await step('the dot and the tie', async () => {
    await go('fifth-species/fux5-d-above');
    await page.evaluate(() => localStorage.clear());
    await go('fifth-species/fux5-d-above');
    await page.click('[data-mode=practice]');
    const ties = () => page.locator('#score .tie').count();
    for (const name of ['2', 'a', 'a', '4', '.', 'g', '8', 'f']) await key(name); // a half held over the bar line, a dotted quarter and an eighth
    assert.equal(await ties(), 1);
    await shot('dot-and-tie');
    await key('ArrowLeft');
    await key('ArrowLeft');
    await key('ArrowLeft');
    assert.equal(await page.getAttribute('#tie', 'aria-pressed'), 'true');
    await key('t');
    assert.equal(await ties(), 0);
    await go('fifth-species/fux5-d-above');
    await page.click('[data-mode=practice]');
    assert.equal(await ties(), 0, 'still played again');
    assert.deepEqual((await saved('fux5-d-above', 'practice')).slice(4, 16), ['A4', 'A4', 'A4', 'A4', 'A4', 'A4', 'A4', 'A4', 'G4', 'G4', 'G4', 'F4']);
  });

  await step('imitation: the voice that follows, with a rest, and Check', async () => {
    await go('imitation/fux-fifth');
    await shot('imitation-guided');
    await page.click('[data-mode=practice]');
    // The rest at the beginning is given.
    for (const [length, ...names] of [[2, 'D4', 'A4'], [4, 'G4', 'F#4'], [1, 'G4'], [0], [2, 'B4', 'E4', 'A4', 'D4', 'G4', 'G4', 'F#4', 'G4']]) {
      if (!length) { await key('2'); await key('0'); continue; } // a rest is as long as the note would be
      await key(String(length));
      for (const name of names) await piano(name);
    }
    await shot('imitation');
    await page.click('#check');
    await page.waitForSelector('#panel h2.good');
    assert.match(await text('#panel'), /a fifth above/);
    await shot('imitation-checked');
    await page.click('#voices [data-voice=lower]');
    await page.click('#play');
    await page.waitForSelector('.playing-bar');
    await heard();
    await key(' ');
  });

  await step('imitation: find the mistake, and put it back', async () => {
    await go('imitation/mistake-1');
    await shot('imitation-drill');
    for (let i = 0; i < 12 && !(await page.isVisible('.reasons button')); i++) { await key('Enter'); if (!(await page.isVisible('.reasons button'))) await key('ArrowRight'); }
    await page.click('.reasons button:has-text("leaves the melody")');
    await page.waitForSelector('#piano');
    await key('d'); // as in Fux
    await page.click('#revert');
    await page.click('#check');
    await page.waitForSelector('#panel .bad');
    await shot('imitation-repair');
  });

  await step('fugue: answer a theme, and hear where it comes in', async () => {
    await go('fugues-in-two-voices/theme-fux-d');
    assert.match(await text('#mode-help'), /You answer it in the lower voice/);
    await page.click('[data-mode=practice]');
    await key('1');
    for (const name of ['A3', 'C4', 'B3', 'A3']) await piano(name);
    await page.click('#check');
    await page.waitForSelector('#panel h2.good');
    assert.match(await text('#panel'), /upper voice from bar 1 and the lower voice from bar 5/);
    await shot('fugue-answer');
  });

  await step('fugue: a mistake of Beethoven, with the correction of his teacher', async () => {
    await go('fugues-in-two-voices/by-beethoven-1');
    assert.match(await text('body'), /corrected by Albrechtsberger/);
    for (let i = 0; i < 20 && !(await page.isVisible('.reasons button')); i++) { await key('Enter'); if (!(await page.isVisible('.reasons button'))) await key('ArrowRight'); }
    await page.click('.reasons button:has-text("in place of a semitone")');
    await page.waitForSelector('#piano');
    assert.match(await text('#panel'), /answered by E flat/);
    await shot('fugue-beethoven');
  });

  await step('fugue in three voices: bring in the third one', async () => {
    await go('fugues-in-three-voices/fux-g-1');
    assert.match(await text('#mode-help'), /You write the upper voice, which comes in with it in bar 8/);
    assert.deepEqual(await page.locator('#voices button').allTextContents(), ['All', 'Upper', 'Middle', 'Lower']);
    await page.click('[data-mode=practice]');
    for (const [length, ...names] of [[1, 'D5'], [2, 'B4', 'E5'], [1, 'C5'], [2, 'B4', 'C5', 'D5', 'E5'], [4, 'E5', 'D5'], [2, 'C5'], [1, 'C5']]) {
      await key(String(length));
      for (const name of names) await piano(name);
    }
    await shot('fugue-three');
    await page.click('#check');
    await page.waitForSelector('#panel h2.good');
    assert.match(await text('#panel'), /the lower voice from bar 4 and the upper voice from bar 8/);
  });

  await step('fugues in three and four voices: find what is wrong', async () => {
    for (const [address, reasons, says] of [['three-voices/by-beethoven', ['without the theme', 'Parallel fifths'], /after the rest in the upper voice the theme should follow/], ['four-voices/mistake-1', ['wrong step or leap'], /takes another step or leap/]]) {
      await go('fugues-in-' + address);
      for (let i = 0; i < 80 && !(await page.isVisible('.reasons button')); i++) { await key('Enter'); if (!(await page.isVisible('.reasons button'))) await key('ArrowRight'); }
      for (const reason of reasons) await page.click(`.reasons button:has-text("${reason}")`);
      await page.waitForFunction((source) => new RegExp(source).test(document.querySelector('#panel').textContent), says.source);
      await shot('fugue-' + address.replace('/', '-'));
    }
  });

  await step('swapping the voices: a third stave that follows, with a sound of its own', async () => {
    await go('swapping-voices/by-albrechtsberger-c-above');
    assert.equal((await page.locator('#score .voice-name').allTextContents()).join(' '), 'Your line Cantus firmus Swapped');
    assert.match(await text('#mode-help'), /both sides.*second or third beat/);
    await page.click('[data-mode=practice]');
    const drawn = () => page.locator('#score [class~=given]').count();
    const before = await drawn();
    for (const [length, ...names] of [[4, 'C5', 'B4', 'C5', 'A4'], [8, 'B4', 'C5'], [2, 'D5'], [4, 'D5', 'G4'], [2, 'C5', 'C5', 'B4', 'C5']]) {
      await key(String(length));
      for (const name of names) await piano(name);
    }
    await shot('swap');
    assert.equal(await drawn() - before, 13);
    await page.click('#check');
    await page.waitForSelector('#panel h2.good');
    // All, and each staff by itself: the buttons have the names of the staves. Then any two can play together.
    assert.deepEqual(await page.locator('#voices button').allTextContents(), ['All', 'Your line', 'Cantus firmus', 'Swapped']);
    const on = () => page.locator('#voices [aria-pressed=true]').allTextContents();
    const pitches = async () => { // how many notes begin, each voice that plays adding its own
      await page.evaluate(() => (window.strikes = []));
      await page.click('#play');
      await page.waitForSelector('.playing-bar');
      await heard();
      await page.click('#stop'); // so that the next one begins at the beginning
      return page.evaluate(() => window.strikes.length);
    };
    assert.deepEqual(await on(), ['Your line', 'Cantus firmus']);
    const withCantus = await pitches();
    await page.click('#voices [data-voice=cantus]');
    const alone = await pitches();
    assert.ok(alone > 0 && alone < withCantus, `${alone} of ${withCantus}`);
    await page.click('#voices [data-voice=swapped]');
    assert.deepEqual(await on(), ['Your line', 'Swapped']);
    assert.equal(await pitches(), 2 * alone);
    await page.click('#voices [data-voice=own]');
    await page.click('#voices [data-voice=cantus]');
    assert.deepEqual(await on(), ['Cantus firmus', 'Swapped']);
    assert.equal(await pitches(), withCantus);
    await page.click('#voices [data-voice=both]');
    assert.deepEqual(await on(), ['All', 'Your line', 'Cantus firmus', 'Swapped']);
    assert.equal(await pitches(), withCantus + alone);
    await shot('swap-voices');
    await go('swapping-voices/by-albrechtsberger-c-above'); // the line is still there, although it comes in after a quarter rest
    await page.click('[data-mode=practice]');
    assert.equal(await drawn() - before, 13);
  });

  await step('spot the mistake', async () => {
    await go('first-species/pupil-2'); // the mistake is in bar 7
    const names = async () => (await page.locator('#score .voice-name').allTextContents()).join(' ');
    assert.equal(await names(), 'Cantus firmus Joseph');
    for (let i = 0; i < 6; i++) await key('ArrowRight');
    await key('Enter');
    await page.waitForSelector('.reasons button');
    for (let i = 0; i < 4 && await page.locator('.reasons button:not(:disabled)').count(); i++) await page.locator('.reasons button:not(:disabled)').first().click();
    await page.waitForSelector('#tools:not([hidden])');
    assert.ok(!(await page.isVisible('#revert')));
    await key('c');
    assert.equal(await names(), 'Cantus firmus Your line');
    await page.click('#revert'); // back to the line with the mistake
    assert.ok(!(await page.isVisible('#revert')));
    await page.click('#undo');
    assert.ok(await page.isVisible('#revert'));
    await page.click('#check');
    await page.waitForSelector('#panel h2.good');
    await shot('drill');
    // Next stays where it is while you look at the other versions.
    for (const [view, whose] of [['draft', 'Joseph'], ['fux', 'Fux'], ['mine', 'Your line']]) {
      await page.click(`[data-view=${view}]`);
      assert.equal(await names(), 'Cantus firmus ' + whose);
      assert.ok(await page.isVisible('.transport #ahead a.main'), 'Next is there in the view ' + view);
    }
  });

  await step('a finished drill keeps your repair and the teacher’s line', async () => {
    const names = async () => (await page.locator('#score .voice-name').allTextContents()).join(' ');
    const repair = await saved('pupil-2', 'drill');
    assert.ok(repair, 'the repair is stored');
    await go('first-species/pupil-2');
    await page.waitForSelector('#panel h2.good');
    assert.equal(await names(), 'Cantus firmus Your line');
    await shot('drill-again-opened');
    await page.click('[data-view=fux]');
    assert.equal(await names(), 'Cantus firmus Fux');
    await page.click('[data-view=mine]');
    await page.click('#panel button:has-text("Do it again")');
    assert.ok(!(await page.isVisible('#views')), 'nothing to compare while you look for the mistake');
    assert.equal(await page.textContent('#check'), 'It\u2019s here'.replace('\u2019', "'"));
    await go('first-species/pupil-2'); // left halfway: the earlier repair is still there
    assert.deepEqual(await saved('pupil-2', 'drill'), repair);
    await page.waitForSelector('#panel h2.good');
    // Finished before repairs were kept: there is only the line with the mistake and the teacher's.
    await page.evaluate(() => localStorage.removeItem('cc.lines.pupil-2'));
    await go('first-species/pupil-2');
    assert.equal(await names(), 'Cantus firmus Joseph');
    assert.ok(!(await page.isVisible('[data-view=mine]')));
    await shot('drill-again-before');
    await page.click('[data-view=fux]');
    assert.equal(await names(), 'Cantus firmus Fux');
    await page.click('[data-view=draft]');
    await page.click('#panel button:has-text("Do it again")');
    assert.equal(await names(), 'Cantus firmus Joseph');
    assert.ok(!(await page.isVisible('#views')));
  });

  await step('a reason that comes close is explained, and a second one that is true is asked for', async () => {
    await go('exercise.html?exercise=find-three');
    for (let i = 0; i < 6; i++) await key('ArrowRight');
    await key('Enter');
    await page.click('.reasons button:has-text("leaps a tritone")');
    assert.match(await page.locator('#panel p.bad').innerText(), /C to F♯ is a tritone.*E comes in between/);
    await go('exercise.html?exercise=trio-pupil-2');
    const unison = page.locator('.reasons button', { hasText: 'Two voices sing the same note' }), choosing = page.locator('#panel h2:has-text("Bar 9")');
    for (let i = 0; i < 8; i++) await key('ArrowRight');
    await key('Enter');
    await choosing.waitFor();
    await unison.click();
    await page.waitForSelector('.reasons button.right:disabled');
    await page.locator('.reasons button:not(:disabled)', { hasText: /clash|fourth|chord/ }).first().click(); // a wrong one
    await page.click('#panel button:has-text("Show me")');
    await page.waitForSelector('#panel:has-text("Also true in bar 9")');
  });

  await step('in the middle of a line no reason about its beginning or its close is offered', async () => {
    await go('first-species/mixed-2');
    for (let i = 0; i < 5; i++) await key('ArrowRight');
    await key('Enter');
    await page.waitForSelector('.reasons button');
    assert.equal(await page.locator('.reasons button').count(), 4);
    assert.doesNotMatch(await page.locator('.reasons').innerText(), /begin|end/);
    assert.equal(await page.locator('#panel').evaluate((panel) => [...panel.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).length), 0); // no stray text
  });

  await step('only the mistake of the chosen bar is marked in the list', async () => {
    await go('first-species/mixed-2');
    for (let i = 0; i < 40 && !(await page.locator('#piano').isVisible()); i++) {
      if (await page.locator('.reasons button').count()) await page.locator('.reasons button:not(:disabled)').first().click();
      else if (await page.locator('#panel button:has-text("Show me")').count()) await page.click('#panel button:has-text("Show me")');
      else await page.click('#check');
    }
    assert.equal(await page.locator('#panel .mark').count(), 3);
    assert.equal(await page.locator('#panel .mark.here').count(), 1);
  });

  await step('a faulty line by Albrechtsberger: find one, see the list, choose a bar, correct it', async () => {
    await go('first-species/albrechtsberger');
    await page.locator('.example a.button').first().click();
    await page.waitForSelector('#panel button:has-text("Show all mistakes")');
    await key('ArrowRight'); // the unison in bar 2
    await key('Enter');
    await page.click('.reasons button:has-text("unison")');
    await page.waitForSelector('#panel .row');
    assert.equal(await page.locator('#panel .row').count(), 1);
    await page.click('#panel button:has-text("Show all mistakes")');
    await page.waitForSelector('body.listing');
    assert.equal(await page.locator('#panel .row').count(), 6);
    const bars = async () => (await page.locator('#panel .row.here .where').allTextContents()).join();
    assert.equal(await bars(), 'Bar 1');
    for (let i = 0; i < 8; i++) await key('ArrowRight');
    assert.equal(await bars(), 'Bar 7–11');
    await page.locator('#panel .row').last().click();
    assert.equal(await selected(), 13);
    await shot('list');
    await page.click('.transport #check'); // Correct the line
    await page.waitForSelector('#piano');
    await key('b');
    await page.click('#check');
    await page.waitForSelector('#panel .bad');
    assert.ok(!(await page.locator('#panel .row .where').allTextContents()).includes('Bar 13'), 'the mistake in bar 13 is gone');
    // The better line of third species has a note less, and begins after a rest.
    await go('third-species/albrechtsberger-below');
    await page.click('#panel button:has-text("Show all mistakes")');
    await page.click('.transport #check'); // Correct the line
    await page.click('#check');
    await page.click('[data-view=fux]');
    await page.waitForSelector('#panel h2:has-text("Bar 1")');
  });

  await step('a quiz by keyboard', async () => {
    await go('first-species/consonance-2');
    for (let i = 0; i < 3; i++) {
      await key('1');
      await page.waitForSelector('.reasons button:disabled');
      await key('Enter');
      await page.waitForSelector('.reasons button:not(:disabled)');
    }
    await shot('quiz');
  });

  await step('questions by ear: listen, miss one, and go on until all are right', async () => {
    for (const [place, count] of [['fourth-species/hear-suspension', 3], ['four-voices-third-species/hear-figure', 4], ['third-species/more-hear-figure', 8]]) {
      await go(place);
      await page.waitForSelector('.listen');
      assert.ok(!(await page.isVisible('.example-score')), 'no notes before the answer');
      assert.ok(!(await page.isVisible('.listening button.stop')), 'nothing to stop yet');
      await page.click('.listen');
      await heard();
      await page.click('.listen'); // pause
      assert.ok(await page.isVisible('.listening button.stop'), 'stop stays after a pause');
      await page.click('.listen'); // on from there
      await page.click('.listening button.stop');
      assert.ok(!(await page.isVisible('.listening button.stop')));
      let missed = 0, asked = 0;
      while (await page.locator('.reasons button').count()) {
        assert.ok(asked++ < 100, 'it ends');
        const buttons = page.locator('.reasons button');
        await buttons.nth(Math.floor(Math.random() * await buttons.count())).click();
        await page.waitForSelector('.example-score svg');
        missed += await page.locator('.reasons .missed').count();
        const said = await page.textContent('.quiz-panel p');
        assert.match(said, /(Fig|p)\. \d+, from bar \d+/);
        assert.ok(!said.includes('undefined'), said);
        await page.click('.quiz-panel > button.main');
      }
      assert.equal(asked, count + missed, 'a question you miss comes back');
      await page.waitForSelector('.quiz-panel .onward a');
    }
  });

  await step('a lesson: examples play, questions answer', async () => {
    await go('cantus-firmus/ideas');
    await page.waitForSelector('.answers button');
    await page.locator('.answers button').first().click();
    await go('cantus-firmus/leaps');
    await page.locator('.example button').first().click();
    await page.waitForSelector('.playing-bar');
    await heard();
    await page.locator('.example button').first().click(); // pause
    // The play button starts at the beginning, the triangle above a chosen bar plays from there. The speed stands beside it.
    await go('cantus-firmus/study');
    const score = page.locator('.example-score').first();
    const box = await score.boundingBox();
    await score.click({ position: { x: box.width / 2, y: box.height / 2 } });
    const chosen = Number(await score.locator('.selected-bar').getAttribute('x'));
    assert.ok(chosen > 100);
    const playing = async () => Number(await score.locator('.playing-bar').getAttribute('x'));
    await page.locator('.example button').first().click();
    assert.ok(await playing() < chosen);
    await page.locator('.example button').first().click(); // pause
    await score.locator('.play-here').click();
    assert.equal(await playing(), chosen);
    const slider = page.locator('.example .tempo input').first();
    await slider.focus();
    await key('End');
    assert.deepEqual(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cc.settings')).speeds)), [320]);
    await page.waitForSelector('.playing-bar'); // it goes on
    await page.locator('.example button').first().click(); // pause
    await page.fill('.example .tempo input >> nth=0', '80');
    await page.evaluate(() => (window.strikes = []));
    await page.locator('.example button').first().click();
    await changesSound(page.locator('.example select.sound').first(), 'harpsichord');
    assert.equal(await page.locator('select.sound').last().inputValue(), 'harpsichord', 'the other examples follow');
    await shot('lesson');
    await page.locator('.example select.sound').first().selectOption('piano');
  });

  await step('any note can be chosen: you hear every voice at that moment, and the triangle plays from there', async () => {
    // Is each of these notes in the sound, and none of the others? An organ has a steady tone to measure.
    const sounds = async (there, gone = []) => {
      await page.waitForFunction(() => window.loudest() > 0.05, null, { timeout: 15000 });
      const strengths = await page.evaluate((notes) => {
        const all = window.soundNow(), part = all.subarray(8820, 8820 + 22050);
        return notes.map((midi) => {
          const turn = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / 44100;
          let re = 0, im = 0;
          part.forEach((x, k) => { const w = x * (1 - Math.cos((2 * Math.PI * k) / part.length)); re += w * Math.cos(turn * k); im += w * Math.sin(turn * k); });
          return Math.hypot(re, im) / part.length / 32767;
        });
      }, [...there, ...gone].map(midi));
      const least = Math.min(...strengths.slice(0, there.length));
      assert.ok(least > 0.005 && strengths.slice(there.length).every((x) => x < least / 4), `${there} without ${gone}: ${strengths.map((x) => x.toFixed(4))}`);
    };
    const clickOn = async (score, number) => { // counted from the top staff down, with the rests
      const { x, y, width, height } = await score.locator('.vf-notehead').nth(number).boundingBox();
      await page.mouse.click(x + width / 2, y + height / 2);
    };
    const x = async (score, name) => Number(await score.locator(name).getAttribute('x'));
    await go('second-species/ideas');
    await page.evaluate(() => localStorage.setItem('cc.settings', JSON.stringify({ sound: 'organ', speeds: { whole: 80, half: 80, quarter: 80, fast: 80, chorale: 40 } })));

    // An example: the lower voice moves on to G while the C above it is held.
    await go('imitation/ideas');
    const example = page.locator('.example-score').first();
    await example.scrollIntoViewIfNeeded();
    await clickOn(example, 21);
    await sounds(['C5', 'G4'], ['A4', 'D5']);
    const chosen = await x(example, '.selected-bar');
    await shot('any-note-example');
    await example.locator('.play-here').click();
    await page.waitForSelector('.playing-bar');
    assert.equal(await x(example, '.playing-bar'), chosen);
    await sounds(['C5', 'G4'], ['A4', 'D5']);
    await key('Space'); // stop
    await key('ArrowLeft');
    assert.ok(await x(example, '.selected-bar') < chosen);
    await sounds(['C5', 'A4'], ['G4', 'D5']);

    // Find the mistakes: you can choose each note, and the answer is still its bar.
    await go('second-species/pupil');
    const score = page.locator('#score');
    await score.locator('svg').waitFor();
    await clickOn(score, 3);
    await sounds(['B4', 'F4'], ['A4', 'D4']);
    const note = await x(score, '.selected-note');
    assert.ok(note > await x(score, '.selected-bar'));
    await score.locator('.play-here').click();
    await page.waitForSelector('.playing-bar');
    assert.equal(await x(score, '.playing-bar'), note);
    await sounds(['B4', 'F4'], ['A4', 'D4']);
    await page.click('#play');
    await page.click('#check');
    assert.match(await text('#panel'), /Bar 2 is fine/);

    // A note in the voice that isn't yours, while yours is still empty.
    await go('imitation/bellermann-third-1');
    await score.locator('svg').waitFor();
    await clickOn(score, 6);
    await sounds(['G3'], ['A3', 'F3']);
    const given = await x(score, '.selected-note');
    await score.locator('.play-here').click();
    await page.waitForSelector('.selected-note', { state: 'detached' });
    await sounds(['G3'], ['A3', 'F3']);
    await page.click('#play');
    assert.equal(await x(score, '.selected-note'), given);
    await page.evaluate(() => localStorage.removeItem('cc.settings'));
  });

  await step('a melody of your own is the cantus firmus in every species, and can be removed and put back', async () => {
    const mine = ['D4', 'E4', 'F4', 'D4', 'G4', 'B4', 'A4', 'F4', 'G4', 'E4', 'D4'], id = 'mine-d4e4f4d4g4b4a4f4g4e4d4';
    await go('second-species/melodies');
    assert.match(await text('#own-melodies'), /Write one/);
    await page.click('#own-melodies a');
    await page.waitForURL(home + 'cantus-firmus/own-1');
    await page.waitForSelector('#score svg');
    await page.click('[data-mode=practice]');
    for (const name of [...mine.slice(0, -2), 'G4', 'D4']) await piano(name); // a leap into the last note
    await page.click('#check');
    assert.equal(await page.locator('#panel button:has-text("Write against this melody")').count(), 0, 'not with a mistake in it');
    await key('ArrowRight'); // the selection stands on the last bar
    for (let bar = await selected(); bar > 10; bar--) await key('ArrowLeft');
    await piano('E4');
    await page.click('#check');
    await shot('mine-finished');
    await page.click('#panel button:has-text("Write against this melody")');
    await page.waitForURL(home + 'first-species/melodies#own-melodies');
    await page.waitForSelector('#own-melodies .example-score svg');
    await shot('mine-list');
    await page.click('#own-melodies a:has-text("Line above")');
    await page.waitForURL(home + 'exercise.html?exercise=' + id + '-above');
    await page.waitForSelector('#score svg');
    assert.equal(await text('#title'), 'Your Dorian melody, line above');
    // Guided mode, from the first note to the last, with the first green note each time.
    await page.click('[data-mode=guided]');
    for (let bar = 0; bar < mine.length; bar++) {
      const green = page.locator('#piano .allowed').first(), black = (await green.getAttribute('class')).includes('black');
      await green.click({ position: { x: 8, y: black ? 20 : 80 } });
      await page.click('#next');
    }
    await page.waitForSelector('#panel h2.good');
    await shot('mine-done');
    assert.match(await text('#panel'), /no teacher’s answer to this melody/);
    await page.click('#ahead a');
    await page.waitForURL(home + 'first-species/melodies#own-melodies');
    assert.match(await page.locator('#own-melodies a:has-text("Line above")').textContent(), /✓/);
    for (const [path, exercise] of [['fifth-species/melodies', `fifth-${id}-above`], ['three-voices-first-species/melodies', `trio-${id}-upper`], ['four-voices-fifth-species/melodies', `quartet5-${id}-first`], ['swapping-voices/melodies', `swap-${id}-above`]]) {
      await go(path);
      await page.locator('#own-melodies .write a').first().click();
      await page.waitForURL(home + 'exercise.html?exercise=' + exercise);
      await page.waitForSelector('#score svg');
      await shot('mine-' + exercise.split('-')[0]);
    }
    await go('second-species/melodies');
    await page.click('#own-melodies button:has-text("Remove")');
    assert.ok(!(await page.isVisible('#own-melodies .example')));
    await page.click('#own-melodies button:has-text("Put it back")');
    await go('second-species/melodies');
    await page.click('#own-melodies button:has-text("Remove")');
    await go('second-species/melodies');
    assert.match(await text('#own-melodies'), /Write one/);
    // A close that no line can have: C, E, D.
    await page.evaluate(() => { localStorage.setItem('cc.melody.d4f4e4d4g4f4a4g4c4e4d4', 'true'); });
    await go('first-species/melodies');
    assert.match(await text('#own-melodies'), /needs C♯, and your melody has C/);
    assert.equal(await page.locator('#own-melodies .write a').count(), 0);
    await shot('mine-no-close');
  });

  await step('a piece that you write freely: it grows, and you say where it ends', async () => {
    const staff = async (bar, voice) => {
      for (let k = 0; k < 60 && !new RegExp(`Bar ${bar}, ${voice}`).test(await text('#panel h2')); k++) await key('ArrowRight');
    };
    await go('first-species/own-test');
    await page.evaluate(() => Object.keys(localStorage).filter((k) => /^cc\.(work|lines|melody)\./.test(k)).forEach((k) => localStorage.removeItem(k)));
    await go('first-species/own-test');
    await page.click('.ways button:has-text("Against")');
    assert.match(await text('#lesson'), /haven’t written a cantus firmus yet/);
    await page.click('.ways button:has-text("Freely")');
    await shot('free-begin');
    await page.click('.fields button:visible');
    await page.waitForURL(/piece-p[a-z0-9]+$/);
    await page.waitForSelector('#score svg');
    assert.equal(await text('#title'), 'Your piece in Dorian');
    assert.ok(await page.isDisabled('#end'));
    for (const name of ['A4', 'F4', 'G4', 'A4', 'E4', 'D4']) await piano(name);
    assert.match(await text('#panel h2'), /^\s*Bar 7, upper/);
    await page.click('#end');
    assert.match(await text('#notice'), /Still empty: 1, 2, 3, 4, 5, 6\./);
    assert.match(await text('#panel h2'), /Bar 1, lower/);
    for (const name of ['D4', 'D4', 'E4', 'D4', 'C#4']) await piano(name);
    await page.reload();
    await page.waitForSelector('#score svg');
    await page.click('#end');
    assert.match(await text('#notice'), /Still empty: 6\./);
    await piano('E4');
    await page.click('#end');
    await page.waitForSelector('#panel h2.bad');
    assert.match(await text('#panel'), /Raised note must rise/);
    assert.ok(!(await page.isVisible('#end')));
    await page.click('#go-on');
    assert.ok(await page.isVisible('#end'));
    await staff(6, 'lower');
    await piano('D4');
    await page.click('#end');
    await page.waitForSelector('#panel h2.good');
    await shot('free-done');
    assert.equal(await page.evaluate(() => localStorage.getItem('cc.done.species1-own-test')), 'true');
    await page.click('#panel a:has-text("Your work")');
    await page.waitForSelector('.work .example-score svg');
    assert.equal(await page.inputValue('.work-name'), 'Your piece in Dorian');
    await shot('free-work');
    await page.click('.work a:has-text("Continue editing")');
    await page.waitForSelector('#score svg');
    assert.ok(await page.isVisible('#go-on'), 'it is still ended');
  });

  await step('a free piece in every species and for every number of voices', async () => {
    for (const voices of ['', 'three-voices-', 'four-voices-']) for (const species of ['second', 'third', 'fourth', 'fifth']) {
      await go(`${voices}${species}-species/own`);
      await page.locator('.fields:visible select').nth(1).selectOption({ index: 1 });
      await page.click('.fields button:visible');
      await page.waitForURL(/piece-p[a-z0-9]+$/);
      await page.waitForSelector('#score svg');
      for (let k = 0; k < 7; k++) {
        const green = page.locator('#piano .allowed'), one = green.nth(Math.floor((await green.count()) / 2)), black = (await one.getAttribute('class')).includes('black');
        await one.click({ position: { x: 8, y: black ? 20 : 80 } });
        await page.click('#next');
      }
      await key('v'); // on to the next voice, in the same bar
      const heading = await text('#panel h2');
      await key('ArrowLeft');
      await key('ArrowRight');
      assert.equal(await text('#panel h2'), heading);
      const stored = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('cc.lines.piece-')).flatMap(([, v]) => Object.values(JSON.parse(v)).flatMap((names) => [names].flat().filter((n) => typeof n === 'string'))).join());
      const before = await stored();
      await page.click('#clear');
      await page.click('#undo');
      assert.equal(await stored(), before, voices + species);
    }
  });

  await step('an imitation, a canon and a fugue on empty staves', async () => {
    const start = async (address, choose = () => {}) => {
      await go(address);
      await choose();
      await page.click('.fields button:visible');
      await page.waitForURL(/piece-p[a-z0-9]+$/);
      await page.waitForSelector('#score svg');
    };
    const to = async (heading, arrow = 'ArrowRight') => {
      for (let k = 0; k < 40 && !heading.test(await text('#panel h2')); k++) await key(arrow);
      assert.match(await text('#panel h2'), heading);
    };
    await start('imitation/own-test');
    assert.equal(await text('#title'), 'Your imitation in Dorian');
    for (const name of ['A4', 'B4', 'C5', 'A4', 'D5', 'C5']) await piano(name);
    await to(/Bar 2, lower voice, beat 1/);
    await piano('D4');
    await page.click('#end');
    assert.match(await text('#notice'), /Still empty: 2, 3/);
    await page.reload();
    await page.waitForSelector('#score svg');
    await to(/Bar 1, lower/, 'ArrowLeft');
    assert.match(await text('#panel'), /A rest in the lower voice/);
    await start('canon/own', async () => {
      await page.locator('.fields select').nth(2).selectOption({ label: 'Octave' });
      await page.locator('.fields select').nth(3).selectOption({ label: 'Two bars' });
    });
    assert.equal(await text('#title'), 'Your canon in Dorian');
    await page.click('[data-size="8"]');
    await piano('D5');
    await page.click('#next');
    await to(/Bar 3, lower/);
    assert.match(await text('#panel'), /bar 1/);
    await start('fugues-in-four-voices/own');
    assert.equal(await text('#title'), 'Your fugue in Dorian');
    assert.ok((await page.locator('#piano .allowed').count()) > 5);
    await shot('free-fugue');
  });

  await step('a piece from before, on a cantus firmus of its own, from the first note to "Your work"', async () => {
    const cantus = ['D4', 'E4', 'F4', 'G4', 'E4', 'F4', 'E4', 'D4'];
    const download = async (button) => { const [file] = await Promise.all([page.waitForEvent('download'), page.click(button)]); return file.suggestedFilename(); };
    await go('your-work');
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cc.work.')).forEach((k) => localStorage.removeItem(k)));
    // Until 0.67 such a piece began with a new cantus firmus.
    await page.evaluate(() => localStorage.setItem('cc.work.pold', JSON.stringify({ kind: 1, item: 'species1-own', made: 1, final: 'D', bars: 8, position: 'above', cantus: null, line: null })));
    await go('exercise.html?exercise=piece-pold-cantus');
    await page.waitForSelector('#score svg');
    assert.equal(await text('#title'), 'Your cantus firmus, Dorian');
    await page.click('[data-mode=practice]');
    for (const name of [...cantus.slice(0, 5), 'C4', 'E4', 'D4']) await piano(name);
    await page.click('#check');
    assert.match(await text('#panel'), /needs C♯, and your melody has C/);
    assert.equal(await page.locator('#ahead a').count(), 0);
    await key('ArrowRight');
    for (let bar = await selected(); bar > 6; bar--) await key('ArrowLeft');
    await piano('F4');
    await page.click('#check');
    await shot('piece-cantus');
    await page.click('#ahead a:has-text("Second voice")');
    await page.waitForURL(/piece-p[a-z0-9]+$/);
    await page.waitForSelector('#score svg');
    await shot('piece-second');
    await go('your-work');
    assert.match(await text('#lesson'), /Not finished yet/);
    await page.click('.work a:text-is("Continue")');
    await page.waitForSelector('#score svg');
    for (let bar = 0; bar < cantus.length; bar++) {
      const green = page.locator('#piano .allowed').first(), black = (await green.getAttribute('class')).includes('black');
      await green.click({ position: { x: 8, y: black ? 20 : 80 } });
      await page.click('#next');
    }
    await page.waitForSelector('#panel h2.good');
    await shot('piece-done');
    assert.equal(await page.evaluate(() => localStorage.getItem('cc.done.species1-own')), 'true');
    await page.click('#panel a:has-text("Your work")');
    await page.waitForSelector('.work .example-score svg');
    await page.fill('.work-name', 'My first piece');
    await key('Enter');
    assert.equal(await download('.work button:has-text("Score")'), 'my-first-piece.musicxml');
    assert.equal(await download('.work button:has-text("MIDI")'), 'my-first-piece.mid');
    await page.click('.work .playpair button');
    await heard();
    await page.click('.work button:has-text("Remove")');
    assert.ok(!(await page.isVisible('.work-name')));
    await page.click('button:has-text("Put it back")');
    await go('your-work');
    assert.equal(await page.inputValue('.work-name'), 'My first piece');
    await shot('your-work');
    await page.click('.work a:has-text("Continue editing")');
    await page.waitForSelector('#score svg');
    assert.equal(await text('#title'), 'My first piece');
  });

  await step('a piece of your own in three voices, on a cantus firmus from before, one voice after the other', async () => {
    const cantus = ['D4', 'E4', 'F4', 'G4', 'F4', 'E4', 'D4'];
    for (const [path, moving, places] of [['three-voices-second-species', 'middle', 19], ['three-voices-fifth-species', 'lower', 0]]) {
      await go(path + '/own');
      await page.evaluate((notes) => {
        Object.keys(localStorage).filter((k) => k.startsWith('cc.work.')).forEach((k) => localStorage.removeItem(k));
        localStorage.setItem('cc.work.before', JSON.stringify({ kind: 'cantus', item: 'own-1', made: 1, finished: 1, final: 'D', bars: 7, cantus: notes }));
      }, cantus);
      await go(path + '/own-test');
      await page.click('.ways button:has-text("Against")');
      await page.waitForSelector('.example button:has-text("Use this one")');
      await go(path + '/own');
      await page.click('.ways button:has-text("Against")');
      const [firmus, other] = [page.locator('.fields:visible select').nth(0), page.locator('.fields:visible select').nth(1)];
      await firmus.selectOption('upper'); // the other one had that voice, so they change places
      assert.equal(await other.inputValue(), 'lower');
      await other.selectOption(moving);
      await page.click('.example button:has-text("Use this one")');
      await page.waitForURL(/piece-p[a-z0-9]+$/);
      await page.waitForSelector('#score svg');
      assert.equal(await text('#title'), 'Your piece in Dorian, cantus firmus in the upper voice');
      const voices = [];
      for (let k = 0; k < 40 && !(await page.isVisible('#panel h2.good')); k++) {
        // In fifth species a half note doesn't fit everywhere, and then the panel says so.
        for (const size of [2, 1, 4]) if (!(await page.locator('#piano .allowed').count())) await page.click(`[data-size='${size}']`);
        const green = page.locator('#piano .allowed'), key = green.nth(Math.floor((await green.count()) / 2)), black = (await key.getAttribute('class')).includes('black');
        await key.click({ position: { x: 8, y: black ? 20 : 80 } });
        voices.push((await text('#panel h2')).match(/upper|middle|lower/)[0]);
        await page.click('#next');
      }
      assert.ok(await page.isVisible('#panel h2.good'), path);
      if (places) assert.equal(voices.length, places);
      assert.equal(voices.filter((v, i) => v !== voices[i - 1]).length, 2, 'one voice after the other: ' + voices);
      if (!places) assert.equal(voices[0], moving);
      await shot('piece-' + path);
      await page.click('#panel a:has-text("Your work")');
      await page.waitForSelector('.work .example-score svg');
      const [file] = await Promise.all([page.waitForEvent('download'), page.click('.work button:has-text("Score")')]);
      const xml = readFileSync(await file.path(), 'utf8');
      assert.deepEqual([...xml.matchAll(/<part-name>(.*?)</g)].map((m) => m[1]), ['Cantus firmus', 'Middle', 'Lower']);
      assert.equal(xml.match(/<measure /g).length, 21);
    }
  });

  await step('the dark theme', async () => {
    await page.click('#theme');
    await go('first-species/fux-d-above');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(23, 24, 28)');
    await shot('dark');
  });

  await open(PHONE);
  await step('phone: everything has its place', async () => {
    for (const path of ['first-species/fux-d-above', 'fifth-species/fux5-d-above', 'three-voices-first-species/d-upper', 'imitation/fux-fifth', 'swapping-voices/fux-d-above', 'cantus-firmus/own-1']) {
      await go(path);
      await shot('phone-' + path.split('/')[1]);
      const { over, header, bar } = await page.evaluate(() => ({
        over: document.documentElement.scrollWidth - innerWidth,
        header: document.querySelector('header').offsetHeight,
        bar: innerHeight - document.querySelector('.input-bar').getBoundingClientRect().bottom,
      }));
      assert.ok(over <= 0, `${path}: ${over} pixels too wide`);
      assert.ok(header < 60, `${path}: the top is ${header} pixels high`);
      assert.ok(Math.abs(bar) < 2, `${path}: the piano is not at the bottom (${bar})`);
    }
  });

  await step('phone: a line that begins later gets its rest, and there is a key for rests', async () => {
    const id = read('swap').find((e) => e.answerBy === 'Albrechtsberger').id;
    await go('swapping-voices/by-albrechtsberger-c-above');
    await page.tap('[data-mode=practice]');
    // What to do, in view above the score as long as nothing is written.
    assert.match(await text('#mode-help'), /both sides/);
    for (const height of [664, 844]) { // in Safari with its bars, and as an installed app
      await page.setViewportSize({ width: 390, height });
      await go('swapping-voices/by-albrechtsberger-c-above');
      const { top, bottom, keys } = await page.evaluate(() => ({ ...document.querySelector('#mode-help').getBoundingClientRect().toJSON(), keys: document.querySelector('.input-bar').getBoundingClientRect().top }));
      assert.ok(top >= 0 && bottom < keys, `${height}: from ${top} to ${bottom}, and the keys begin at ${keys}`);
      await shot('phone-swap-task-' + height);
    }
    await page.setViewportSize(PHONE.viewport);
    await go('swapping-voices/by-albrechtsberger-c-above');
    await tapWhenStill('[data-mode=practice]');
    const begins = async (mode = 'practice', cells = 16) => (await saved(id, mode)).slice(0, cells).map((n) => n ?? '-').join(' ');
    const picture = async () => (await page.locator('#score svg').innerHTML()).replace(/ id="[^"]*"/g, ''), empty = await picture();
    await page.tap('[data-size="4"]'); // that changes nothing yet
    assert.match(await text('#panel h2'), /beat 2/);
    assert.equal(await picture(), empty);
    await piano('C5'); // a half note on the second beat, straight after the quarter rest
    assert.equal(await begins(), '- - C5 C5 C5 C5 - - - - - - - - - -');
    await shot('phone-half-on-two');
    await page.tap('#undo');
    await page.tap('[data-size="4"]');
    await page.tap('#rest'); // and a half rest becomes one rest with the quarter rest
    assert.equal(await begins(), '- - r r r r - - - - - - - - - -');
    await shot('phone-rest-dotted');
    await page.tap('#undo');
    await page.tap('[data-size="2"]');
    await page.tap('#rest');
    await page.tap('[data-size="4"]');
    await piano('C5');
    assert.equal(await begins(), '- - r r C5 C5 C5 C5 - - - - - - - -');
    assert.ok(!(await page.isVisible('#mode-help')));
    await shot('phone-rest-opening');
    // As a line was stored before there were rests.
    await page.evaluate((i) => { const lines = JSON.parse(localStorage.getItem('cc.lines.' + i)); lines.practice[2] = lines.practice[3] = null; localStorage.setItem('cc.lines.' + i, JSON.stringify(lines)); }, id);
    await go('swapping-voices/by-albrechtsberger-c-above');
    await page.tap('[data-mode=practice]');
    await piano('A4');
    await page.tap('#rest');
    assert.equal(await begins(), '- - r r C5 C5 C5 C5 A4 A4 A4 A4 r r r r');
    await key('ArrowLeft');
    assert.match(await text('#panel'), /A rest/);
    await shot('phone-rest');
    await page.setViewportSize({ width: 844, height: 390 });
    await shot('phone-rest-sideways');
    await page.setViewportSize(PHONE.viewport);
    await page.tap('#rest'); // and away again
    assert.equal(await begins(), '- - r r C5 C5 C5 C5 A4 A4 A4 A4 - - - -');
    // The score may still be scrolling into view, and then a tap lands beside the button.
    await tapWhenStill('[data-mode=guided]');
    // The colours are the same for every length, and what is unusual about a half note on the second beat stands in the panel.
    const green = () => page.locator('.key.allowed:not(.look)').evaluateAll((keys) => keys.map((k) => k.dataset.midi).join());
    await page.tap('[data-size="2"]');
    const quarters = await green();
    assert.ok(quarters && !/weak beat/.test(await text('#panel')));
    await page.tap('[data-size="4"]');
    assert.equal(await green(), quarters);
    assert.match(await text('#panel'), /Held from a weak beat/);
    await shot('phone-guided-half-on-two');
    await piano('A4');
    assert.equal(await begins('guided', 8), '- - A4 A4 A4 A4 - -');
    await tapWhenStill('[data-mode=practice]');
    assert.equal(await begins('guided', 8), '- - A4 A4 A4 A4 - -', 'a rhythm that is only worth a remark may stay');
  });

  await step('phone: whole notes, and a rest of every length, in two to four voices', async () => {
    for (const path of ['fifth-species/fux5-d-above', 'swapping-voices/fux-d-above', 'three-voices-fifth-species/d-upper', 'four-voices-fifth-species/one-d-second-first', 'imitation/fux-fifth']) {
      await go(path);
      await page.tap('[data-mode=practice]');
      const silent = () => page.evaluate(() => JSON.parse(localStorage.getItem('cc.lines.' + JSON.parse(localStorage.getItem('cc.last'))))?.practice.filter((n) => n === 'r').length ?? 0);
      const picture = () => page.locator('#score svg').innerHTML();
      // To the first beat of a bar where a whole note fits. With more voices of your own, first to the one with the free rhythm.
      if (!(await page.isEnabled('#rest'))) await key('v');
      for (let i = 0; i < 60 && !(await page.isEnabled('[data-size="8"]')); i++) await key('ArrowRight');
      await page.tap('#rest');
      await page.tap('#undo'); // now the line is stored, with the rests that are given
      for (const size of [1, 2, 4, 8]) {
        const before = await silent(), empty = await picture();
        await page.tap(`[data-size="${size}"]`);
        await page.tap('#rest');
        assert.equal(await silent() - before, size, `${path}: a rest of ${size}`);
        assert.notEqual(await picture(), empty);
        if (/^(fifth|four)/.test(path)) await shot(`phone-rest-${size}-${path.slice(0, 4)}`);
        await page.tap('#undo');
      }
      await page.tap('[data-size="8"]');
      await piano('A4');
      await shot('phone-whole-' + path.split('-')[0].split('/')[0]);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(wide <= 0, `${path}: ${wide} pixels too wide`);
      await page.evaluate(() => localStorage.clear());
    }
  });

  await step('phone: the row with the note lengths fits on a small screen too', async () => {
    for (const width of [320, 360, 375]) for (const path of ['fifth-species/fux5-d-above', 'swapping-voices/by-albrechtsberger-c-above']) {
      await page.setViewportSize({ width, height: 640 });
      await go(path);
      const end = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.edit button')].map((b) => b.getBoundingClientRect().right)));
      assert.ok(end <= width, `${path}: the buttons end at ${end} of ${width}`);
      await shot(`phone-${width}-${path.slice(0, 4)}`);
    }
    await page.setViewportSize(PHONE.viewport);
  });

  await step('phone: every length of note and rest from every place, with taps', async () => {
    for (const path of FREE) await everyLength(path, true);
  });

  // On an iPhone the list of a menu closes, and so does the keyboard, when the field loses the focus.
  const keepsFocus = async (field) => {
    await page.tap(field);
    await page.waitForTimeout(100);
    assert.ok(await page.evaluate((s) => document.activeElement === document.querySelector(s), field), field + ' keeps the focus');
  };
  await step('phone: the list of sounds stays open, upright and sideways', async () => {
    for (const viewport of [PHONE.viewport, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      for (const path of ['first-species/fux-d-above', 'three-voices-first-species/d-upper']) {
        await go(path);
        await page.tap('#options summary');
        await keepsFocus('#sound');
        if (path.startsWith('first')) await shot('phone-sound-' + viewport.width);
        await page.locator('[data-save=midi]').scrollIntoViewIfNeeded();
        const button = await page.locator('[data-save=midi]').boundingBox();
        assert.ok(button.x >= 0 && button.x + button.width <= viewport.width && button.y + button.height <= viewport.height, 'a line can be saved');
        await page.selectOption('#sound', 'organ');
        assert.equal(await page.evaluate(() => document.activeElement === document.body), true, 'afterwards the keys belong to the exercise');
        await page.selectOption('#sound', 'piano');
      }
    }
    await page.setViewportSize(PHONE.viewport);
    await page.waitForTimeout(300); // after a turn the app scrolls to the staves, and a tap before that would miss
  });

  await step('phone: you can type in the windows of an exercise', async () => {
    await page.tap('#more summary');
    await page.tap('#more .menu button:has-text("feedback")');
    await keepsFocus('#dialog textarea');
    await keepsFocus('#dialog input[type=email]');
    await page.tap('#dialog form button');
  });

  await step('phone: a tap on the score only chooses a bar, a tap on the piano writes', async () => {
    await go('first-species/fux-d-above');
    const hint = await page.locator('.ghost.hint:not(.ledger)').first().boundingBox();
    await page.touchscreen.tap(hint.x + hint.width / 2, hint.y + hint.height / 2);
    assert.ok(!(await saved('fux-d-above', 'guided'))?.[0], 'nothing is written');
    await page.locator('.key[data-midi="69"]').tap();
    assert.equal((await saved('fux-d-above', 'guided'))[0], 'A4');
    await heard();
  });

  await step('phone: dragging a note moves it', async () => {
    const box = await page.locator('.selected-bar').boundingBox();
    // The same events that a finger gives.
    await page.evaluate(([x, y]) => {
      const score = document.querySelector('#score');
      score.setPointerCapture = () => {}; // these are not real fingers
      const send = (type, up) => score.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 5, clientX: x, clientY: y - up }));
      send('pointerdown', 0);
      send('pointermove', 26);
      send('pointermove', 36);
      send('pointerup', 36);
    }, [box.x + box.width / 2, box.y + box.height / 2]);
    assert.equal((await saved('fux-d-above', 'guided'))[0], 'D5');
  });

  await step('everything goes through one player, which begins again after the pause key', async () => {
    await open(COMPUTER);
    await page.context().addInitScript(() => { window.AudioContext = window.webkitAudioContext = undefined; }); // nothing is played live
    await go('first-species/fux-d-above');
    await piano('A4');
    await heard();
    const first = await page.evaluateHandle(() => window.speaker);
    await page.evaluate(() => window.speaker.pause());
    await piano('E4');
    await heard();
    assert.ok(await page.evaluate((speaker) => speaker === window.speaker, first));
  });

  await step('Compose: two voices are written, measured, kept and found in Your work', async () => {
    await open(COMPUTER);
    await go('compose');
    const numbers = () => page.$$eval('#score .label.interval', (all) => all.map((n) => n.textContent));
    await page.keyboard.press('4');
    for (const key of ['c', 'd']) await page.keyboard.press(key);
    await page.keyboard.press('v');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('2');
    await page.keyboard.press('a');
    assert.deepEqual(await numbers(), ['m3', 'P4']);
    await page.click('[data-look=two]');
    assert.equal(await page.locator('#score .motion').count(), 1);
    await page.click('#play');
    await page.click('#voice-menu summary');
    await page.click('#remove-voice'); // while it plays
    assert.deepEqual(await numbers(), []);
    await page.click('#undo');
    await page.reload();
    await page.waitForSelector('#score .label.interval');
    assert.deepEqual(await numbers(), ['m3', 'P4']);
    await go('your-work');
    await page.waitForSelector('.work .example-score svg');
  });
} finally {
  await browser.close();
  site.close();
}
assert.deepEqual(failed, []);
console.log('Everything works.');
