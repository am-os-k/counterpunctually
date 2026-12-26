// Lines in which you choose the length of each note yourself, as in fifth species.
//
// Everywhere else each place of the line has a fixed length. Here a line is kept as a row of eighth notes: the grid.
// A longer note fills several cells, and a note that is held over the bar line simply goes on. Only a note that
// begins on the first or third quarter can go on like that. After a shorter one the same note is played again:
// Fux does that when a held dissonance is resolved early.
// The last bar is one whole note, so it is one cell. That row of names is also what is stored.
//
// When the same note is played again where it would otherwise be held or become longer, the second one is marked "again".
//
// A rest is written into the grid like a note without a pitch: REST. In the slots it is an empty place that says { rest: true }.
//
// For the screen the grid becomes slots, as in shorter.js: { bar, at, length } for each written or empty place.

export const CELLS = 8; // eighth notes in a bar
export const REST = { name: 'r', midi: -1 };
const LETTERS = { w: 8, d: 6, h: 4, q: 2, e: 1 }; // whole, dotted half, half, quarter, eighth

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

export function toGrid(slots, line, bars) {
  const grid = Array(cellsIn(bars)).fill(null);
  slots.forEach((slot, i) => grid.fill(line[i], cellOf(slot), Math.min(grid.length, cellOf(slot) + sizeOf(slot))));
  return grid;
}

// The notes and the empty places, in pieces that can be written down.
export function fromGrid(grid, start = CELLS / 2) {
  const slots = [], line = [];
  const last = grid.length - 1;
  const add = (cell, size) => { slots.push(slotAt(cell, size)); line.push(grid[cell]); };
  for (let from = start; from < last;) {
    const barEnd = (Math.floor(from / CELLS) + 1) * CELLS;
    let to = from + 1;
    while (to < barEnd && grid[to]?.midi === grid[from]?.midi && !(grid[to]?.again && grid[to] !== grid[to - 1])) to++;
    while (from < to) {
      const room = to - from;
      const long = grid[from]?.midi === REST.midi ? [8] : grid[from] ? [8, 6] : []; // a rest is never dotted
      const size = long.find((s) => s === room && s <= roomAt(from)) || [4, 2, 1].find((s) => s <= Math.min(room, roomAt(from)));
      add(from, size);
      from += size;
    }
  }
  add(last, CELLS);
  return { slots, line };
}

// The same two for a line that can have rests in it.
export const rowOf = (slots, line, bars) => toGrid(slots, line.map((n, i) => (slots[i].rest ? REST : n)), bars);
export function placesOf(row, start) {
  const { slots, line } = fromGrid(row, start);
  const rests = line.map((n) => n?.midi === REST.midi);
  return { slots: slots.map((s, i) => (rests[i] ? { ...s, rest: true } : s)), line: line.map((n, i) => (rests[i] ? null : n)) };
}

// When the first note of a line doesn't stand in the first place, but still in the first bar, the line rests until then.
export function comesIn(row, start = CELLS / 2) {
  const first = row.findIndex((n, cell) => cell >= start && n);
  return first > start && first < CELLS ? row.map((n, cell) => (cell >= start && cell < first ? REST : n)) : row;
}

// How long a note can be that begins here, inside its bar.
export const roomAt = (cell) => (cell % 2 ? 1 : cell % 4 ? 2 : CELLS - (cell % CELLS));

// Which pieces are only the rest of the note before them?
export function tiesOf(slots, line) {
  let goesOn = false; // can the note we are in be held?
  return slots.map((slot, i) => {
    const before = slots[i - 1];
    const same = Boolean(line[i]) && !line[i].again && line[i - 1]?.midi === line[i].midi && cellOf(before) + sizeOf(before) === cellOf(slot);
    const tied = same && goesOn;
    if (!tied) goesOn = cellOf(slot) % 4 === 0;
    return tied;
  });
}

// Writes a note (or null) of this many cells. It stays inside its bar, and what stood there gives way.
// If the same note already follows in this bar, the two would become one longer note. The length was chosen, so that
// note goes away. After a short note on a weak place it stays, because there it is played again.
export function put(grid, cell, size, n) {
  const written = [...grid];
  if (cell === grid.length - 1) return written.fill(n, cell);
  const end = cell + Math.min(size, roomAt(cell));
  const barEnd = (Math.floor(cell / CELLS) + 1) * CELLS;
  written.fill(n, cell, end);
  if (n && n !== REST && cell % 4 === 0) for (let c = end; c < barEnd && written[c]?.midi === n.midi; c++) written[c] = null;
  return written;
}
