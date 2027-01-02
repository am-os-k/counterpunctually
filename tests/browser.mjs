// Opens the published version (dist/) in a real browser. First `npm install` and `node tools/build.mjs alpha`, then:
//
//     node tests/browser.mjs
//
// It uses Chrome, or another browser: see which-browser.mjs.

import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHONE, cutOff, openBrowser } from './which-browser.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BASE = '/counterpunctually/'; // GitHub Pages puts the app in a folder too
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };

const folder = mkdtempSync(join(tmpdir(), 'cp-'));
cpSync(join(ROOT, 'dist'), folder, { recursive: true });
let asked = [];
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).slice(BASE.length) || 'index.html';
  asked.push(path);
  // Like GitHub Pages: "a/b" is the file a/b.html or a/b/index.html, and anything unknown is 404.html.
  const file = [path, path + '.html', join(path, 'index.html')].find((name) => statSync(join(folder, name), { throwIfNoEntry: false })?.isFile());
  response.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[extname(file ?? '404.html')] ?? 'text/plain' }).end(readFileSync(join(folder, file ?? '404.html')));
}).listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));
const home = `http://127.0.0.1:${server.address().port}${BASE}`;

const browser = await openBrowser();
const problems = [];
async function open(options) {
  const context = await browser.newContext(options);
  // The checks walk the whole course, so they choose the full path. The paths are checked in tests/paths.mjs.
  await context.addInitScript(() => { try { if (!localStorage.getItem('cc.path')) localStorage.setItem('cc.path', '"full"'); } catch {} });
  // "Save and sync" asks the sync server whether it can email a code. Nothing else goes outside.
  const asksServer = (r) => r.method() === 'GET' && r.url().endsWith('.scw.cloud/') && /\/save$/.test(r.frame().url());
  context.on('request', (r) => { if (!r.url().startsWith(home) && !/^(blob|data):/.test(r.url()) && !asksServer(r)) problems.push('outside request: ' + r.url()); });
  context.on('weberror', (e) => { if (!cutOff(e.error().message)) problems.push(e.error().stack); });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !cutOff(m.text())) problems.push('console: ' + m.text()); });
  return { context, page };
}
const ready = (page) => page.waitForFunction(() => document.querySelector('.foot button') && document.title);
const controlled = (page) => page.waitForFunction(() => navigator.serviceWorker.controller);
// Saving and restoring is on the page behind the link at the top. What's new and feedback are at the bottom.
const menu = async (page, name) => {
  if (name !== 'progress') return page.click(`.foot button:has-text("${name}")`);
  await Promise.all([page.waitForEvent('load'), page.click('#more a')]);
  await page.waitForSelector('#save section h2');
};
async function step(name, run) {
  await run();
  assert.deepEqual(problems.splice(0), [], name);
  console.log('✓ ' + name);
}

const PAGES = ['', 'cantus-firmus/ideas', 'cantus-firmus/leaps', 'cantus-firmus/real', 'third-species/real', 'fifth-species/real', 'canon/real', 'three-voices-third-species/real', 'four-voices-first-species/real', 'three-voices-fourth-species/real', 'three-voices-fifth-species/real', 'four-voices-fourth-species/real', 'four-voices-fifth-species/real', 'imitation/real', 'swapping-voices/real', 'swapping-voices/near', 'first-species/more', 'first-species/consonance-2',
  'first-species/fux-d-above', 'cantus-firmus/own-1', 'first-species/own', 'fifth-species/own', 'three-voices-fourth-species/own', 'four-voices-fifth-species/own-test', 'your-work', 'compose', 'first-species/pupil-1', 'imitation/ideas', 'imitation/together', 'imitation/fux-fifth', 'imitation/mistake-1', 'canon/returning', 'canon/bellermann-unison', 'canon/cherubini-join', 'canon/mistake-3', 'fugues-in-two-voices/ideas', 'fugues-in-two-voices/rounds', 'fugues-in-two-voices/fux-g-2', 'fugues-in-two-voices/by-beethoven-1', 'fugues-in-three-voices/ideas', 'fugues-in-three-voices/closes', 'fugues-in-three-voices/fux-d-1', 'fugues-in-three-voices/by-beethoven', 'fugues-in-two-voices/real', 'fugues-in-three-voices/real', 'fugues-in-four-voices/real', 'fugues-in-four-voices/ideas', 'fugues-in-four-voices/full', 'fugues-in-four-voices/fux-f-3', 'swapping-voices/ideas', 'swapping-voices/fifth', 'swapping-voices/fux-d-above', 'swapping-voices/mistake-1', 'figured-bass/ideas', 'figured-bass/chords', 'figured-bass/chorale-248-5', 'figured-bass-sevenths/ideas', 'figured-bass-sevenths/held', 'figured-bass-sevenths/chorale-80-4', 'middle-voices/ideas', 'middle-voices/chords', 'middle-voices/chorale-204-1', 'your-own-bass/ideas', 'your-own-bass/versions', 'your-own-bass/alone-138-1', 'your-own-bass/chorale-37-1', 'four-voices-first-species/d-first', 'figured-bass/mistake-1', 'canon/ideas', 'sources/bellermann-melody', 'install', 'about', 'how-it-works', 'review'];
