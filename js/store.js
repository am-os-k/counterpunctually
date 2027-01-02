// What you have done, kept in this browser. Also makes and reads backup files.
//
// Every piece is stored under 'cc.' + key, with one key for each thing that can change by itself:
//   done.<id>      true when a page or exercise is finished
//   answered.<id>  true for a question in a score that you answered yourself (js/finished.js)
//   lines.<id>     the lines you wrote for an exercise, and under "cuts" what their names alone don't tell: see cutsOf in rhythm.js
//   melody.<notes> a cantus firmus of your own that you use in the species (js/mine.js)
//   work.<id>      a melody or piece of your own, from the first note to the last (js/works.js)
//   review.<id>    how well you knew an idea in the mixed review, and review.round, the number of rounds (js/review.js)
//   last           what you opened last
//   settings       sound, speed, MIDI: these belong to the device and are not synced
// 'cc.changed' remembers when each piece was last changed. That is all it takes to combine two devices:
// of every piece, the newest wins. Something removed is kept as null, so that it doesn't come back.
//
// New features can add new keys at any time. A version that doesn't know a key keeps it and passes it on.
// FORMAT only goes up when the shape of an existing piece changes. Then add a step to UPGRADES and an
// example to tests/formats/, so that older backups, browsers and synced copies keep working.
// The main site and its beta share this storage, and every version shares synced progress. So the main site must be
// able to read what the beta saves: tests/compat.mjs checks that before they are published. A new kind of piece goes
// into tests/saved.json, and when FORMAT goes up, the main site and the beta are published with it together.

export const FORMAT = 2;
const UPGRADES = {
  // Format 1 had one list with everything that was finished.
  2: ({ passed, ...entries }) => ({
    ...entries,
    ...Object.fromEntries((Array.isArray(passed?.value) ? passed.value : []).map((id) => ['done.' + id, { value: true, changed: passed.changed }])),
  }),
};

const PREFIX = 'cc.';
const APP = 'counterpunctually';
const OWN = ['changed', 'format', 'sync', 'theme', 'count', 'stats']; // about this browser, never in a backup or on another device

const readRaw = (key) => { try { return JSON.parse(localStorage.getItem(PREFIX + key)); } catch { return undefined; } };
const read = (key, fallback) => readRaw(key) ?? fallback;
const write = (key, value) => {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; } // private window or full
};

export const store = {
  get: read,
  set: (key, value) => {
    if (JSON.stringify(read(key, null)) === JSON.stringify(value)) return;
    write(key, value);
    const changed = read('changed', {});
    // Always later than before, also when another device's clock is ahead.
    write('changed', { ...changed, [key]: Math.max(Date.now(), (changed[key] ?? 0) + 1) });
    globalThis.dispatchEvent?.(new CustomEvent('cc-changed', { detail: { key, value } })); // js/sync.js and js/count.js listen
  },
  remove: (key) => store.set(key, null),
};

// ------------------------------------------------------- one or two sets of work

