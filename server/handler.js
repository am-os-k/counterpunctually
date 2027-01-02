// The one small piece that runs on a server: a Scaleway Serverless Function (Node, Paris) with a
// private storage bucket. Make the upload with `node server/build.mjs`. The handler is "handler.handle".
//
// Requests are a POST with a JSON body, sent as text/plain so that browsers don't ask permission first.
// "op" says what is asked. Each part explains its own:
//   sync, end          server/mailbox.js      syncing between devices
//   feedback, daily    server/feedback.js     the feedback form, and the daily email
//   count, report      server/counts.js       anonymous counts, and the private page that shows them
//   email-code         server/email-code.js   a code that belongs to an email address
// Everything after sync, end and feedback is off until its settings are filled in, in Scaleway.
//
// Never change what an op means: apps of every age keep using it. Add a new op instead.
// GET says which parts are set up. It shows no values and no one's data.
//
// Settings: S3_BUCKET, S3_REGION (fr-par), ALLOWED_ORIGINS (addresses of the app, with commas between), and as
// secrets S3_ACCESS_KEY and S3_SECRET_KEY. All limits are settings too: setting('NAME', the usual value).
// Nothing here logs ids, progress, messages or addresses.

import { bucket } from './s3.js';
import { mailbox } from './mailbox.js';
import { DAILY_SETTINGS, daily, saveFeedback } from './feedback.js';
import { count, report } from './counts.js';
import { EMAIL_CODE_SETTINGS, emailCode, emailCodesOn } from './email-code.js';
import { addOne, day, env, setting } from './shared.js';

let store;
const storage = () => (store ??= bucket({ name: env('S3_BUCKET'), region: env('S3_REGION', 'fr-par'), accessKey: env('S3_ACCESS_KEY'), secretKey: env('S3_SECRET_KEY'), endpoint: env('S3_ENDPOINT') }));

const OPS = {
  sync: (request, sender) => mailbox(storage(), request, sender),
  end: (request, sender) => mailbox(storage(), request, sender),
  feedback: (request, sender) => saveFeedback(storage(), request, sender),
  daily: (request) => daily(storage(), request),
  count: (request, sender) => count(storage(), request, sender),
  report: (request) => report(storage(), request),
  'email-code': (request, sender) => emailCode(storage(), request, sender),
};

async function health() {
  const missing = (names) => { const list = names.filter((name) => !env(name)); return list.length ? { missing: list } : 'on'; };
  const needed = missing(['S3_BUCKET', 'S3_ACCESS_KEY', 'S3_SECRET_KEY', 'ALLOWED_ORIGINS']);
  let answer = 'not checked';
  if (needed === 'on') {
    try { await storage().get('health-check'); answer = 'ok'; } catch (error) { answer = error.message; }
  }
  return { service: 'counterpunctually', protocol: 1, sync: needed, storage: answer, off_until_you_want_them: { daily: missing(DAILY_SETTINGS), counts: missing(['COUNTS_KEY']), emailCode: emailCodesOn() ? 'on' : missing(EMAIL_CODE_SETTINGS) === 'on' ? { tooShort: ['EMAIL_CODE_KEY'] } : missing(EMAIL_CODE_SETTINGS) } };
}

export async function handle(event) {
  const headers = Object.fromEntries(Object.entries(event.headers ?? {}).map(([name, value]) => [name.toLowerCase(), String(value)]));
  const allowed = env('ALLOWED_ORIGINS').split(',').map((address) => address.trim().replace(/\/$/, '')).filter(Boolean);
  const known = allowed.includes(headers.origin);
  const out = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (known) Object.assign(out, { 'Access-Control-Allow-Origin': headers.origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' });
  const reply = ([statusCode, body]) => ({ statusCode, headers: out, body: JSON.stringify(body) });

  const method = (event.httpMethod ?? 'GET').toUpperCase();
  if (method === 'OPTIONS') return { statusCode: 204, headers: out, body: '' };
  if (method === 'GET') return reply([200, await health()]);
  if (method !== 'POST') return reply([405, { error: 'method' }]);
  if (headers.origin && !known) return reply([403, { error: 'origin' }]);
  let request;
  try {
    const raw = event.body ?? '';
    const body = typeof raw !== 'string' ? JSON.stringify(raw) : event.isBase64Encoded ? Buffer.from(raw, 'base64').toString() : raw;
    if (body.length > setting('MAX_BODY', 5e6)) return reply([413, { error: 'too big' }]);
    request = JSON.parse(body);
  } catch { return reply([400, { error: 'json' }]); }
  const op = Object.hasOwn(OPS, request?.op) ? request.op : null;
  if (!op) return reply([400, { error: 'op' }]);
  const sender = (headers['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown';
  try {
    return reply(await OPS[op](request, sender));
  } catch (error) {
    // Our own errors have a short message. Those of Node can quote what was sent, so only their name is kept.
    const what = `${op}: ${/^(storage|email) /.test(error.message) ? error.message : error.name}`.slice(0, 120);
    console.error(what);
    await addOne(storage(), `errors/${day()}.json`, [what], 50).catch(() => {}); // for the daily email
    return reply([500, { error: 'server' }]);
  }
}
