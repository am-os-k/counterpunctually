// The function in server/, and the personal code. Run with: node --test

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { startFakes } from './fake-scaleway.mjs';
import { makeCode, openCode, readCode, showCode } from '../js/code.js';

const APP = 'https://app.example';
const fakes = await startFakes(APP);
after(fakes.stop);
const send = async (body, headers = {}) => {
  const answer = await fakes.handle({ httpMethod: 'POST', headers: { Origin: APP, 'X-Forwarded-For': '1.2.3.4', ...headers }, body: JSON.stringify(body) });
  return [answer.statusCode, JSON.parse(answer.body)];
};
const id = 'a'.repeat(32);

test('a code survives being typed, and typing mistakes are caught', () => {
  for (let i = 0; i < 200; i++) {
    const code = makeCode();
    assert.equal(readCode(showCode(code)), code);
    assert.equal(readCode(` ${showCode(code).toLowerCase().replaceAll('0', 'o').replaceAll('1', 'l')} `), code);
    for (const at of [0, 11, 23]) {
      const wrong = code[at] === '7' ? '8' : '7';
      assert.equal(readCode(code.slice(0, at) + wrong + code.slice(at + 1)), null);
    }
  }
  for (const text of ['', 'ABCD', 'U'.repeat(24), 'é'.repeat(24)]) assert.equal(readCode(text), null);
});

test('only the same code opens what was sealed, and the name does not give the code away', async () => {
  const code = makeCode();
  const vault = await openCode(code);
  const sealed = await vault.seal('Gradus ♮');
  assert.equal(await (await openCode(code)).open(sealed), 'Gradus ♮');
  assert.match(vault.id, /^[0-9a-f]{32}$/);
  await assert.rejects(async () => (await openCode(makeCode())).open(sealed));
  assert.notEqual(await vault.seal('Gradus ♮'), sealed);
});

test('a code always gives the same name, or people would lose their copy', async () => {
  assert.equal((await openCode('0123456789ABCDEFGHJKMNPQ')).id, '2cabd7abdd80984421669fb1bb14605f');
});

const sync = async (more, from) => (await send({ op: 'sync', id, format: 2, ...more }, from));
const numbers = (answer) => answer.packages.map((p) => p.n);

test('packages are numbered, and every device gets what it has not had', async () => {
  assert.equal((await sync({}))[0], 404);
  const [status, first] = await sync({ add: 'QQ==' });
  assert.equal(status, 200);
  assert.deepEqual([first.seq, first.packages, first.base, first.compact], [1, [], null, false]);
  const { epoch } = first;
  const [, joined] = await sync({}); // a new device
  assert.deepEqual(joined.packages, [{ n: 1, format: 2, data: 'QQ==' }]);
  const [, second] = await sync({ epoch, have: 1, add: 'Qg==' });
  assert.deepEqual([second.seq, numbers(second)], [2, []]);
  const [, third] = await sync({ epoch, have: 1, add: 'Qw==' });
  assert.deepEqual([third.seq, numbers(third)], [3, [2]]);
  assert.deepEqual(numbers((await sync({ epoch: 'other', have: 3 }))[1]), [1, 2, 3], 'a device that knows another copy gets everything');
});

test('two devices at the same moment both get in', async () => {
  const other = 'c'.repeat(32);
  const answers = await Promise.all(['QQ==', 'Qg==', 'Qw=='].map((add) => sync({ id: other, add })));
  assert.deepEqual(answers.map(([, a]) => a.seq).sort(), [1, 2, 3]);
  assert.equal((await sync({ id: other }))[1].packages.length, 3);
});

test('a full copy replaces packages, but never newer work than the app that made it knows', async () => {
  const { epoch } = (await sync({}))[1];
  process.env.COMPACT_COUNT = '2'; // limits are settings
  assert.equal((await sync({ epoch, have: 3 }))[1].compact, true);
  await sync({ epoch, have: 3, format: 3, add: 'RA==' });
  assert.equal((await sync({ epoch, have: 4 }))[1].compact, false, 'an older app is not asked');
  await sync({ epoch, have: 4, base: { upTo: 4, data: 'T0xE' } });
  assert.equal((await sync({}))[1].base, null, 'and its copy is not taken');
  await sync({ epoch, have: 4, format: 3, base: { upTo: 5, data: 'T0xE' } });
  assert.equal((await sync({}))[1].base, null, 'nor one that claims to have more than was sent');
  await sync({ epoch, have: 4, format: 3, add: 'RQ==', base: { upTo: 4, data: 'RlVMTA==' } });
  const [, fresh] = await sync({});
  assert.deepEqual([fresh.base, numbers(fresh), fresh.seq], [{ format: 3, data: 'RlVMTA==' }, [5], 5]);
  assert.equal((await sync({ epoch, have: 4 }))[1].base, null, 'who had those packages does not get it');
  delete process.env.COMPACT_COUNT;
});

test('an ended code never comes back', async () => {
  assert.equal((await send({ op: 'end', id }))[0], 200);
  assert.equal((await send({ op: 'end', id }))[0], 200);
  assert.equal((await sync({}))[0], 410);
  assert.equal((await sync({ add: 'QQ==' }))[0], 410);
  assert.equal(fakes.files.get(`progress/${id}.json`), '{"gone":true}');
});

