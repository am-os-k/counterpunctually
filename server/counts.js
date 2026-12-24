// Anonymous counts: how often something happened on a day. No cookies, no ids, nothing about who.
//
// { op: 'count', what: [names] } -> { ok: true }
//   The app chooses the names (js/count.js), such as "beta.day" or "beta.done.fux-d-above". New lessons and whole
//   new branches of the app bring their own names, and nothing here has to change.
// { op: 'report', key, days } -> { days: { '2026-12-24': { name: number } }, messages, errors }
//   For the private page stats.html: the counts, the messages from the feedback form, and what went wrong here.
//
// Switched on by the setting COUNTS_KEY (secret, any long random text), which is also the key of that page.
// Counts are kept for good: they are small, and there is nothing personal in them.

import { addOne, day, env, isKey, setting, tooMany } from './shared.js';

export async function count(storage, { what }, sender) {
  if (!env('COUNTS_KEY')) return [404, { error: 'off' }];
  if (!Array.isArray(what) || !what.length || what.length > 200 || !what.every((name) => typeof name === 'string' && /^[a-z0-9.-]{1,80}$/.test(name))) return [400, { error: 'what' }];
  if (tooMany('count', sender, setting('COUNTS_PER_HOUR', 300), 60)) return [429, { error: 'slow down' }];
  await addOne(storage, `counts/${day()}.json`, [...new Set(what)], setting('MAX_COUNTS', 3000));
  return [200, { ok: true }];
}

export async function report(storage, request) {
  if (!isKey(request.key, 'COUNTS_KEY')) return [403, { error: 'key' }];
  const from = day(Date.now() - Math.min(3660, request.days > 0 ? request.days : 31) * 864e5);
  const read = async (folder, most) => {
    const names = (await storage.list(folder, { startAfter: folder + from, max: 5000 })).slice(-most);
    const files = [];
    for (let i = 0; i < names.length; i += 25) files.push(...await Promise.all(names.slice(i, i + 25).map(async (name) => [name.slice(folder.length, folder.length + 10), JSON.parse(await storage.get(name))])));
    return files;
  };
  const [days, messages, errors] = [await read('counts/', 3660), await read('feedback/', 200), await read('errors/', 100)];
  return [200, { days: Object.fromEntries(days), messages: messages.map(([, message]) => message).reverse(), errors: Object.fromEntries(errors) }];
}