const isObject = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const isId = (x) => typeof x === 'string' && /^[a-z0-9-]{1,60}$/.test(x);
const isNote = (x) => x === null || (typeof x === 'string' && /^([A-G][#b]?-?\d|r)$/.test(x)); // r is a rest
const isCuts = (x) => isObject(x) && Object.entries(x).every(([mode, text]) => isId(mode) && typeof text === 'string' && /^[-oah]{0,999}$/.test(text));
// A melody of your own, by its notes. It becomes part of the ids of its exercises, so it can't be longer than this.
export const isMelody = (x) => /^([a-g]b?\d){3,}$/.test(x) && x.length <= 39;
const isLine = (x) => Array.isArray(x) && x.length < 1000 && x.every(isNote);

// Of the pieces that this version uses, only what it could have written itself gets in: the value, or
// undefined to leave it out. Pieces from a newer version are kept as they are.
function clean(key, value) {
  if (OWN.includes(key) || !/^[a-z][\w.-]{0,99}$/i.test(key)) return undefined;
  if (value === null) return null;
  const [kind, id] = key.split('.');
  if (kind === 'done') return isId(id) && value === true ? true : undefined;
  if (kind === 'answered') return isId(id) && value === true ? true : undefined;
  if (kind === 'melody') return isMelody(id) && value === true ? true : undefined;
  if (kind === 'work') return isId(id) && isObject(value) ? value : undefined; // works.js looks at the rest
  if (kind === 'review') {
    if (id === 'round') return Number.isInteger(value) && value > 0 ? value : undefined;
    return isObject(value) && Number.isInteger(value.level) && Number.isInteger(value.due) ? { level: value.level, due: value.due } : undefined;
  }
  if (kind === 'last') return isId(value) ? value : undefined;
  if (kind === 'settings') return isObject(value) ? value : undefined;
  if (kind === 'lines') {
    return isId(id) && isObject(value) ? Object.fromEntries(Object.entries(value).filter(([mode, line]) => (mode === 'cuts' ? isCuts(line) : isId(mode) && isLine(line)))) : undefined;
  }
  return value;
}

function cleanAll(entries) {
  const good = {};
  const soon = Date.now() + 864e5; // a clock can be a little ahead, but not more
  for (const [key, entry] of Object.entries(entries)) {
    const value = clean(key, entry?.value);
    const changed = Number(entry?.changed);
    if (value !== undefined) good[key] = { value, changed: changed > 0 && changed < soon ? changed : 0 };
  }
  return good;
}

// entries: { key: { value, changed } }. The order doesn't matter: every device gets the same result.
export function combine(mine, other) {
  const all = { ...mine };
  for (const [key, entry] of Object.entries(other)) if (!mine[key] || isNewer(entry, mine[key])) all[key] = entry;
  return all;
}

export function isNewer(a, b) {
  if (a.changed !== b.changed) return a.changed > b.changed;
  // No newest: pick the same one everywhere. The fuller one, because an older version of the app leaves out what it doesn't know.
  const [one, two] = [a, b].map((entry) => JSON.stringify(entry.value));
  return one.length !== two.length ? one.length > two.length : one > two;
}

export function makeBackup(entries, version, date = new Date()) {
  return { app: APP, format: FORMAT, version, saved: date.toISOString(), entries };
}

// Text of a backup file -> entries. Throws 'wrong' or 'newer' when it can't be used.
export function readBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw new Error('wrong'); }
  if (!isObject(file) || file.app !== APP || !Number.isInteger(file.format) || file.format < 1 || !isObject(file.entries)) throw new Error('wrong');
  if (file.format > FORMAT) throw new Error('newer');
  return cleanAll(upgrade(file.entries, file.format));
}

function upgrade(entries, from) {
  for (let format = from + 1; format <= FORMAT; format++) entries = UPGRADES[format](entries);
  return entries;
}

// ---------------------------------------------------------------- this browser

function storedEntries() {
  const changed = read('changed', {});
  const keys = Object.keys(localStorage).filter((name) => name.startsWith(PREFIX)).map((name) => name.slice(PREFIX.length));
  return Object.fromEntries(keys.filter((key) => !OWN.includes(key)).map((key) => [key, { value: readRaw(key), changed: changed[key] ?? 0 }]));
}

export const allEntries = () => cleanAll(storedEntries());

// Adds other work to what is here. Returns the keys that changed, or null when the browser would not store it.
export function restore(entries) {
  const mine = allEntries();
  const all = combine(mine, entries);
  const news = Object.keys(all).filter((key) => all[key] !== mine[key]);
  const stored = news.map((key) => write(key, all[key].value));
  const times = Object.fromEntries(Object.entries(all).map(([key, { changed }]) => [key, changed]));
  return write('changed', times) && stored.every(Boolean) ? news : null;
}

// Brings what an older version stored up to date.
export function upgradeStore() {
  const from = read('format', 1); // everything before formats were counted is format 1
  if (from < FORMAT) {
    const old = storedEntries();
    const entries = upgrade(old, from);
    const stored = Object.entries(entries).map(([key, { value }]) => write(key, value));
    if (!stored.every(Boolean)) return; // full or private: try again next time
    write('changed', Object.fromEntries(Object.entries(entries).map(([key, { changed }]) => [key, changed])));
    for (const key of Object.keys(old)) if (!entries[key]) localStorage.removeItem(PREFIX + key);
  }
  if (read('format') !== FORMAT && from <= FORMAT) write('format', FORMAT);
}
if (typeof localStorage !== 'undefined') upgradeStore();
