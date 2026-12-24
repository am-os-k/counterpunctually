// The feedback form, and one email a day when there is something to know.
//
// { op: 'feedback', message, email, about, website, ms }
//   Each message becomes one file: feedback/<time>-<random>.json. The email address is optional.
//   Against spam: "website" is a field that people don't see, and "ms" is how long the form was open.
//   Whoever fills in the first or is too quick gets a friendly answer, but nothing is kept.
// { op: 'daily', key }
//   Called once a day by a CRON trigger of the function. Emails new messages, errors in the function, and
//   an app that doesn't answer (SITES: addresses with commas between). Nothing to say: no email.
//   Messages and counts older than a year are deleted.
//
// Switched on by the settings DAILY_KEY (secret, any long random text, also in the trigger), MAIL_TO, and those for
// sending email: TEM_SECRET_KEY (secret, an API key that may send email), TEM_PROJECT_ID and MAIL_FROM
// (an address on a domain verified in Transactional Email).

import { randomBytes } from 'node:crypto';
import { EMAIL_SETTINGS, day, env, isEmail, isKey, sendEmail, setting, text, tooMany } from './shared.js';

export const DAILY_SETTINGS = ['DAILY_KEY', 'MAIL_TO', ...EMAIL_SETTINGS];
const STATE = 'daily.json';

export async function saveFeedback(storage, request, sender) {
  const message = text(request.message);
  const email = text(request.email);
  if (!message || message.length > setting('MAX_MESSAGE', 5000)) return [400, { error: 'message' }];
  if (email && !isEmail(email)) return [400, { error: 'email' }];
  if (text(request.website) || !(request.ms >= 3000)) return [200, { ok: true }];
  if (tooMany('feedback', sender, 5, 60)) return [429, { error: 'slow down' }];
  const most = setting('MESSAGES_PER_DAY', 50); // in all, so that a flood can't fill the bucket
  if ((await storage.list('feedback/' + day(), { max: most })).length >= most) return [503, { error: 'full' }];
  const now = new Date().toISOString();
  await storage.put(`feedback/${now.replaceAll(':', '-')}-${randomBytes(3).toString('hex')}.json`, JSON.stringify({ at: now, message, email, about: text(request.about).slice(0, 300) }));
  return [200, { ok: true }];
}

async function siteProblem(address) {
  try {
    const answer = await fetch(address, { signal: AbortSignal.timeout(15000) });
    return answer.ok ? '' : `${address} answers with error ${answer.status}.`;
  } catch { return `${address} doesn't answer.`; }
}

export async function daily(storage, request) {
  if (!isKey(request.key, 'DAILY_KEY')) return [403, { error: 'key' }];
  for (const folder of ['feedback/', 'errors/', 'counts/']) {
    for (const name of await storage.list(folder)) if (name < folder + day(Date.now() - 365 * 864e5)) await storage.del(name);
  }
  const state = JSON.parse((await storage.get(STATE)) ?? '{}');
  const parts = [];

  const names = await storage.list('feedback/', { startAfter: state.message ?? '', max: 100 });
  const messages = await Promise.all(names.map(async (name) => JSON.parse(await storage.get(name))));
  for (const m of messages) parts.push(`${m.at.slice(0, 16).replace('T', ' ')} UTC, ${m.email ? 'from ' + m.email : 'no address'}\n${m.about}\n\n${m.message}`);

  // Only days that are over, so that each error is counted once.
  const days = (await storage.list('errors/', { startAfter: state.errors ?? '' })).filter((name) => name < `errors/${day()}`);
  for (const name of days) {
    const counts = JSON.parse(await storage.get(name));
    parts.push(`Errors on ${name.slice(7, 17)}\n${Object.entries(counts).map(([what, n]) => `${n} x ${what}`).join('\n')}`);
  }
  const sites = env('SITES').split(',').map((s) => s.trim()).filter(Boolean);
  parts.push(...(await Promise.all(sites.map(siteProblem))).filter(Boolean));

  if (!parts.length) return [200, { sent: 0 }];
  await sendEmail(env('MAIL_TO'), `Counterpunctually: ${messages.length ? `new messages (${messages.length})` : 'something needs a look'}`, parts.join('\n\n--------\n\n') + '\n');
  await storage.put(STATE, JSON.stringify({ message: names.at(-1) ?? state.message, errors: days.at(-1) ?? state.errors })); // when sending fails, they come again tomorrow
  return [200, { sent: parts.length }];
}
