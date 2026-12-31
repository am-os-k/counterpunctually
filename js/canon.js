// Canon in two voices: imitation (see imitation.js) in which the second voice copies everything, so it isn't written by you.
//
// You write the voice that leads, and its copy appears in the other one, after "distance" eighth notes and "steps" away on the staff.
// "canon" says what is different from that:
//   free: the bar where the copy stops and the second voice is yours too, for the close. 8.75 is the last quarter of bar 8
//   from, to: your part of the first voice, when more of it is given than its opening. "to" is the first bar after it
//   loose: the second voice doesn't follow by itself. For examples, and for mistakes in the copy
// All of it is kept in the row in which a line is stored, with the copy in it. So nothing else has to know that a voice is a copy.

import { fromStep, inKey } from './music.js';
import { CELLS, REST } from './rhythm.js';

const cellAt = (bar) => (bar - 1) * CELLS;

// first: the places in which both voices begin, first the one that leads. notes: their first notes.
export const planCanon = ({ free = Infinity, from = 1, to = Infinity, loose = false }, first, notes) => ({
  distance: first[1] - first[0], steps: notes[1].step - notes[0].step, free: cellAt(free), from: cellAt(from), to: cellAt(to), loose,
});

// The same note in the other voice. At the unison and the octave it is exact, and anywhere else it stays in the scale.
export const moved = (ex, { step, alter, on, again, held }) => ({
  ...(ex.canon.steps % 7 ? inKey(ex.signature, step + ex.canon.steps) : fromStep(step + ex.canon.steps, alter)),
  ...(on && { on }), ...(again && { again }), ...(held && { held }),
});

// The row with the copy as it follows from the first voice.
export function withCopy(ex, row) {
  if (!ex.canon || ex.canon.loose) return row;
  const next = [...row], long = row.length / 2, lead = ex.lead * long, follow = (1 - ex.lead) * long;
  for (let cell = ex.entry; cell < Math.min(long, ex.canon.free); cell++) {
    const n = row[lead + cell - ex.canon.distance];
    next[follow + cell] = !n || n.midi === REST.midi ? n : moved(ex, n);
  }
  return next;
}

// Is what stands here the copy?
export const isCopy = (ex, voice, cell) => Boolean(ex.canon) && !ex.canon.loose && voice !== ex.lead && cell < ex.canon.free;
// Is this place not for you to write in?
export const isFixed = (ex, voice, cell) => isCopy(ex, voice, cell) || (Boolean(ex.canon) && voice === ex.lead && (cell < ex.canon.from || cell >= ex.canon.to));
// Nor does it follow from anything that you write.
export const isSettled = (ex, voice, cell, isGiven) => (isCopy(ex, voice, cell) ? cell < ex.entry || isGiven(ex.lead, cell - ex.canon.distance) : isGiven(voice, cell));