// Older links, and what they lead to now.
const MOVED = { 'lesson.html?lesson=cantus-ideas': 'cantus-firmus/ideas', 'lesson.html?lesson=cantus-leaps#sixths': 'cantus-firmus/leaps#sixths', 'quiz.html?quiz=consonance-2': 'first-species/consonance-2',
  'exercise.html?exercise=fux2-d-above': 'second-species/fux2-d-above', 'exercise.html?drill=second-1': 'second-species/mistake-1', 'source.html?text=fux-first-species': 'sources/fux-first-species',
  'cantus-firmus': '#cantus', 'first-species/': '#species1' };
const at = (page, address) => page.waitForURL(home + address, { timeout: 10000 });

const REAL = Object.entries(JSON.parse(readFileSync(join(ROOT, 'content/en/lessons.json'))).pages).filter(([, page]) => (page.pieces ?? page.duets)?.some((work) => work.passages?.length)).map(([id]) => id);

try {
  await step('in real music the numbers over the score are the bars that the heading names', async () => {
    const { context, page } = await open({ viewport: { width: 1280, height: 800 } });
    let compared = 0;
    for (const id of REAL) {
      await page.goto(`${home}lesson.html?id=${id}`);
      await page.waitForFunction(() => document.querySelector('.passage') && [...document.querySelectorAll('.passage')].every((one) => one.querySelector('.bar-number')));
      const passages = await page.locator('.passage').evaluateAll((all) => all.map((one) => [one.textContent.match(/Bars (\d+) to (\d+)/)?.slice(1).map(Number), [...one.querySelectorAll('.bar-number')].map((n) => n.textContent).filter((n) => !n.includes('/')).map(Number)]));
      for (const [bars, numbers] of passages) {
        if (!bars) continue; // a piece that is shown once, as a whole
        assert.deepEqual(numbers, Array.from({ length: bars[1] - bars[0] + 1 }, (_, i) => bars[0] + i), `${id}, bars ${bars.join(' to ')}`);
        compared++;
      }
    }
    assert.ok(compared > 30, `only ${compared} passages compared`);
    await context.close();
  });
  for (const [name, options] of [['computer', { viewport: { width: 1280, height: 800 } }], ['phone', PHONE]]) {
    await step(`every page opens, ${name}`, async () => {
      const { context, page } = await open(options);
      for (const path of PAGES) {
        await page.goto(home + path);
        await ready(page).catch((error) => { console.log("STUCK at", path, problems); throw error; });
        const wide = await page.evaluate(() => document.documentElement.scrollWidth) - page.viewportSize().width; // on a phone innerWidth grows along
        assert.ok(wide <= 0, `${path || 'index.html'} is ${wide} pixels too wide`);
      }
      await context.close();
    });
  }

  await step('links on a page, older links and wrong ones lead to the right place', async () => {
    const { context, page } = await open({ serviceWorkers: 'block' });
    await page.goto(home + 'cantus-firmus/ideas');
    await page.waitForSelector('#path a'); // drawn last
    const links = await page.evaluate(() => [...document.links].map((a) => a.href));
    assert.ok(links.includes(home + 'sources/bellermann-melody') && links.includes(home + 'cantus-firmus/even') && links.includes(home + '#cantus'), links.join(' '));
    assert.deepEqual(links.filter((href) => href.startsWith(home) && /\.html/.test(href)), []);
    for (const [from, to] of Object.entries({ ...MOVED, 'cantus-firmus/leaps?from=mail': 'cantus-firmus/leaps?from=mail' })) {
      await page.goto(home + from);
      await at(page, to);
      await ready(page);
      if (to.includes('?')) assert.equal(await page.evaluate(() => document.documentElement.dataset.item), 'cantus-leaps');
    }
    assert.deepEqual(problems.splice(0), []);
    // These come with the status 404, which the browser reports.
    for (const [from, to] of [['cantus-firmus/ideas/', 'cantus-firmus/ideas'], ['fux-d-above', 'first-species/fux-d-above'], ['another/subject/pupil-1', 'first-species/pupil-1']]) {
      await page.goto(home + from);
      await at(page, to);
      await ready(page);
    }
    await page.goto(home + 'cantus-firmus/nothing');
    await page.waitForSelector('#lost a');
    await page.click('#lost a');
    await at(page, '');
    assert.ok(problems.splice(0).every((p) => p.includes('404')));
    await context.close();
  });

  await step('the first page opens where you are, and its top row leaves on the way down', async () => {
    const { context, page } = await open(PHONE);
    await page.goto(home);
    await ready(page);
    assert.ok(!(await page.isVisible('#part-cantus .step')), 'all sections are folded');
    await page.click('#all-sections > summary');
    await page.waitForSelector('#part-cantus[open] .step');
    assert.ok(!(await page.isVisible('#species1 > summary')));
    await page.click('#part-two > summary');
    await page.click('#species1 > summary');
    assert.ok(await page.isVisible('#species1 .step'));
    // A link to a subject opens the way to it.
    await page.goto(home + '#species3');
    await page.waitForSelector('#species3[open] .step');
    const away = () => page.evaluate(() => document.querySelector('header').classList.contains('away'));
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForFunction(() => !document.querySelector('header').classList.contains('away'));
    await page.evaluate(() => scrollTo(0, 400));
    await page.waitForFunction(() => document.querySelector('header').classList.contains('away'));
    await page.evaluate(() => scrollTo(0, 300));
    await page.waitForFunction(() => !document.querySelector('header').classList.contains('away'));
    assert.equal(await away(), false);
    await context.close();
  });

  await step('the path you choose decides what comes next, and a section ends with an offer of more', async () => {
    const { context, page } = await open({ ...PHONE, serviceWorkers: 'block' });
    await page.addInitScript(() => localStorage.getItem('cc.path') === '"full"' && !localStorage.getItem('test.chose') && localStorage.removeItem('cc.path'));
    await page.goto(home);
    await ready(page);
    assert.equal(await page.getAttribute('.choose .choice:nth-of-type(1)', 'aria-pressed'), 'true', 'short is offered');
    await page.evaluate(() => localStorage.setItem('test.chose', '1'));
    await page.click('.choose button.start');
    await at(page, 'cantus-firmus/ideas');
    await page.click('.questions .skip');
    await at(page, 'cantus-firmus/even');
    const finish = (ids) => page.evaluate((list) => list.forEach((id) => localStorage.setItem('cc.done.' + id, 'true')), ids);
    await finish(['cantus-even', 'cantus-home', 'cantus-leaps', 'cantus-shape', 'cantus-rules', 'leaps-1']);
    await page.goto(home);
    await ready(page);
    assert.match(await page.textContent('.now'), /step 4 of 5.*Practice/);
    const buttons = () => page.evaluate(async () => {
      const course = await import(new URL('js/content.js', document.baseURI));
      return course.onward(course.byId('cantus-real')).map((part) => part.textContent);
    });
    // The section shows every step, and All sections only what is on this path.
    assert.equal(await page.locator('.section .step').count(), 6);
    assert.equal(await page.locator('.all-sections a.step', { hasText: 'Further practice' }).count(), 0);
    await finish(['own-1', 'own-5']);
    await page.reload();
    await ready(page);
    assert.ok((await buttons()).includes('Do the rest of this section'));
    // The last of the path asks once what is next.
    const all = await page.evaluate(async () => (await import(new URL('js/content.js', document.baseURI))).path.map((e) => e.id));
    await finish(all);
    await page.reload();
    await page.waitForSelector('#dialog[open]');
    await page.click('#dialog-body button.main');
    await ready(page);
    assert.match(await page.textContent('.path-now'), /Full path/);
    assert.ok(!(await page.isVisible('#dialog[open]')));
    await context.close();
  });

  await step('off the full path you are asked about real music, and can leave it out, skip it and add it again', async () => {
    const { context, page } = await open({ ...PHONE, serviceWorkers: 'block' });
    await page.addInitScript(() => !localStorage.getItem('test.real') && (localStorage.setItem('test.real', '1'), localStorage.setItem('cc.path', '"short"')));
    await page.goto(home + 'cantus-firmus/real');
    await page.waitForSelector('#dialog[open]');
    await page.click('#dialog-body button:has-text("No thanks")');
    await page.click('#dialog-body button:has-text("Go on")');
    await at(page, 'first-species/ideas');
    await page.goto(home);
    await ready(page);
    assert.equal(await page.locator('.section a', { hasText: 'In real music' }).count(), 0);
    await page.click('.path-now button:has-text("Add real music")');
    await ready(page);
    assert.equal(await page.locator('.section a', { hasText: 'In real music' }).count(), 1);
    await page.goto(home + 'cantus-firmus/real');
    await ready(page);
    assert.ok(!(await page.isVisible('#dialog[open]')), 'asked only once');
    await page.click('.skip-page .skip');
    await at(page, 'first-species/ideas');
    assert.equal(await page.evaluate(() => localStorage.getItem('cc.skipped.cantus-real')), 'true');
    await context.close();
  });

  await step('several questions for one score come one at a time, each with its own colours', async () => {
    for (const options of [{ viewport: { width: 1280, height: 800 } }, PHONE]) {
      const { context, page } = await open(options);
      await page.goto(home + 'three-voices-third-species/real');
      await ready(page);
      const passage = page.locator('.passage.several').first();
      const number = () => passage.locator('.question-steps span').textContent();
      const coloured = () => passage.locator('svg .found').count();
      assert.equal(await number(), 'Question 1 of 2');
      assert.equal(await passage.locator('.question').count(), 1);
      await passage.locator('.question button', { hasText: 'Show me' }).click();
      const first = await coloured();
      assert.ok(first);
      await passage.getByRole('button', { name: 'Next question' }).last().click();
      assert.equal(await number(), 'Question 2 of 2');
      assert.equal(await passage.locator('.question').count(), 1);
      assert.equal(await coloured(), 0);
      await passage.getByRole('button', { name: 'Previous question' }).click();
      assert.equal(await coloured(), first);
      await context.close();
    }
  });

  await step('a question says when all is found, keeps its tick, and the last one says that the page is done', async () => {
    for (const options of [{ viewport: { width: 1280, height: 800 } }, PHONE]) {
      const { context, page } = await open(options);
      await page.goto(home + 'fifth-species/real');
      await ready(page);
      const passages = page.locator('.passage');
      const count = await passages.count();
      for (let i = 0; i < count; i++) {
        const passage = passages.nth(i);
        // One tick: after the question, or in the line that says all is found.
        const ticks = () => passage.locator('.question h3 .tick, .question .all-found').count();
        const done = async () => (await ticks()) > 0;
        for (;;) {
          assert.equal(await page.locator('.page-done').count(), 0, 'not done before the last question');
          assert.ok(!(await done()));
          // With the keyboard: every moment from the first on, until all is found.
          const box = passage.locator('.example-score');
          await box.focus();
          for (let k = 0; k < 40; k++) await box.press('ArrowLeft');
          await box.press('Enter');
          for (let k = 0; k < 60 && !(await done()); k++) {
            await box.press('ArrowRight');
            await box.press('Enter');
          }
          assert.equal(await ticks(), 1, `passage ${i + 1}`);
          const next = passage.locator('.question button', { hasText: 'Next question' });
          if (!(await next.count())) break;
          await next.click();
        }
      }
      assert.ok((await page.locator('.all-found', { hasText: 'All 5 found' }).count()) === 1);
      assert.equal(await page.locator('.page-done').count(), 1);
      assert.ok(await page.locator('.page-done a').count());
      await page.reload();
      await ready(page);
      await page.waitForSelector('.question h3 .tick');
      assert.equal(await page.locator('.passage .question h3 .tick').count(), count, 'the ticks are still there');
      assert.equal(await page.locator('.page-done, .all-found').count(), 0);
      await context.close();
    }
  });

  await step("what's new shows the newest version, and closes beside the window", async () => {
    for (const options of [{ viewport: { width: 1280, height: 800 } }, PHONE]) {
      const { context, page } = await open(options);
      await page.goto(home);
      await ready(page);
      await menu(page, "What's new");
      await page.waitForSelector('#dialog[open] details.older');
      assert.equal(await page.locator('#dialog details.version').count(), 3);
      assert.equal(await page.locator('#dialog details[open]').count(), 0);
      assert.equal(await page.locator('#dialog-body > ul').count(), 1);
      await page.click('#dialog details.older > summary');
      await page.evaluate(() => (document.querySelector('#dialog').scrollTop = 1e6));
      const [close, box] = [await page.locator('#dialog form button').boundingBox(), await page.locator('#dialog').boundingBox()];
      assert.ok(close.y >= box.y && close.y + close.height < box.y + 70, 'Close stays at the top');
      await page.mouse.click(box.x + 40, box.y + 200); // inside
      assert.ok(await page.isVisible('#dialog'));
      await page.mouse.click(5, 5);
      await page.waitForSelector('#dialog', { state: 'hidden' });
      await context.close();
    }
  });

  await step('an exercise fits on a phone held sideways', async () => {
    for (const [width, height] of [[844, 390], [844, 320], [667, 325]]) {
      const { context, page } = await open({ ...PHONE, viewport: { width, height } });
      await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); // the installed app on an iPhone
      // The score itself scrolls sideways, to bring the chosen bar to the middle, so its left and right edges may be out of view.
      // The score is drawn again after a change of size, which takes a moment. What is wrong after three seconds stays wrong.
      const visible = async (...parts) => {
        let wrong;
        for (let i = 0; i < 15 && (i === 0 || wrong); i++) {
          await page.waitForTimeout(200);
          wrong = '';
          for (const part of parts) {
            const box = await page.locator(part).boundingBox();
            const where = `${part} at ${width} x ${height}, ${page.url().split('/').slice(-2).join('/')}: ${JSON.stringify(box)}`;
            if (!box) wrong = 'is not there: ' + where;
            else if ((part !== '#score svg' && box.x < 0) || box.y < 12 || box.y + box.height > height + 1) wrong = 'is not in view, under the strip: ' + where;
            else if (part !== '#score svg' && box.x + box.width > width + 1) wrong = 'is too wide: ' + where;
          }
        }
        assert.equal(wrong, '');
      };
      for (const exercise of ['trio-d-lower', 'trio2-d-middle', 'trio3-d-lower', 'trio4-d-upper', 'trio5-d-upper', 'quartet-d-third', 'quartet3-d-fourth-second', 'quartet5-d-first-second', 'imitation-fux-octave', 'fugue2-fux-d-3', 'fugue3-fux-f-3', 'fugue4-fux-f-3', 'swap-fux-d-above', 'swap-by-beethoven-c-below', 'figured-chorale-248-5', 'figured-one-330-1', 'figured2-chorale-80-4', 'middle-chorale-292-3', 'bass-alone-138-1', 'bass-chorale-31-3', 'fux-d-above', 'fux5-d-above', 'own-1']) {
        await page.goto(home + 'exercise.html?exercise=' + exercise);
        await ready(page).catch((error) => { console.log("STUCK at", path, problems); throw error; });
        await page.waitForSelector('#score svg');
        await visible('#show-top', '#play', '#options summary', '#score svg', '#panel', '#fold', '#to-before', '#to-after', '#next', '#piano');
        await page.tap('#fold');
        await visible('#options summary', '#score svg', '#panel', '#fold', '#next');
        assert.ok(!(await page.isVisible('#piano')));
        assert.ok((await page.locator('#play').boundingBox()).width >= 20, `the play button of ${exercise} at ${width} x ${height} is not squeezed`);
        await page.tap('#fold');
      }
      // The speed stands in the row where it fits, and then the row stays a single one.
      await page.goto(home + 'exercise.html?exercise=fux-d-above');
      await ready(page);
      await page.waitForSelector('#score svg');
      await page.waitForTimeout(300);
      const row = await page.evaluate(() => ({ inRow: Boolean(document.querySelector('.transport > .tempo')), height: document.querySelector('.transport').offsetHeight }));
      assert.ok(!row.inRow || row.height < 50, `the row with the speed is ${row.height} high at ${width}`);
      // Looking for a mistake, the button stands beside the score. Upright it stands beside Options.
      await page.goto(home + 'first-species/pupil-2');
      await ready(page);
      await page.waitForSelector('#score svg');
      await visible('#check', '#options summary', '#panel', '.transport > .tempo');
      const [speed, beside] = [await page.locator('.tempo').boundingBox(), await page.locator('#options summary').boundingBox()];
      assert.ok(speed.x + speed.width <= beside.x && Math.abs(speed.y + speed.height / 2 - beside.y - beside.height / 2) < 3, 'the speed stands left of Options');
      await page.setViewportSize({ width: 390, height: 664 });
      await page.waitForTimeout(300);
      const [here, options] = [await page.locator('#check').boundingBox(), await page.locator('#options summary').boundingBox()];
      assert.ok(Math.abs(here.y + here.height / 2 - options.y - options.height / 2) < 3, 'one row with Options');
      assert.ok(!(await page.isVisible('.input-bar')));
      await page.setViewportSize({ width, height });
      await page.goto(home + 'exercise.html?exercise=own-1');
      await ready(page);
      await page.waitForSelector('#score svg');
      // The top of the page comes and goes.
      assert.ok(!(await page.isVisible('#more')));
      await page.tap('#show-top');
      await visible('#more', '#path', '#title', '#show-top');
      await page.tap('#show-top');
      await visible('#score svg');
      // Turning the phone, there and back
      const place = () => page.evaluate(() => ['.tempo', '#clear', '#tools'].map((s) => document.querySelector(s).parentElement.className + document.querySelector(s).parentElement.id));
      const before = await place();
      await page.setViewportSize({ width: 390, height: 664 });
      await page.waitForTimeout(300);
      assert.deepEqual(await place(), ['transport', 'menu', 'edit']);
      const cut = await page.evaluate(() => document.querySelector('.score-card').getBoundingClientRect().bottom - document.querySelector('.input-bar').getBoundingClientRect().top);
      assert.ok(cut <= 0, `the piano covers ${cut} pixels of the score after turning the phone`);
      await page.setViewportSize({ width, height });
      await visible('#score svg', '#panel', '#piano');
      assert.deepEqual(await place(), before);
      await context.close();
    }
  });

  await step('two arrows go to the note before and after on a phone', async () => {
    for (const viewport of [PHONE.viewport, { width: 360, height: 640 }, { width: 844, height: 390 }]) {
      const { context, page } = await open({ ...PHONE, viewport });
      const chosen = () => page.evaluate(() => [document.querySelector('#panel h2').textContent.trim(), localStorage.getItem('cc.lines.' + JSON.parse(localStorage.getItem('cc.last')))]);
      for (const exercise of ['fux-d-above', 'fux2-d-above', 'fux5-d-above', 'trio-d-lower']) {
        await page.goto(home + 'exercise.html?exercise=' + exercise);
        await ready(page).catch((error) => { console.log("STUCK at", path, problems); throw error; });
        await page.waitForSelector('#score svg');
        const wide = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.edit button')].map((b) => b.getBoundingClientRect().right)));
        assert.ok(wide <= viewport.width, `the buttons of ${exercise} end at ${wide} of ${viewport.width}`);
        const before = await chosen();
        await page.tap('#to-after');
        const after = await chosen();
        assert.notEqual(after[0], before[0], exercise + ': the next note');
        assert.equal(after[1], before[1], exercise + ': nothing is written');
        await page.tap('#to-before');
        assert.deepEqual(await chosen(), before, exercise + ': and back');
      }
      // The longest name on the button beside them, when you repair a mistake.
      await page.evaluate(() => { localStorage.clear(); });
      await page.goto(home + 'exercise.html?exercise=fux-d-above');
      await ready(page);
      await page.waitForSelector('#score svg');
      await page.evaluate(() => { document.querySelector('[data-mode=practice]').click(); document.querySelector('#check').textContent = 'Check answer'; });
      const end = await page.evaluate(() => document.querySelector('#check').getBoundingClientRect().right);
      assert.ok(end <= viewport.width - 8, `Check answer ends at ${end} of ${viewport.width}`);
      await context.close();
    }
    const { context, page } = await open({ viewport: { width: 1280, height: 800 } });
    await page.goto(home + 'exercise.html?exercise=fux-d-above');
    await ready(page);
    assert.ok(!(await page.isVisible('#move'))); // a computer has arrow keys
    await context.close();
  });

  await step('pause and stop, also from the triangle above a note, and the look of the alpha', async () => {
    const { context, page } = await open(PHONE);
    await page.goto(home + 'first-species/fux-d-above');
    await ready(page);
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains('alpha')));
    for (const key of ['a', 'Enter', 'a', 'Enter', 'ArrowLeft']) await page.keyboard.press(key);
    await page.waitForTimeout(300);
    // Safari gives a click to whatever holds the pointer, so the score must not take hold of a finger on the triangle.
    // (A finger is always held by what it touches, the triangle here. That is fine.)
    await page.evaluate(() => { window.held = 0; document.querySelector('#score').addEventListener('gotpointercapture', (e) => (window.held += e.target.id === 'score')); });
    await page.locator('#score .play-here').tap();
    await page.waitForSelector('#stop:visible');
    assert.equal(await page.evaluate(() => window.held), 0);
    assert.equal(await page.getAttribute('#play', 'aria-label'), 'Pause');
    await page.click('#play');
    assert.equal(await page.getAttribute('#play', 'aria-label'), 'Go on');
    assert.ok(await page.isVisible('#stop') && await page.isVisible('.playing-bar'), 'the mark stays after a pause');
    await page.click('#play');
    assert.equal(await page.getAttribute('#play', 'aria-label'), 'Pause');
    await page.click('#stop');
    assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
    assert.ok(!(await page.isVisible('#stop')) && !(await page.locator('.playing-bar').count()));
    // An example in a lesson has the same two buttons.
    await page.goto(home + 'cantus-firmus/ideas');
    await ready(page);
    const example = page.locator('.example').first(), play = example.locator('.playpair button').first();
    await play.click();
    await example.locator('button.stop:visible').waitFor();
    await play.click();
    assert.equal(await play.getAttribute('aria-label'), 'Go on');
    await example.locator('button.stop').click();
    assert.equal(await play.getAttribute('aria-label'), 'Play');
    await context.close();
  });

  const { context, page } = await open({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  await step('works without internet after one visit', async () => {
    await page.goto(home);
    await controlled(page);
    await context.setOffline(true);
    for (const path of PAGES.filter((p) => !p.startsWith('source'))) {
      await page.goto(home + path);
      await ready(page);
      assert.equal(page.url(), home + path);
    }
    for (const [from, to] of Object.entries(MOVED).filter(([p]) => !p.startsWith('source') && !p.endsWith('/'))) {
      await page.goto(home + from);
      await at(page, to);
      await ready(page);
    }
    await page.goto(home + 'first-species/fux-d-above');
    await ready(page);
    await page.click('#play');
    await page.waitForSelector('.playing-bar');
    await context.setOffline(false);
  });

  await step('progress goes into a file and into another browser', async () => {
    await page.goto(home + 'first-species/fux-d-above');
    await ready(page);
    await page.keyboard.press('Escape');
    await page.click('#score', { position: { x: 5, y: 5 } });
    await page.keyboard.press('a');
    await page.evaluate(() => localStorage.setItem('cc.done.fux-d-above', 'true'));
    const line = await page.evaluate(() => localStorage.getItem('cc.lines.fux-d-above'));
    assert.ok(line, 'the note was saved');
    await menu(page, 'progress');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save button:has-text("Save to a file")')]);
    assert.match(download.suggestedFilename(), /^counterpunctually-progress-\d{4}-\d\d-\d\d\.json$/);
    const file = join(folder, 'backup.json');
    await download.saveAs(file);

    const second = await open({});
    await second.page.goto(home);
    await ready(second.page);
    await menu(second.page, 'progress');
    writeFileSync(join(folder, 'wrong.json'), '{}');
    await second.page.setInputFiles('#save input[type=file]', join(folder, 'wrong.json'));
    await second.page.waitForSelector('#save .bad:has-text("Nothing was changed")');
    await Promise.all([second.page.waitForEvent('load'), second.page.setInputFiles('#save input[type=file]', file)]);
    await ready(second.page);
    assert.equal(await second.page.evaluate(() => localStorage.getItem('cc.lines.fux-d-above')), line);
    assert.equal(await second.page.evaluate(() => localStorage.getItem('cc.done.fux-d-above')), 'true');
    await second.context.close();
  });

  await step('feedback asks for a message first', async () => { // tests/sync.mjs really sends one
    await menu(page, 'feedback');
    await page.click('#dialog button.main');
    await page.waitForSelector('#dialog .bad:has-text("Write a message")');
    await page.keyboard.press('Escape');
  });

  await step('a new version downloads only what changed, and then takes over', async () => {
    const css = join(folder, 'css/style.css');
    const { createHash } = await import('node:crypto');
    const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
    const publish = (name) => {
      const before = readFileSync(css, 'utf8');
      const after = before + `\nbody { --new: ${name}; }\n`;
      const worker = readFileSync(join(folder, 'sw.js'), 'utf8');
      asked = [];
      writeFileSync(css, after);
      writeFileSync(join(folder, 'sw.js'), worker.replace(hash(before), hash(after)).replace(/const CACHE = .*/, `const CACHE = NAME + '${name}';`));
    };
    const shows = (tab, name) => tab.waitForFunction((n) => document.body && getComputedStyle(document.body).getPropertyValue('--new').trim() === n, name);
    await page.evaluate(async () => { await caches.open('another-app'); });
    await page.clock.install();
    await page.goto(home);
    await controlled(page);
    await ready(page);
    publish('next');
    // The page that is open finds the new version when you come back to it, and shows a dot.
    await page.clock.fastForward(6 * 60000);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForSelector('#more.has-update');
    assert.deepEqual(asked.filter((p) => p !== 'sw.js'), ['css/style.css']);
    // It waits until you choose, also on the next page.
    await page.goto(home + 'install');
    await page.waitForSelector('#more.has-update');
    // The button fits in the top row, also on a narrow phone.
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, `the top row is ${over} pixels too wide at ${width}`);
    }
    await page.setViewportSize({ width: 390, height: 800 });
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    await page.click('#more button.update:has-text("Load update")');
    await shows(page, 'next');
    await ready(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    assert.ok(!(await page.isVisible('#more.has-update')));
    // When the app is opened afresh, it changes over by itself.
    publish('newest');
    await page.goto(home);
    await page.waitForSelector('#more.has-update');
    const fresh = await context.newPage();
    await fresh.goto(home, { waitUntil: 'commit' }); // it reloads itself while it opens
    await shows(fresh, 'newest');
    await fresh.close();
    await page.goto(home);
    await ready(page);
    const names = await page.evaluate(() => caches.keys());
    assert.deepEqual(names.sort(), ['another-app', 'counterpunctually-newest']);
  });

  await step('the offline copy repairs itself when another app removes it', async () => {
    await page.evaluate(async () => { for (const name of await caches.keys()) await caches.delete(name); });
    await page.goto(home);
    await ready(page);
    // The worker writes its list of files last, so then the copy is complete.
    await page.evaluate(async () => {
      const complete = async () => (await (await caches.open('counterpunctually-newest')).keys()).some((r) => r.url.endsWith('__files'));
      for (let tries = 0; !(await complete()); tries++) {
        if (tries > 200) throw new Error('The copy is not complete');
        await new Promise((done) => setTimeout(done, 50));
      }
    });
    await context.setOffline(true);
    await page.goto(home + 'cantus-firmus/own-1');
    await ready(page);
  });
} finally {
  await browser.close();
  server.close();
  rmSync(folder, { recursive: true, force: true });
}
console.log('Everything works.');
