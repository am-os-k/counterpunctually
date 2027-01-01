// A composition: up to four voices that you write freely, on the page "Compose" (js/compose-page.js). Nothing here has rules.
// It is kept under "work.<id>" like the pieces of "Your work" (see js/works.js), with kind "compose":
//   { kind: 'compose', made, changed, name, signature, voices: [{ clef, line }] }    voices from the top down
// "line" is one voice as text, a word for each note, rest or empty place: "C5/4 C5/2h r/2 -/8". The number counts eighth notes.
// "a" behind it means that it is played again, "h" that it is held, where that differs from the usual (see js/rhythm.js).
// While you work on it, a voice is a grid of eighth notes, as in js/rhythm.js.

import { note, interval } from './music.js';
import { CELLS, REST, placesOf, tiesOf, cellOf, sizeOf } from './rhythm.js';
import { store, allEntries } from './store.js';

export const KIND = 'compose';
export const MOST_VOICES = 4;
export const MOST_BARS = 99;
const LEAST_BARS = 4;

// The names of the voices from the top down, by how many there are. They are keys of content/en/ui.json.
export const NAMES = { 1: ['voice'], 2: ['upper', 'lower'], 3: ['upper', 'middle', 'lower'], 4: ['first', 'second', 'third', 'fourth'] };
// The clefs that new voices get.
export const CLEFS = { 1: ['treble'], 2: ['treble', 'treble'], 3: ['treble', 'treble', 'bass'], 4: ['treble', 'treble', 'bass', 'bass'] };
export const RANGES = { treble: ['G3', 'C6'], bass: ['C2', 'E4'] };

const isRest = (n) => n?.midi === REST.midi;
export const isNote = (n) => Boolean(n) && !isRest(n);

// ------------------------------------------------------------- as text

export function encode(grid) {
  const words = [];
  for (let from = 0, to; from < lengthOf(grid); from = to) {
    const n = grid[from];
    for (to = from + 1; to % CELLS && grid[to]?.midi === n?.midi && !grid[to]?.on; to++);
    words.push(`${n ? n.name : '-'}/${to - from}${n?.again ? 'a' : ''}${n?.held ? 'h' : ''}`);
  }
  return words.join(' ');
}

