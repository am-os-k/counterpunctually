// Makes the folder dist/, which is what goes online.
//
//     node tools/build.mjs          the live version
//     node tools/build.mjs beta     the beta version
//
// It copies the app, and adds the service worker with a list of every file.

import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const APP = ['css', 'js', 'content', 'sounds', 'vendor', 'icons', 'icon.svg', 'manifest.webmanifest', 'VERSION', 'LICENSE',
  ...readdirSync(ROOT).filter((name) => name.endsWith('.html'))];
// These are kept on the device when they are first used, not before. The piano is there from the start.
const LATER = /^(sounds\/(?!piano\/|sounds\.json)|content\/en\/sources\/images\/|phone\.html|stats\.html|js\/stats\.js)/;

const channel = process.argv[2] ?? '';
if (!['', 'beta'].includes(channel)) throw new Error('Unknown version: ' + channel);

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST);
for (const name of APP) cpSync(join(ROOT, name), join(DIST, name), { recursive: true, filter: (path) => !path.endsWith('.DS_Store') });

const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
function list() {
  return Object.fromEntries(readdirSync(DIST, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => relative(DIST, join(f.parentPath, f.name)).split(sep).join('/')).sort()
    .map((path) => [path, hash(readFileSync(join(DIST, path)))]));
}
function fillIn(text, from, to) {
  if (!text.includes(from)) throw new Error('Not found: ' + from);
  return text.replace(from, () => to);
}

// The build has a name made from its contents, so the same files always give the same name.
const worker = readFileSync(join(ROOT, 'web/sw.js'), 'utf8');
const build = hash(JSON.stringify(list()) + worker + channel);
const buildFile = join(DIST, 'js/build.js');
writeFileSync(buildFile, fillIn(fillIn(readFileSync(buildFile, 'utf8'), "BUILD = 'dev'", `BUILD = '${build}'`), "CHANNEL = ''", `CHANNEL = '${channel}'`));

const files = list();
const first = Object.keys(files).filter((path) => !LATER.test(path));
writeFileSync(join(DIST, 'sw.js'), fillIn(fillIn(fillIn(worker, '__BUILD__', build),
  '{}; /* FILES */', JSON.stringify(files) + ';'), '[]; /* FIRST */', JSON.stringify(first) + ';'));

const size = first.reduce((sum, path) => sum + readFileSync(join(DIST, path)).length, 0);
console.log(`dist/ is ready: ${channel || 'live'} build ${build}, ${Object.keys(files).length} files, ${(size / 1e6).toFixed(1)} MB for a first visit before compression`);
