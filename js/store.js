// What you have done, kept in this browser. Also makes and reads backup files.
//
// Every piece is stored under 'cc.' + key: 'passed' (ids of what is done), 'last', 'settings', and
// 'lines.<exercise id>'. 'cc.changed' remembers when each piece was last changed, so that two devices
// can be combined: ticks are added up, and of everything else the newest wins.
//
// FORMAT goes up when the shape of this data changes. Add a step to UPGRADES then, so that older
// backups and browsers keep working.

export const FORMAT = 1;
const UPGRADES = {}; // { 2: (entries) => entries in format 2, ... }

const PREFIX = 'cc.';
const APP = 'counterpunctually';

const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback; } catch { return fallback; }
};
const write = (key, value) => {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; } // private window or full
};

export const store = {
  get: read,
  set: (key, value) => {
    if (JSON.stringify(read(key)) === JSON.stringify(value)) return;
    write(key, value);
    write('changed', { ...read('changed', {}), [key]: Date.now() });
  },
};

// ------------------------------------------------------- one or two sets of work

const isObject = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const isId = (x) => typeof x === 'string' && /^[a-z0-9-]{1,60}$/.test(x);
const isNote = (x) => x === null || (typeof x === 'string' && /^[A-G][#b]?-?\d$/.test(x));
const isLine = (x) => Array.isArray(x) && x.length < 1000 && x.every(isNote);

// Only what the app itself could have written gets in. The rest of a file is left out.
function clean(key, value) {
  if (key === 'passed') return Array.isArray(value) ? value.filter(isId) : null;
  if (key === 'last') return isId(value) ? value : null;
  if (key === 'settings') return isObject(value) ? value : null;
  if (key.startsWith('lines.') && isId(key.slice(6)) && isObject(value)) {
    return Object.fromEntries(Object.entries(value).filter(([mode, line]) => isId(mode) && isLine(line)));
  }
  return null;
}

// entries: { key: { value, changed } }
export function combine(mine, other) {
  const all = { ...mine };
  for (const [key, entry] of Object.entries(other)) {
    const own = mine[key];
    if (!own) all[key] = entry;
    else if (key === 'passed') all[key] = { value: [...new Set([...own.value, ...entry.value])], changed: Math.max(own.changed, entry.changed) };
    else if (entry.changed > own.changed) all[key] = entry;
  }
  return all;
}

export function makeBackup(entries, version, date = new Date()) {
  return { app: APP, format: FORMAT, version, saved: date.toISOString(), entries };
}

// Text of a backup file -> entries. Throws 'wrong' or 'newer' when it can't be used.
export function readBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw new Error('wrong'); }
  if (!isObject(file) || file.app !== APP || !Number.isInteger(file.format) || !isObject(file.entries)) throw new Error('wrong');
  if (file.format > FORMAT) throw new Error('newer');
  let { entries } = file;
  for (let format = file.format + 1; format <= FORMAT; format++) entries = UPGRADES[format](entries);
  const good = {};
  for (const [key, entry] of Object.entries(entries)) {
    const value = clean(key, entry?.value);
    // A date in the future would win for ever.
    if (value != null) good[key] = { value, changed: Math.min(Number(entry.changed) || 0, Date.now()) };
  }
  return good;
}

// ---------------------------------------------------------------- this browser

export function allEntries() {
  const changed = read('changed', {});
  const entries = {};
  for (const name of Object.keys(localStorage)) {
    const key = name.slice(PREFIX.length);
    if (!name.startsWith(PREFIX)) continue;
    const value = clean(key, read(key));
    if (value != null) entries[key] = { value, changed: changed[key] ?? 0 };
  }
  return entries;
}

// Adds the work in a backup to what is here. Returns false when the browser would not store it.
export function restore(entries) {
  const all = combine(allEntries(), entries);
  const stored = Object.entries(all).map(([key, { value }]) => write(key, value));
  const times = Object.fromEntries(Object.entries(all).map(([key, { changed }]) => [key, changed]));
  return write('changed', times) && stored.every(Boolean);
}

// Brings what an older version stored up to date.
export function upgradeStore() {
  const from = read('format', 1); // everything before formats were counted is format 1
  if (from < FORMAT) {
    let entries = allEntries();
    for (let format = from + 1; format <= FORMAT; format++) entries = UPGRADES[format](entries);
    for (const [key, { value }] of Object.entries(entries)) write(key, value);
  }
  if (read('format') !== FORMAT && from <= FORMAT) write('format', FORMAT);
}
if (typeof localStorage !== 'undefined') upgradeStore();
