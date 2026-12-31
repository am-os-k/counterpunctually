// Keeps a copy of the app on the device, so that it opens fast and works offline.
// tools/build.mjs fills in the list of files and puts this at the top of the published folder.
//
// Each version has its own copy. A new version is fetched in the background, file by file, and only
// the files that changed. It takes over the next time a page opens (js/install.js).

const NAME = 'counterpunctually-';
const CACHE = NAME + '__BUILD__';
const FILES = {}; /* FILES */ // every file -> the start of its sha256
const FIRST = []; /* FIRST */ // fetched at once; sounds and pictures follow when they are first used
const PAGES = {}; /* PAGES */ // address, like cantus-firmus/ideas -> the page it shows, or a place on the first page
const LIST = '__files';

const address = (path) => new URL(path, self.registration.scope).href;

async function hashOf(response) {
  const bytes = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

// Fetches a file and keeps it, if it is the one that belongs to this version.
async function fetchAndKeep(path, cache) {
  const answer = await fetch(address(path), { cache: 'no-cache' });
  if (answer.ok && (await hashOf(answer.clone())) === FILES[path]) await cache.put(address(path), answer.clone());
  return answer;
}

// Puts everything that is needed into this version's copy.
async function complete() {
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map((request) => request.url));
  const older = [];
  for (const name of await caches.keys()) {
    if (!name.startsWith(NAME) || name === CACHE) continue;
    const old = await caches.open(name);
    older.push([old, await (await old.match(address(LIST)))?.json() ?? {}]);
  }
  await Promise.all(Object.keys(FILES).map(async (path) => {
    if (have.has(address(path))) return;
    for (const [old, files] of older) {
      const same = files[path] === FILES[path] && (await old.match(address(path)));
      if (same) return cache.put(address(path), same);
    }
    if (FIRST.includes(path)) await fetchAndKeep(path, cache);
  }));
  if (!have.has(address(LIST))) await cache.put(address(LIST), new Response(JSON.stringify(FILES)));
  return cache;
}

self.addEventListener('install', (event) => event.waitUntil((async () => {
  const cache = await complete();
  const missing = [];
  for (const path of FIRST) if (!(await cache.match(address(path)))) missing.push(path);
  // Not everything is online yet, or the connection dropped. The browser tries again later.
  if (missing.length) throw new Error('Missing: ' + missing.join(', '));
})()));

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  // Only our own copies: another app can live at the same web address and have copies too.
  for (const name of await caches.keys()) if (name.startsWith(NAME) && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('message', (event) => {
  if (event.data === 'use') self.skipWaiting();
  // Another app at the same address can throw our copy away. Fetch what is missing.
  if (event.data === 'complete') event.waitUntil(complete().catch(() => {}));
});

async function getFile(path) {
  const cache = await caches.open(CACHE);
  return (await cache.match(address(path))) ?? fetchAndKeep(path, cache);
}

// Hundreds of addresses share a few pages. In each, <base> says where the other files are.
async function showPage(path) {
  const file = await getFile(path);
  if (!file.ok) return file;
  const html = (await file.text()).replace('<head>', `<head><base href="${self.registration.scope}">`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  // Without the "/" that the live server puts behind a page's address.
  const wanted = decodeURIComponent(new URL(request.url).pathname.slice(new URL(self.registration.scope).pathname.length)).replace(/\/$/, '') || 'index.html';
  const page = Object.hasOwn(PAGES, wanted) ? PAGES[wanted] : null;
  if (page?.startsWith('#')) return event.respondWith(Response.redirect(address(page)));
  if (page) return event.respondWith(showPage(page));
  const path = [wanted, wanted + '.html'].find((name) => Object.hasOwn(FILES, name));
  if (!path) return;
  event.respondWith(getFile(path));
});
