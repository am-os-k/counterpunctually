// Lines in which you choose the length of each note yourself: fifth species, voices that can be swapped, imitation and fugue.
// All of them write through put() below. How that behaves is described in docs/note-entry.md.
//
// Everywhere else each place of the line has a fixed length. Here a line is kept as a row of eighth notes: the grid.
// A longer note fills several cells. The last bar is one whole note, so it is one cell. The names in that row are what is stored.
//
// The first cell of each note or rest says "on": there it begins, as you wrote it. A row without that, as it was stored before
// version 0.48.0, is cut into the usual pieces. What the row of names can't tell is stored beside it: see cutsOf.
//
// The same note again after the bar line is held over, if it began on the first or third beat. Anywhere else it is played again.
// With the tie key you can have it the other way: then the second note says "held" or "again".
//
// A rest is written into the grid like a note without a pitch: REST. In the slots it is an empty place that says { rest: true }.
//
// For the screen the grid becomes slots, as in shorter.js: { bar, at, length } for each written or empty place.

export const CELLS = 8; // eighth notes in a bar
export const REST = { name: 'r', midi: -1 };
const LETTERS = { w: 8, d: 6, h: 4, t: 3, q: 2, e: 1 }; // whole, dotted half, half, dotted quarter (three eighths), quarter, eighth
const SIZES = Object.values(LETTERS);

export const cellsIn = (bars) => (bars - 1) * CELLS + 1;
export const cellOf = (slot) => slot.bar * CELLS + slot.at * CELLS;
export const sizeOf = (slot) => slot.length * CELLS;
const slotAt = (cell, size) => ({ bar: Math.floor(cell / CELLS), at: (cell % CELLS) / CELLS, length: size / CELLS });

// All half notes: the places of a line that isn't there yet.
export const plainRhythm = (bars) => `h ${'hh '.repeat(bars - 2)}w`;

// "h hqq w" -> slots. A capital letter is a rest. The line comes in after a half rest. Spaces are only there to read it more easily.
export function slotsFrom(rhythm, start = CELLS / 2) {
  let cell = start;
  return [...rhythm.replace(/\s/g, '')].map((letter) => {
    const length = LETTERS[letter.toLowerCase()], slot = slotAt(cell, length);
    cell += length;
    return letter in LETTERS ? slot : { ...slot, rest: true };
  });
}
export const rhythmOf = (slots) => slots.map((s) => {
  const letter = Object.keys(LETTERS).find((k) => LETTERS[k] === sizeOf(s));
  return s.rest ? letter.toUpperCase() : letter;
}).join('');

const isRest = (n) => n?.midi === REST.midi;
const bare = (n) => { if (!n?.on && !n?.again && !n?.held) return n; const { on, again, held, ...plain } = n; return plain; };
const barEndAfter = (cell) => (Math.floor(cell / CELLS) + 1) * CELLS;

// A note or a rest from this cell to that one, as one piece.
function fill(grid, n, from, to) {
  grid.fill(bare(n), from, to);
  if (n) grid[from] = { ...n, on: true };
}

export function toGrid(slots, line, bars) {
  const grid = Array(cellsIn(bars)).fill(null);
  slots.forEach((slot, i) => fill(grid, line[i], cellOf(slot), Math.min(grid.length, cellOf(slot) + sizeOf(slot))));
  return grid;
}

// Does something new begin in this cell?
const beginsAt = (grid, cell) => cell % CELLS === 0 || grid[cell]?.midi !== grid[cell - 1]?.midi || Boolean(grid[cell]?.on || (grid[cell]?.again && grid[cell] !== grid[cell - 1]));

// The usual pieces for a stretch of a bar, so that you see where the beats are: from a weak beat no piece reaches over a stronger one.
const strongRoom = (cell) => (cell % 2 ? 1 : cell % 4 ? 2 : roomAt(cell));
function usual(from, to, n) {
  const sizes = [];
  for (let cell = from; cell < to; cell += sizes.at(-1)) {
    const room = Math.min(to - cell, strongRoom(cell));
    const whole = n && room === to - cell && SIZES.includes(room) && (isRest(n) || room > 4); // a note gets a dot only if it began as three quarters
    sizes.push(whole ? room : [4, 2, 1].find((size) => size <= room));
  }
  return sizes;
}
export const restSizes = (from, to) => usual(from, to, REST);

// The notes and the empty places, in pieces that can be written down. Rests that follow each other in a bar become one.
// wall: a cell where they don't, because what stands before it is given.
export function fromGrid(grid, start = CELLS / 2, wall = -1) {
  const slots = [], line = [];
  const full = grid.length % CELLS === 0; // otherwise the last bar is one whole note, in one cell
  const last = full ? grid.length : grid.length - 1;
  const add = (cell, size) => { slots.push(slotAt(cell, size)); line.push(bare(grid[cell]) === grid[cell] ? grid[cell] : (({ on, ...n }) => n)(grid[cell])); };
  for (let from = start; from < last;) {
    const barEnd = barEndAfter(from), n = grid[from];
    let to = from + 1, parts = 1;
    for (; to < barEnd && to !== wall && grid[to]?.midi === n?.midi; to++) {
      if (!beginsAt(grid, to)) continue;
      if (!isRest(n)) break;
      parts++;
    }
    for (const size of n?.on && parts === 1 && SIZES.includes(to - from) ? [to - from] : usual(from, to, n)) {
      add(from, size);
      from += size;
    }
  }
  if (!full) add(last, CELLS);
  return { slots, line };
}

