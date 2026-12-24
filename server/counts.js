// Anonymous counts: how often something happened on a day. No cookies, no ids, nothing about who.
//
// { op: 'count', what }        -> { ok: true }    what: a short name that the app chooses, such as "visit" or "subject-cantus"
// { op: 'counts', key, days }  -> { days: { '2026-12-24': { visit: 12 } } }
//
// Switched on by the setting COUNTS_KEY (secret), which is also the key for reading them.

import { addOne, day, env, isKey, setting, tooMany } from './shared.js';

export async function count(storage, { what }, sender) {
  if (!env('COUNTS_KEY')) return [404, { error: 'off' }];
  if (typeof what !== 'string' || !/^[a-z0-9.-]{1,60}$/.test(what)) return [400, { error: 'what' }];
  if (tooMany('count', sender, 100, 60)) return [429, { error: 'slow down' }];
  await addOne(storage, `counts/${day()}.json`, what, setting('MAX_COUNTS', 300));
  return [200, { ok: true }];
}

export async function readCounts(storage, request) {
  if (!isKey(request.key, 'COUNTS_KEY')) return [403, { error: 'key' }];
  const from = 'counts/' + day(Date.now() - Math.min(366, request.days > 0 ? request.days : 30) * 864e5);
  const names = await storage.list('counts/', { startAfter: from });
  return [200, { days: Object.fromEntries(await Promise.all(names.map(async (name) => [name.slice(7, 17), JSON.parse(await storage.get(name))]))) }];
}
