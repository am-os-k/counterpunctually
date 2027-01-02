// Makes the folder dist/, which is what goes online.
//
//     node tools/build.mjs          the main site, https://counterpunctually.org, in dist/
//     node tools/build.mjs beta     its beta, https://counterpunctually.org/beta/, in dist/beta/ beside it
//     node tools/build.mjs alpha    the alpha on GitHub Pages, in dist/
//
// Each takes the code as it is here. The main site and its beta are published together, each from its own branch
// (.github/workflows/live.yml).
//
// It copies the app, gives every page of the course a file at its own address, and adds the service worker with a list
// of every file. For the address cantus-firmus/ideas the file is cantus-firmus/ideas.html in the alpha, because GitHub
// Pages shows that file there. On bunny.net it is cantus-firmus/ideas/index.html, because it only looks for an
// index.html in a folder.

import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const APP = ['css', 'js', 'content', 'sounds', 'vendor', 'icons', 'icon.svg', 'manifest.webmanifest', 'VERSION', 'LICENSE',
  ...readdirSync(ROOT).filter((name) => name.endsWith('.html'))];
// Pages that the main site doesn't have yet.
const BETA_ONLY = ['compose.html'];
// These are kept on the device when they are first used, not before. The piano is there from the start.
const LATER = /^(sounds\/(?!piano\/|sounds\.json)|content\/en\/sources\/images\/|phone\.html|stats\.html|js\/stats\.js)/;

const channel = process.argv[2] ?? '';
if (!['', 'alpha', 'beta'].includes(channel)) throw new Error('Unknown version: ' + channel);
const OUT = channel === 'beta' ? join(DIST, 'beta') : DIST;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
if (!channel) for (const name of BETA_ONLY) APP.splice(APP.indexOf(name), 1);
for (const name of APP) cpSync(join(ROOT, name), join(OUT, name), { recursive: true, filter: (path) => !path.endsWith('.DS_Store') });

// "What's new" in the live version lists only what has been published there, from its own file.
const liveNews = join(OUT, 'content/en/whats-new-main.html');
if (!channel) cpSync(liveNews, join(OUT, 'content/en/whats-new.html'));
rmSync(liveNews);

// ------------------------------------------------------------- addresses

// The live version leaves out the subjects that are only in the beta ("betaOnly" in content/course.json).
// Those marked "soon" stay on the first page as "in the making", without their steps.
if (!channel) {
  const path = join(OUT, 'content/course.json');
  const live = JSON.parse(readFileSync(path, 'utf8')).filter((subject) => !subject.betaOnly)
    .map((subject) => (subject.soon ? { ...subject, steps: undefined } : subject));
  writeFileSync(path, JSON.stringify(live, null, 1));
}
// Reads the course the way a page does.
globalThis.fetch = async (path) => new Response(readFileSync(join(OUT, path)));
const { subjects, inOrder, stepOf, titleOfPage, ui } = await import('../js/content.js');

