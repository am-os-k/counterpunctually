// Syncing: a mailbox that numbers and keeps packages, and never looks inside.
//
// The app encrypts its packages (js/sync.js), so this couldn't read them if it wanted to. It knows the id (made
// from someone's code), the order, and the format number, which only says how new the app was. That is why
// changes in the app don't need a change here.
//
//   progress/<id>.json = { v: 1, epoch, seq, base, packages: [{ n, format, data }] }, or { gone: true }
//     epoch     a random name for this copy. A device that knows another one sends and gets everything.
//     seq       the number of the last package
//     base      { upTo, format, data }: one full copy that replaces the packages up to there, or null
//
//   { op: 'sync', id, epoch, have, format, add, base }
//       have: the last package this device has    add: a new package, if there is something new
//       base: { upTo, data }, a full copy. Only taken from an app at least as new as all that it replaces.
//     -> { epoch, seq, base, packages, compact }: what the device didn't have yet.
//        compact: true asks for a full copy, because there are many packages
//     404 nothing here yet and nothing sent, 410 the code was ended, 413 too much
//   { op: 'end', id } -> { ok: true }: removes everything. The code never works again.

import { randomBytes } from 'node:crypto';
import { setting, inTurn, tooMany } from './shared.js';

const isData = (x) => typeof x === 'string' && /^[A-Za-z0-9+/]+=*$/.test(x);
const whole = (x) => (Number.isInteger(x) && x > 0 ? x : 0);

const keyOf = (id) => `progress/${id}.json`;
export const isEnded = async (storage, id) => Boolean(JSON.parse((await storage.get(keyOf(id))) ?? '{}').gone);

export function mailbox(storage, request, sender) {
  const { op, id } = request;
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) return [400, { error: 'id' }];
  if (tooMany('id', id, setting('SYNCS_PER_10_MIN', 200), 10) || tooMany('from', sender, 5 * setting('SYNCS_PER_10_MIN', 200), 10)) return [429, { error: 'slow down' }];
  const key = keyOf(id);
  return inTurn(key, async () => {
    const text = await storage.get(key);
    const kept = text ? JSON.parse(text) : null;
    if (op === 'end') {
      if (kept && !kept.gone) await storage.put(key, JSON.stringify({ gone: true }));
      return [200, { ok: true }];
    }
    if (kept?.gone) return [410, { error: 'gone' }];
    return sync(storage, key, kept, request, sender);
  });
}

async function sync(storage, key, kept, request, sender) {
  const { add, base } = request;
  const format = whole(request.format);
  if (add !== undefined && !isData(add)) return [400, { error: 'data' }];
  if (!kept && add === undefined) return [404, { error: 'none' }];
  if (!kept && tooMany('new', sender, setting('NEW_CODES_PER_HOUR', 20), 60)) return [429, { error: 'slow down' }];

  const box = kept ?? { v: 1, epoch: randomBytes(8).toString('hex'), seq: 0, base: null, packages: [] };
  const known = request.epoch === box.epoch;
  const have = known ? Math.min(whole(request.have), box.seq) : 0;
  const newest = (upTo) => Math.max(box.base?.format ?? 0, ...box.packages.filter((p) => p.n <= upTo).map((p) => p.format));
  let mine = 0;
  if (add !== undefined) {
    mine = ++box.seq;
    box.packages.push({ n: mine, format, data: add });
  }
  const upTo = whole(base?.upTo);
  const replaces = known && isData(base?.data) && upTo <= have && upTo > (box.base?.upTo ?? 0) && format >= newest(upTo);
  if (replaces) {
    box.base = { upTo, format, data: base.data };
    box.packages = box.packages.filter((p) => p.n > upTo);
  }
  if (mine || replaces) {
    const text = JSON.stringify(box);
    if (text.length > setting('MAX_COPY', 5e6)) return [413, { error: 'too big' }];
    await storage.put(key, text);
  }
  const size = box.packages.reduce((sum, p) => sum + p.data.length, 0);
  return [200, {
    epoch: box.epoch,
    seq: box.seq,
    base: box.base && have < box.base.upTo ? { format: box.base.format, data: box.base.data } : null,
    packages: box.packages.filter((p) => p.n > have && p.n !== mine),
    compact: format >= newest(box.seq) && box.packages.length > 1 && (box.packages.length > setting('COMPACT_COUNT', 30) || size > setting('COMPACT_SIZE', 4e5)),
  }];
}