const WORD = /^(-|r|[A-G](?:##|[#b])?\d)\/([1-8])([ah]?)$/;
// The cells of a text, or null when it isn't one that this version could have written.
export function decode(text) {
  if (typeof text !== 'string' || text.length > 10000) return null;
  const grid = [];
  for (const word of text.split(' ').filter(Boolean)) {
    const found = WORD.exec(word);
    if (!found) return null;
    const [, name, length, mark] = found, size = Number(length);
    if ((grid.length % CELLS) + size > CELLS) return null;
    const n = name === '-' ? null : name === 'r' ? REST : note(name);
    for (let k = 0; k < size; k++) grid.push(n && (k ? n : { ...n, on: true, ...(mark === 'a' && { again: true }), ...(mark === 'h' && { held: true }) }));
  }
  return grid.length <= MOST_BARS * CELLS ? grid : null;
}

// Up to where something is written, in cells.
const lengthOf = (grid) => { let end = grid.length; while (end && !grid[end - 1]) end--; return Math.ceil(end / CELLS) * CELLS; };
export const barsWritten = (voices) => Math.max(0, ...voices.map(({ grid }) => lengthOf(grid) / CELLS));
// There are always empty bars after the last one with something in it.
export const barsShown = (voices) => Math.min(MOST_BARS, Math.max(LEAST_BARS, barsWritten(voices) + 2));
export const resize = (grid, bars) => (grid.length >= bars * CELLS ? grid.slice(0, bars * CELLS) : [...grid, ...Array(bars * CELLS - grid.length).fill(null)]);

// ------------------------------------------------------------- as places

// A voice for the screen: { slots, line, ties, onsets }. onsets[i]: the cell where the sound of place i began, when it is a note.
export function placesIn(grid) {
  const { slots, line } = placesOf(grid, 0);
  const ties = tiesOf(slots, line), onsets = [];
  slots.forEach((slot, i) => onsets.push(ties[i] ? onsets[i - 1] : cellOf(slot)));
  return { slots, line, ties, onsets };
}

// What sounds in a voice at each cell: { n, since } or null.
export function sounding(grid) {
  const { slots, line, onsets } = placesIn(grid), cells = Array(grid.length).fill(null);
  slots.forEach((slot, i) => {
    if (line[i]) cells.fill({ n: line[i], since: onsets[i], place: i }, cellOf(slot), cellOf(slot) + sizeOf(slot));
  });
  return cells;
}

const lowestOf = (chord) => chord.filter(Boolean).reduce((low, x) => (!low || x.n.midi <= low.n.midi ? x : low), null);
// The cells where a note begins in some voice.
const starts = (heard, some) => {
  const all = new Set();
  for (const v of some) for (const x of heard[v]) if (x) all.add(x.since);
  return [...all].sort((a, b) => a - b);
};
// A number stands under the shortest note that begins there.
const slotFor = (heard, cell) => {
  const ends = heard.flatMap((cells) => { const x = cells[cell]; if (x?.since !== cell) return []; let end = cell; while (cells[end]?.since === cell) end++; return [end - cell]; });
  return { bar: Math.floor(cell / CELLS), at: (cell % CELLS) / CELLS, length: Math.min(2, ...ends) / CELLS };
};
// All voices: each one against the lowest note that sounds. A number only when one of the two notes is new.
// Returns a row for each space between the staves: { slots, labels }. The voices that aren't the lowest fill them from the top.
export function lowestRows(voices) {
  const heard = voices.map(({ grid }) => sounding(grid));
  const rows = voices.slice(1).map(() => ({ slots: [], labels: [] }));
  const before = [];
  for (const cell of starts(heard, voices.keys())) {
    const chord = heard.map((cells) => cells[cell]), lowest = lowestOf(chord);
    let row = 0;
    chord.forEach((x, v) => {
      if (x && x === lowest) return;
      const here = row++;
      const key = x && `${x.since} ${lowest.since} ${chord.indexOf(lowest)}`;
      if (x && key !== before[v]) {
        rows[here].slots.push(slotFor(heard, cell));
        rows[here].labels.push(interval(lowest.n, x.n));
      }
      before[v] = key;
    });
    if (lowest) before[chord.indexOf(lowest)] = undefined;
  }
  return rows;
}

// How two voices move from one pair of notes to the next. upper, lower: -1, 0 or 1.
export function motionOf([a, b], [c, d]) {
  const upper = Math.sign(c.midi - a.midi), lower = Math.sign(d.midi - b.midi);
  const kind = !upper && !lower ? 'stay' : !upper || !lower ? 'oblique' : upper !== lower ? 'contrary'
    : interval(a, b).number === interval(c, d).number ? 'parallel' : 'similar';
  return { upper, lower, kind };
}

// Two voices by themselves: their intervals, and their motion from each pair of notes to the next. "upper" is the one written higher.
export function pairRow(voices, [a, b]) {
  const [top, bottom] = [Math.min(a, b), Math.max(a, b)];
  const heard = voices.map(({ grid }) => sounding(grid));
  const slots = [], labels = [], motions = [];
  let before = null;
  for (const cell of starts(heard, [top, bottom])) {
    const x = heard[top][cell], y = heard[bottom][cell];
    if (!x || !y) { before = null; continue; }
    const slot = slotFor([heard[top], heard[bottom]], cell);
    if (before) motions.push({ from: slots.at(-1), to: slot, ...motionOf(before, [x.n, y.n]) });
    slots.push(slot);
    labels.push(interval(y.n, x.n));
    before = [x.n, y.n];
  }
  return { slots, labels, motions };
}

// One note against every other voice: { voice, note, interval, motion, lowest }[]. Without a note there (a rest or nothing): { voice }.
export function against(voices, v, cell) {
  const heard = voices.map(({ grid }) => sounding(grid));
  const mine = heard[v][cell];
  if (!mine) return [];
  const chord = heard.map((cells) => cells[mine.since]), lowest = lowestOf(chord);
  return chord.flatMap((x, w) => {
    if (w === v) return [];
    if (!x) return [{ voice: w }];
    const was = [heard[v][mine.since - 1]?.n, heard[w][mine.since - 1]?.n];
    return [{ voice: w, note: x.n, interval: interval(x.n, mine.n), lowest: x === lowest, motion: was[0] && was[1] ? motionOf(was, [mine.n, x.n]).kind : undefined }];
  });
}

// ------------------------------------------------------------- as a piece to hear and look at

const LETTERS = { 8: 'w', 6: 'h.', 4: 'h', 3: 'q.', 2: 'q', 1: 'e' };
// Written as js/pieces.js reads it: { first: "C5:h r:h | ...", second: ... }. Empty places are rests.
export function asWritten(voices) {
  const bars = Math.max(1, barsWritten(voices));
  return Object.fromEntries(voices.map(({ grid }, v) => {
    const { slots, line, ties } = placesIn(resize(grid, bars));
    const words = Array.from({ length: bars }, () => []);
    slots.forEach((slot, i) => words[slot.bar].push(`${line[i]?.name ?? 'r'}:${LETTERS[sizeOf(slot)]}${ties[i + 1] ? '~' : ''}`));
    return [NAMES[4][v], words.map((bar) => bar.join(' ')).join(' | ')];
  }));
}

// ------------------------------------------------------------- storage

const isVoice = (x) => Boolean(x) && Object.hasOwn(RANGES, x.clef) && decode(x.line) !== null;
const isComposition = (w) => w?.kind === KIND && Number.isInteger(w.signature) && Math.abs(w.signature) <= 3
  && Array.isArray(w.voices) && w.voices.length >= 1 && w.voices.length <= MOST_VOICES && w.voices.every(isVoice);

// All compositions that have a note, the one that changed last first.
export const compositions = () => Object.entries(allEntries())
  .filter(([key, { value }]) => key.startsWith('work.') && isComposition(value))
  .map(([key, { value }]) => ({ ...value, id: key.slice('work.'.length) }))
  .filter((w) => w.voices.some(({ line }) => /[A-G]/.test(line)))
  .sort((a, b) => (b.changed ?? b.made) - (a.changed ?? a.made));
export const compositionOf = (id) => {
  const value = allEntries()['work.' + id]?.value;
  return isComposition(value) ? { ...value, id } : undefined;
};
export const saveComposition = ({ id, ...work }) => store.set('work.' + id, work);
