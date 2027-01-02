// Puts dist/ (the main site, with the beta in dist/beta/: see tools/build.mjs) into a bunny.net storage zone, and then
// empties the cache of the pull zone in front of it. .github/workflows/live.yml runs it.
//
//     BUNNY_STORAGE_ZONE      the name of the storage zone
//     BUNNY_STORAGE_PASSWORD  its password (not the key of the whole account)
//     BUNNY_STORAGE_HOST      its hostname, when the zone isn't in Frankfurt
//     BUNNY_PULL_ZONE_ID      the number of the pull zone
//     BUNNY_API_KEY           the key of the account, only used to empty the cache
//
// Only changed files are sent. Pages and then the service worker go last, so that they never point to a file that
// isn't there yet. What is no longer part of the site is removed afterwards.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = process.env.DIST || fileURLToPath(new URL('../dist/', import.meta.url));
const API = process.env.BUNNY_API || 'https://api.bunny.net';

function setting(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set`);
  return value;
}
const zone = setting('BUNNY_STORAGE_ZONE');
const password = setting('BUNNY_STORAGE_PASSWORD');
const pullZone = setting('BUNNY_PULL_ZONE_ID');
const apiKey = setting('BUNNY_API_KEY');
const host = process.env.BUNNY_STORAGE_HOST?.trim() || 'storage.bunnycdn.com';
const STORAGE = `${host.includes('://') ? host : 'https://' + host}/${zone}/`;

// One request, tried a few times: among this many, one can fail for no reason.
async function send(url, options, key = password) {
  for (let round = 1; ; round++) {
    let problem;
    try {
      const answer = await fetch(url, { ...options, headers: { AccessKey: key, ...options?.headers } });
      if (answer.ok || answer.status === 404) return answer;
      problem = `${answer.status} ${await answer.text()}`;
      if (answer.status === 401) round = 4; // a wrong password stays wrong
    } catch (error) { problem = error.message; }
    if (round >= 4) throw new Error(`${options?.method ?? 'GET'} ${url}: ${problem}`);
    await new Promise((done) => setTimeout(done, round * 1000));
  }
}

async function eightAtATime(list, run) {
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (next < list.length) await run(list[next++]); }));
}

const local = readdirSync(DIST, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => relative(DIST, join(f.parentPath, f.name)).split(sep).join('/'));
// An empty or half-made folder must never replace the site, and publishing without the beta would remove it.
for (const path of ['index.html', 'sw.js', '404.html', 'beta/index.html', 'beta/sw.js']) {
  if (!local.includes(path) || !statSync(join(DIST, path)).size) throw new Error(`${path} is missing: run "node tools/build.mjs" and "node tools/build.mjs beta" first`);
}
for (const [path, channel] of [['js/build.js', ''], ['beta/js/build.js', 'beta']]) {
  if (!readFileSync(join(DIST, path), 'utf8').includes(`CHANNEL = '${channel}'`)) throw new Error(`${path} is not from the ${channel || 'main'} build`);
}

// What is there now: every file with its sha256, and every folder.
const there = new Map();
const folders = [];
let open = [''];
while (open.length) {
  const deeper = [];
  await eightAtATime(open, async (folder) => {
    const answer = await send(STORAGE + encodeURI(folder));
    if (answer.status === 404) return;
    for (const entry of await answer.json()) {
      const path = folder + entry.ObjectName;
      if (entry.IsDirectory) { folders.push(path + '/'); deeper.push(path + '/'); }
      else there.set(path, entry.Checksum?.toUpperCase());
    }
  });
  open = deeper;
}

const sha = (data) => createHash('sha256').update(data).digest('hex').toUpperCase();
const changed = local.filter((path) => there.get(path) !== sha(readFileSync(join(DIST, path))));
const rank = (path) => (/(^|\/)sw\.js$/.test(path) ? 2 : path.endsWith('.html') ? 1 : 0);
for (const step of [0, 1, 2]) {
  await eightAtATime(changed.filter((path) => rank(path) === step), async (path) => {
    const body = readFileSync(join(DIST, path));
    const answer = await send(STORAGE + encodeURI(path), { method: 'PUT', body, headers: { Checksum: sha(body) } });
    if (!answer.ok) throw new Error(`${path} was not accepted: ${answer.status}`);
  });
}

// Removing a folder takes everything in it along, so what is inside a removed folder is left alone.
const needed = new Set(local.flatMap((path) => path.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/') + '/')));
needed.add('bunnycdn_errors/'); // bunny.net's own place for error pages
const gone = folders.filter((folder) => !needed.has(folder)).sort();
const top = gone.filter((folder) => !gone.some((other) => other !== folder && folder.startsWith(other)));
const inGone = (path) => top.some((folder) => path.startsWith(folder));
const stale = [...there.keys()].filter((path) => !local.includes(path) && !inGone(path) && !path.startsWith('bunnycdn_errors/'));
await eightAtATime([...stale, ...top], (path) => send(STORAGE + encodeURI(path), { method: 'DELETE' }));

const purge = await send(`${API}/pullzone/${pullZone}/purgeCache`, { method: 'POST' }, apiKey);
if (!purge.ok) throw new Error(`The cache was not emptied: ${purge.status}. Is BUNNY_PULL_ZONE_ID right?`);
console.log(`Published: ${changed.length} of ${local.length} files sent, ${stale.length} files and ${top.length} folders removed, cache emptied`);