test('strange requests are refused', async () => {
  assert.equal((await send({ op: 'sync', id: '../feedback' }))[0], 400);
  assert.equal((await sync({ id: 'b'.repeat(32), add: '<script>' }))[0], 400);
  assert.equal((await send({ op: 'toString' }))[0], 400);
  assert.equal((await send(null))[0], 400);
  assert.equal((await sync({}, { Origin: 'https://other.example' }))[0], 403);
  assert.equal((await sync({ id: 'b'.repeat(32), add: 'A'.repeat(6e6) }))[0], 413);
  const { body, headers } = await fakes.handle({ httpMethod: 'GET', headers: {} });
  assert.equal(JSON.parse(body).storage, 'ok');
  assert.ok(!headers['Access-Control-Allow-Origin']);
});

test('nobody can make codes without end', async () => {
  const answers = [];
  for (let i = 0; i < 25; i++) answers.push((await sync({ id: String(i).padStart(32, '0'), add: 'QUJD' }, { 'X-Forwarded-For': '9.9.9.9' }))[0]);
  assert.equal(answers.filter((a) => a === 200).length, 20);
  assert.equal(answers.at(-1), 429);
});

test('feedback is kept, spam is not, and one email brings what is new', async () => {
  const form = { op: 'feedback', message: 'Bar 3 <b>', email: 'me@example.org', about: '0.8.0', website: '', ms: 5000 };
  const kept = () => [...fakes.files.keys()].filter((name) => name.startsWith('feedback/')).length;
  assert.equal((await send({ ...form, website: 'x' }))[0], 200);
  assert.equal((await send({ ...form, ms: 100 }))[0], 200);
  assert.equal(kept(), 0);
  assert.equal((await send({ ...form, message: ' ' }))[0], 400);
  assert.equal((await send({ ...form, email: 'a@b' }))[0], 400);
  assert.equal((await send(form))[0], 200);
  assert.equal(kept(), 1);
  fakes.files.set('errors/2026-01-02.json', '{"sync: storage GET 500":3}');
  assert.equal((await send({ op: 'daily', key: 'wrong' }))[0], 403);
  assert.deepEqual(await send({ op: 'daily', key: 'secret' }), [200, { sent: 2 }]);
  assert.deepEqual(await send({ op: 'daily', key: 'secret' }), [200, { sent: 0 }]);
  assert.equal(fakes.mails.length, 1);
  assert.match(fakes.mails[0].text, /me@example\.org[^]*Bar 3 <b>[^]*3 x sync: storage GET 500/);
  for (let i = 0; i < 4; i++) assert.equal((await send(form))[0], 200);
  assert.equal((await send(form))[0], 429);
});

test('counts and email codes are off until they have a key', async () => {
  assert.equal((await send({ op: 'count', what: ['visit'] }))[0], 404);
  assert.equal((await send({ op: 'report', key: '' }))[0], 403);
  assert.equal((await send({ op: 'email-code', email: 'me@example.org' }))[0], 404);
  Object.assign(process.env, { COUNTS_KEY: 'numbers', EMAIL_CODE_KEY: 'k'.repeat(32) });

  await Promise.all([1, 2, 3].map((n) => send({ op: 'count', what: ['live.day', 'live.day', 'live.constructor', `live.open.harmony-${n}`] })));
  for (const what of ['live.day', [], ['__proto__'], ['a b'], [5], Array(201).fill('a')]) assert.equal((await send({ op: 'count', what }))[0], 400);
  const [, { days, messages, errors }] = await send({ op: 'report', key: 'numbers', days: 4000 });
  assert.deepEqual(Object.values(days), [{ 'live.day': 3, 'live.constructor': 3, 'live.open.harmony-1': 1, 'live.open.harmony-2': 1, 'live.open.harmony-3': 1 }]);
  assert.equal(messages[0].message, 'Bar 3 <b>');
  assert.ok(errors['2026-01-02']);

  fakes.mails.length = 0;
  for (const email of ['Me@Example.org', 'me@example.org']) assert.deepEqual(await send({ op: 'email-code', email }), [200, { ok: true }]);
  const codes = fakes.mails.map((mail) => /([0-9A-Z]{4}-){5}[0-9A-Z]{4}/.exec(mail.text)[0]);
  assert.equal(codes[0], codes[1], 'one address, one code');
  assert.ok(readCode(codes[0]));
  assert.equal(fakes.mails[0].to[0].email, 'Me@Example.org');
  await send({ op: 'email-code', email: 'me@example.org' });
  assert.equal((await send({ op: 'email-code', email: 'me@example.org' }))[0], 429);
  assert.ok(![...fakes.files.values()].some((file) => file.includes(codes[0].slice(0, 9))));
});

test('an address whose code was ended gets a new one, and keeps getting that one', async () => {
  const mailed = async (sender) => {
    fakes.mails.length = 0;
    assert.equal((await send({ op: 'email-code', email: 'again@example.org' }, { 'X-Forwarded-For': sender }))[0], 200);
    return readCode(/([0-9A-Z]{4}-){5}[0-9A-Z]{4}/.exec(fakes.mails[0].text)[0]);
  };
  const first = await mailed('2.0.0.1');
  const { id } = await openCode(first);
  await send({ op: 'sync', id, format: 1, add: 'AAAA' });
  await send({ op: 'end', id });
  const second = await mailed('2.0.0.2');
  assert.notEqual(second, first);
  assert.equal(await mailed('2.0.0.3'), second);
});
