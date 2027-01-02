// tools/publish.mjs against a storage zone that only exists in this test.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL = fileURLToPath(new URL('../tools/publish.mjs', import.meta.url));
const files = new Map();
let log = [];
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(request.url).slice(1);
  const key = request.headers.accesskey;
  if (path === 'pullzone/7/purgeCache') { log.push('purge'); return response.writeHead(key === 'account' ? 204 : 401).end(); }
  if (key !== 'secret') return response.writeHead(401).end();
  const name = path.slice('zone/'.length);
  if (request.method === 'PUT') {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    assert.equal(request.headers.checksum, sha(body));
    files.set(name, body);
    log.push('put ' + name);
    return response.writeHead(201).end();
  }
  if (request.method === 'DELETE') {
    log.push('delete ' + name);
    for (const file of files.keys()) if (file === name || (name.endsWith('/') && file.startsWith(name))) files.delete(file);
    return response.writeHead(200).end();
  }
  const list = new Map();
  for (const [file, body] of files) {
    if (!file.startsWith(name)) continue;
    const [first, ...rest] = file.slice(name.length).split('/');
    list.set(first, { ObjectName: first, IsDirectory: rest.length > 0, Checksum: rest.length ? null : sha(body) });
  }
  response.writeHead(200).end(JSON.stringify([...list.values()]));
});
const sha = (data) => createHash('sha256').update(data).digest('hex').toUpperCase();

function folder(content) {
  const root = mkdtempSync(join(tmpdir(), 'cp-publish-'));
  for (const [path, text] of Object.entries(content)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}
const publish = (root, password = 'secret') => new Promise((done) => {
  const at = `http://127.0.0.1:${server.address().port}`;
  execFile(process.execPath, [TOOL], { env: { ...process.env, DIST: root, BUNNY_STORAGE_HOST: at, BUNNY_API: at,
    BUNNY_STORAGE_ZONE: 'zone', BUNNY_STORAGE_PASSWORD: password, BUNNY_PULL_ZONE_ID: '7', BUNNY_API_KEY: 'account' } },
  (error, out, err) => done({ ok: !error, text: out + err }));
});

const SITE = { 'index.html': 'first', 'sw.js': 'worker', '404.html': 'gone', 'js/build.js': "CHANNEL = ''", 'a/old/index.html': 'x', 'a/b/index.html': 'y',
  'beta/index.html': 'beta', 'beta/sw.js': 'beta worker', 'beta/js/build.js': "CHANNEL = 'beta'" };

test('only changes are sent, the service worker last, and what is gone is removed', async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const roots = [];
  try {
    roots.push(folder(SITE));
    assert.ok((await publish(roots[0])).ok);
    assert.equal(files.size, 9);
    assert.deepEqual(log.slice(-3, -1).sort(), ['put beta/sw.js', 'put sw.js']);
    assert.equal(log.at(-1), 'purge');

    files.set('bunnycdn_errors/404.html', Buffer.from('theirs'));
    files.set('old.txt', Buffer.from('old'));
    const { 'a/old/index.html': removed, ...rest } = SITE;
    roots.push(folder({ ...rest, 'index.html': 'second' }));
    log = [];
    const second = await publish(roots[1]);
    assert.ok(second.ok, second.text);
    assert.deepEqual(log.sort(), ['delete a/old/', 'delete old.txt', 'purge', 'put index.html']);
    assert.ok(files.has('bunnycdn_errors/404.html'));

    // Nothing is touched with a wrong password, a beta build or a folder that isn't a whole site.
    log = [];
    assert.ok(!(await publish(roots[1], 'wrong')).ok);
    const { 'beta/index.html': left, ...noBeta } = SITE;
    roots.push(folder({ ...SITE, 'js/build.js': "CHANNEL = 'alpha'" }), folder(noBeta));
    assert.ok(!(await publish(roots[2])).ok);
    assert.ok(!(await publish(roots[3])).ok);
    assert.deepEqual(log, []);
  } finally {
    server.close();
    for (const root of roots) rmSync(root, { recursive: true, force: true });
  }
});
