// An imitation, a canon or a fugue of your own while it grows: what js/free.js does for the species.
//
// The rules are those of js/imitation.js, and what you choose before you begin is in js/open-piece.js. The screen gets both from here.
// Until the piece has "ended" the app keeps empty bars behind your last note.

import * as imitation from './imitation.js';
import { openPiece } from './open-piece.js';
import { CELLS, cellsIn, put } from './rhythm.js';
import { EMPTY, LEAST } from './free.js';

export * from './imitation.js';

// The copy in a canon needs room to come in.
export const leastOf = ({ after = 0 }) => Math.max(LEAST, Math.floor(after / CELLS) + 1 + EMPTY);
export const shortest = ({ after = 0 }) => Math.ceil(after / CELLS) + 2;
export const barsFor = (ex, count) => Math.max(leastOf(ex), count + EMPTY);

// data: { kind, final, bars, ended }, for a canon with { leads, after, at }, and with what the screen wants to know beside it.
export const makeExercise = ({ bars, ...data }) => ({ ...imitation.makeExercise(openPiece({ ...data, lead: data.leads, bars: bars ?? leastOf(data) })), chosen: data });

// Up to the last bar in which you wrote something. A copy in a canon doesn't count.
export const written = (ex, line) => ex.slots.reduce((most, s, i) => ((line[i] || s.rest) && !imitation.isGiven(ex, s) ? Math.max(most, s.bar + 1) : most), 0);

// The same notes in a piece of another length: { ex, line }. In the last bar every voice has one long note.
export function resized(ex, line, bars, ended = false) {
  const next = { ...makeExercise({ ...ex.chosen, bars, ended }), size: ex.size };
  const row = imitation.toRow(ex, line), was = cellsIn(ex.cantus.length), size = cellsIn(bars);
  const rows = ex.own.map((_, k) => {
    const part = row.slice(k * was, (k + 1) * was), cut = Array.from({ length: size }, (_, i) => part[i] ?? null);
    return size > was && part.at(-1) ? put(cut, was - 1, CELLS / 2, part.at(-1)) : cut;
  });
  const { slots, line: notes } = imitation.fromRow(next, rows.flat());
  return { ex: imitation.withPlaces(next, slots), line: notes };
}
// How long a stored row of this length is in bars, or null.
export const barsOf = (ex, length) => { const bars = (length / ex.own.length - 1) / CELLS + 1; return Number.isInteger(bars) && bars > 1 ? bars : null; };