// Where each piece begins, as text with a letter for each cell: "o", "a" when it is played again, "h" when it is held. That is stored
// beside the names. An older version of the app doesn't know it, and shows the line in the usual pieces.
export const cutsOf = (row) => row.map((n) => (!n?.on ? '-' : n.again ? 'a' : n.held ? 'h' : 'o')).join('');
export const withCuts = (row, cuts) => (typeof cuts !== 'string' || cuts.length !== row.length ? row
  : row.map((n, i) => (n && cuts[i] !== '-' ? { ...bare(n), on: true, ...(cuts[i] === 'a' && { again: true }), ...(cuts[i] === 'h' && { held: true }) } : n)));

// The same two for a line that can have rests in it.
export const rowOf = (slots, line, bars) => toGrid(slots, line.map((n, i) => (slots[i].rest ? REST : n)), bars);
export function placesOf(row, start, wall) {
  const { slots, line } = fromGrid(row, start, wall);
  const rests = line.map(isRest);
  return { slots: slots.map((s, i) => (rests[i] ? { ...s, rest: true } : s)), line: line.map((n, i) => (rests[i] ? null : n)) };
}

// When the first note of a line doesn't stand in the first place, but still in the first bar, the line rests until then.
export function comesIn(row, start = CELLS / 2) {
  const first = row.findIndex((n, cell) => cell >= start && n);
  return first > start && first < CELLS ? row.map((n, cell) => (cell >= start && cell < first ? REST : n)) : row;
}

// How long a note can be that begins here: until the end of its bar.
export const roomAt = (cell) => CELLS - (cell % CELLS);
// The length you chose, or when the bar has no room for that, the longest one without a dot that fits.
export const fitting = (size, cell) => (size <= roomAt(cell) ? size : [4, 2, 1].find((s) => s <= roomAt(cell)));
export const dotted = (size) => ({ 4: 6, 2: 3, 6: 4, 3: 2 }[size]); // with a dot, or without it again

// Which pieces are only the rest of the note before them?
export function tiesOf(slots, line) {
  let goesOn = false; // would the note we are in be held?
  return slots.map((slot, i) => {
    const before = slots[i - 1];
    const same = Boolean(line[i]) && line[i - 1]?.midi === line[i].midi && cellOf(before) + sizeOf(before) === cellOf(slot);
    const tied = same && (Boolean(line[i].held) || (goesOn && !line[i].again));
    if (!tied) goesOn = cellOf(slot) % 4 === 0;
    return tied;
  });
}

// How long it becomes when you write n in place i. Another pitch keeps the length of the note that is there. Anything else gets the
// length you chose, ex.size. Taking something away (null) takes away just that.
export const sizeFor = (ex, line, i, n) => (line[i] || !n ? sizeOf(ex.slots[i]) : fitting(ex.size || CELLS / 2, cellOf(ex.slots[i])));

// Writes a note, a rest or null of this many cells. It stays inside its bar, and nothing changes but what it covers.
export function put(grid, cell, size, n) {
  const written = [...grid], last = grid.length - 1;
  const end = cell === last ? last + 1 : cell + Math.min(size, roomAt(cell));
  // It ends in the middle of something longer. What is left of that stays, as in MuseScore, but when you make a note or a rest
  // shorter itself, its place becomes empty.
  if (end < last && !beginsAt(grid, end) && grid[end]) {
    let from = end - 1, to = end + 1;
    while (!beginsAt(grid, from)) from--;
    while (to < last && !beginsAt(grid, to)) to++;
    if (from === cell && (!isRest(grid[end]) || !n || isRest(n))) written.fill(null, end, to);
    else if (!isRest(grid[end])) usual(end, to, null).reduce((at, length, k) => { fill(written, { ...bare(grid[end]), ...(k && { held: true }) }, at, at + length); return at + length; }, end);
  }
  fill(written, n, cell, end);
  meet(written, cell);
  if (end <= last) meet(written, end);
  return written;
}

// Two notes meet here. Of the same pitch in the same bar they are two notes, because you wrote two.
function meet(grid, cell) {
  const [a, b] = [grid[cell - 1], grid[cell]];
  if (!b || isRest(b)) return;
  const same = a?.midi === b.midi;
  if (!same && (b.again || b.held)) grid[cell] = { ...bare(b), ...(b.on && { on: true }) };
  if (same && cell % CELLS && !b.held) grid[cell] = { ...b, on: true, again: true };
}