const HOME = { alpha: '/counterpunctually/', beta: '/beta/', '': '/' }[channel]; // where the folder is on its web server
const FOLDERS = channel !== 'alpha'; // a page is a folder with an index.html (see above)
const PAGES = {}; // address -> the page it shows, or for a subject its place on the first page
const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const withBase = (html) => fillIn(html, '<head>', `<head>\n  <base href="${HOME}">`);
function describe(html, title, about) {
  const head = `<title>${escape(title)}</title>\n  <meta name="description" content="${escape(about)}">
  <meta property="og:title" content="${escape(title)}">\n  <meta property="og:description" content="${escape(about)}">`;
  return fillIn(html, '<title>Counterpunctually</title>', head);
}
const pageFile = (address) => address + (FOLDERS ? '/index.html' : '.html');
function addPage(address, template, title, about) {
  if (PAGES[address]) throw new Error('Two pages at ' + address);
  PAGES[address] = template;
  const file = pageFile(address);
  mkdirSync(join(OUT, file, '..'), { recursive: true });
  writeFileSync(join(OUT, file), withBase(describe(readFileSync(join(ROOT, template), 'utf8'), title, about)));
}
for (const e of inOrder) {
  addPage(e.address, e.reading ? 'lesson.html' : e.quiz ? 'quiz.html' : 'exercise.html', titleOfPage(e), e.intro ?? stepOf(e).subject.about);
}
for (const file of readdirSync(join(ROOT, 'content/en/sources')).filter((name) => name.endsWith('.html'))) {
  const title = /<h1[^>]*>(.*?)<\/h1>/s.exec(readFileSync(join(ROOT, 'content/en/sources', file), 'utf8'))[1].replace(/<[^>]*>/g, '');
  addPage('sources/' + file.replace('.html', ''), 'source.html', `${title} · ${ui.appName}`, ui.subtitle);
}
// The address of a subject leads to its place on the first page.
for (const { id, address, title, about } of subjects.filter((s) => s.steps.length)) {
  PAGES[address] = '#' + id;
  writeFileSync(join(OUT, address, 'index.html'), describe(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Counterpunctually</title>
  <script>location.replace('${HOME}#${id}');</script>
</head>
<body><a href="${HOME}#${id}">${escape(title)}</a></body>
</html>
`, `${title} · ${ui.appName}`, about));
}
writeFileSync(join(OUT, '404.html'), withBase(readFileSync(join(ROOT, '404.html'), 'utf8')));
// The pages outside the course, like about.html, need a folder too to be found at "about".
const COPIES = [];
if (FOLDERS) {
  for (const name of APP.filter((n) => n.endsWith('.html') && !['index.html', '404.html'].includes(n))) {
    const file = pageFile(name.replace('.html', ''));
    mkdirSync(join(OUT, file, '..'), { recursive: true });
    writeFileSync(join(OUT, file), withBase(readFileSync(join(ROOT, name), 'utf8')));
    COPIES.push(file);
  }
}
// Links in the texts.
for (const name of readdirSync(join(OUT, 'content/en')).filter((n) => n.endsWith('.html'))) {
  const path = join(OUT, 'content/en', name);
  writeFileSync(path, readFileSync(path, 'utf8').replaceAll('source.html?text=', 'sources/'));
}

// An installed app says which one it is.
if (channel) {
  const path = join(OUT, 'manifest.webmanifest');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  for (const key of ['name', 'short_name']) manifest[key] += ' ' + channel;
  writeFileSync(path, JSON.stringify(manifest, null, 2));
}

// ------------------------------------------------------------- the service worker

const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
const made = new Set([...COPIES, ...Object.keys(PAGES).flatMap((address) => [address + '.html', address + '/index.html'])]);
function list() {
  return Object.fromEntries(readdirSync(OUT, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => relative(OUT, join(f.parentPath, f.name)).split(sep).join('/')).sort()
    .filter((path) => path !== '404.html' && !made.has(path)) // the worker makes these from the page they show
    .map((path) => [path, hash(readFileSync(join(OUT, path)))]));
}
function fillIn(text, from, to) {
  if (!text.includes(from)) throw new Error('Not found: ' + from);
  return text.replace(from, () => to);
}

// The build has a name made from its contents, so the same files always give the same name.
// The main site and its beta are at one web address, so their copies on a device need names that don't begin alike.
const source = readFileSync(join(ROOT, 'web/sw.js'), 'utf8');
const worker = channel === 'beta' ? fillIn(source, "NAME = 'counterpunctually-'", "NAME = 'counterpunctually.beta-'") : source;
const build = hash(JSON.stringify([list(), PAGES]) + worker + channel);
const buildFile = join(OUT, 'js/build.js');
writeFileSync(buildFile, fillIn(fillIn(fillIn(readFileSync(buildFile, 'utf8'), "BUILD = 'dev'", `BUILD = '${build}'`), "CHANNEL = ''", `CHANNEL = '${channel}'`),
  'OWN_ADDRESSES = false', 'OWN_ADDRESSES = true').replace('FOLDERS = false', `FOLDERS = ${FOLDERS}`).replace('COMPOSE = true', `COMPOSE = ${Boolean(channel)}`));

const files = list();
const first = Object.keys(files).filter((path) => !LATER.test(path));
writeFileSync(join(OUT, 'sw.js'), fillIn(fillIn(fillIn(fillIn(worker, '__BUILD__', build),
  '{}; /* PAGES */', JSON.stringify(PAGES) + ';'),
  '{}; /* FILES */', JSON.stringify(files) + ';'), '[]; /* FIRST */', JSON.stringify(first) + ';'));

const size = first.reduce((sum, path) => sum + readFileSync(join(OUT, path)).length, 0);
console.log(`dist/ is ready: ${channel || 'live'} build ${build}, ${Object.keys(files).length} files, ${Object.keys(PAGES).length} addresses, ${(size / 1e6).toFixed(1)} MB for a first visit before compression`);
