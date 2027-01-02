// Keeps your progress the same on all your devices, with a personal code (js/code.js).
//
// The device comes first: everything is saved here. The server (server/handler.js) is a mailbox. This
// device puts what is new in a package, encrypts it and sends it. The server numbers and keeps the
// packages without being able to read them. Every device collects the ones it hasn't had and combines them
// with its own work (js/store.js). Now and then the server asks a device for one full copy that replaces
// the packages so far.
//
// So everything about the meaning of the data is in the app, and new features don't need a new server.

import { FORMAT, allEntries, isNewer, makeBackup, readBackup, restore } from './store.js';
import { makeCode, openCode } from './code.js';

// The address of the function in server/. Without it, the menu leaves out sync and feedback, and nothing is counted.
export const SERVER = 'https://counterpunctuallyioe2ljnl-sync.functions.fnc.fr-par.scw.cloud';

// What this device remembers about syncing. Never part of a backup file.
//   code; at: when it last worked; problem: what went wrong since; drop: an old code that still has to be ended
//   epoch, have: which copy on the server, and the last package that was collected from it
//   sent: for every piece, the time of the version that is on the server
//   full: when everything was last sent, in case the server ever lost something
const KEY = 'cc.sync';
const MONTH = 30 * 864e5;
export const syncState = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const keep = (state) => {
  if (state) localStorage.setItem(KEY, JSON.stringify(state)); else localStorage.removeItem(KEY);
  dispatchEvent(new Event('cc-sync'));
};

class Problem extends Error {} // its message is a name from "problems" in content/en/menu.json

export async function ask(request) {
  const body = JSON.stringify(request);
  let answer;
  try {
    // keepalive lets a small package arrive even when the page is just being closed.
    answer = await fetch(SERVER, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body, keepalive: body.length < 60000 });
  } catch { throw new Problem('offline'); }
  if (answer.ok) return answer.json();
  throw new Problem({ 403: 'refused', 404: 'unknown', 410: 'gone', 413: 'big', 429: 'busy', 503: 'full' }[answer.status] ?? 'server');
}

const endCopy = async (code) => ask({ op: 'end', id: (await openCode(code)).id });

// Sound, speed and MIDI belong to a device, not to a person.
const work = () => { const { settings, ...entries } = allEntries(); return entries; };
const unsent = (state) => Object.fromEntries(Object.entries(work()).filter(([key, entry]) => entry.changed !== state.sent?.[key]));
const isEmpty = (entries) => !Object.keys(entries).length;

// Sends what is new and collects what others sent. Returns [the new state, whether something came in].
async function exchange(state, mayBeNew = true) {
  const vault = await openCode(state.code);
  const seal = (entries) => vault.seal(JSON.stringify(makeBackup(entries, String(FORMAT))));
  const next = { code: state.code, drop: state.drop, epoch: state.epoch, have: state.have ?? 0, sent: { ...state.sent }, full: state.full, mail: state.mail, at: Date.now() };
  if (!(Date.now() - next.full < MONTH)) next.sent = {};
  let news = false;
  // Usually once. Again when the server turns out to have another copy than this device thought.
  for (let round = 0; round < 3; round++) {
    const mine = mayBeNew ? unsent(next) : {};
    const add = isEmpty(mine) ? undefined : await seal(mine);
    let answer;
    try {
      answer = await ask({ op: 'sync', id: vault.id, epoch: next.epoch, have: next.have, format: FORMAT, add });
    } catch (error) {
      if (error.message !== 'unknown' || !next.epoch) throw error;
      Object.assign(next, { epoch: undefined, have: 0, sent: {} }); // the copy got lost: make it again
      continue;
    }
    mayBeNew = true;
    if (answer.epoch !== next.epoch) Object.assign(next, { epoch: answer.epoch, have: 0, sent: {} }); // a new copy: it needs everything
    for (const [key, { changed }] of Object.entries(mine)) next.sent[key] = changed;

    const packages = [...(answer.base ? [answer.base] : []), ...answer.packages];
    if (packages.some((p) => p.format > FORMAT)) { keep({ ...next, at: state.at, problem: 'newer' }); throw new Problem('newer'); }
    for (const { data } of packages) {
      let theirs;
      try { theirs = readBackup(await vault.open(data)); } catch { throw new Problem('server'); }
      const before = work();
      const changed = restore(theirs);
      if (!changed) throw new Problem('storage');
      news ||= changed.length > 0;
      for (const [key, entry] of Object.entries(theirs)) {
        if (!before[key] || !isNewer(before[key], entry)) next.sent[key] = entry.changed;
        else if (before[key].changed === entry.changed) delete next.sent[key]; // ours is the one to keep, so send it
      }
    }
    next.have = answer.seq;
    if (isEmpty(unsent(next))) {
      if (!(Date.now() - next.full < MONTH)) next.full = Date.now();
      if (answer.compact) await ask({ op: 'sync', id: vault.id, epoch: next.epoch, have: next.have, format: FORMAT, base: { upTo: next.have, data: await seal(work()) } });
      break;
    }
  }
  return [next, news];
}

// One at a time, also when the app is open in several tabs.
const inTurn = (run) => (navigator.locks ? navigator.locks.request('cc-sync', run) : run());

export const syncNow = () => inTurn(async () => {
  const state = syncState();
  if (!state) return false;
  try {
    const [next, news] = await exchange(state);
    if (next.drop) { await endCopy(next.drop); delete next.drop; }
    keep(next);
    return news;
  } catch (error) {
    keep({ ...syncState(), problem: error instanceof Problem ? error.message : 'server' });
    throw error;
  }
});

export const startSync = () => inTurn(async () => {
  const [state] = await exchange({ code: makeCode() });
  keep(state);
});

// Another device made the code, so there has to be something under it.
export const joinSync = (code) => inTurn(async () => {
  const [state, news] = await exchange({ code }, false);
  keep(state);
  return news;
});

// Whether the server can email codes. It can't until its settings are filled in.
export async function canMailCodes() {
  try { return (await (await fetch(SERVER)).json()).off_until_you_want_them.emailCode === 'on'; } catch { return false; }
}

export const mailCode = (email) => ask({ op: 'email-code', email });

// A code that came by email. There may be nothing under it yet.
export const useMailedCode = (code) => inTurn(async () => {
  try {
    const [state, news] = await exchange({ code, mail: true });
    keep(state);
    return news;
  } catch (error) { throw error.message === 'gone' ? new Problem('ended') : error; }
});

// Moves everything to another code. The old one stops working on every device.
export const changeCode = (code = makeCode()) => inTurn(async () => {
  const old = syncState();
  await exchange(old);
  const [state] = await exchange({ code });
  keep({ ...state, drop: old.code }); // if ending it fails now, the next sync does it
  await endCopy(old.code);
  keep(state);
});

export const stopHere = () => keep(null);

export const removeCopy = () => inTurn(async () => {
  await endCopy(syncState().code);
  keep(null);
});

// ------------------------------------------------------------- by itself

export function startSyncing() {
  if (!SERVER) return;
  let touched = false;
  for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => (touched = true), { capture: true, once: true });
  const quietly = async () => {
    const state = syncState();
    if (!state || state.problem === 'gone' || navigator.onLine === false) return;
    // The page shows what was here when it opened. If you haven't started on it, show the news at once.
    try { if ((await syncNow()) && !touched) location.reload(); } catch { /* the menu shows it */ }
  };
  let timer;
  addEventListener('cc-changed', () => { clearTimeout(timer); timer = setTimeout(quietly, 10000); });
  document.addEventListener('visibilitychange', () => {
    const state = syncState();
    if (!state) return;
    if (document.hidden ? !isEmpty(unsent(state)) : Date.now() - state.at > 5 * 60000) quietly();
  });
  const state = syncState();
  if (state && (!isEmpty(unsent(state)) || Date.now() - state.at > 60000)) quietly();
}
