// Voices that can be swapped: double counterpoint at the octave.
//
// The line is one in a free rhythm against a cantus firmus, as in florid.js. An exercise with "swap": 1 also has the same line an octave
// away, on the other side of the cantus firmus: ex.swapped is that exercise, and ex.move(n) is the note there.
// Both versions have to be good counterpoint. That is nearly the whole theory: the fifth becomes a fourth, so it has to be treated as a
// dissonance, and the octave becomes a unison. What is wrong only in the other version gets a mark of its own here.
// The words are in content/en/swap.json.

import { fromStep, note } from './music.js';
import { bestClef, rangeAround } from './melody.js';

const CELLS = 8; // eighth notes in a bar, as in rhythm.js

export function withSwap(ex) {
  const steps = (ex.above ? -7 : 7) * ex.swap;
  const move = (n) => ({ ...n, ...fromStep(n.step + steps, n.alter) });
  return { ...ex, move, swapped: { ...ex, above: !ex.above, answer: ex.answer?.map((n) => n && move(n)) ?? null, range: rangeAround(ex.range.map((name) => move(note(name)))) } };
}

// The mark that says it in terms of the swap, for what goes wrong in the other version. The other marks keep their name.
const OWN = {
  notHeld: 'swapStrong', dissonanceLeap: 'swapPass', dissonanceRow: 'swapPass', neighbour: 'swapNeighbour',
  restDissonance: 'swapPass', unprepared: 'swapPrepare', resolution: 'swapResolve', seventhBelow: 'swapSeventh',
  startAbove: 'swapStart', startBelow: 'swapStart', firstUnison: 'swapOctave', leapIntoOctave: 'swapLeap', crossing: 'swapWide', crossingClose: 'swapWide',
};
const WEAK = ['swapOctave', 'swapWide', 'swapNeighbour']; // Fux only advises here
// Nothing new: a line can only be too far away on one side, and a fifth that is wrong after the swap was a fourth on the beat before it.
const IDLE = ['farApart', 'parallelPerfect', 'hiddenPerfect', 'parallelBeats', 'parallelNear'];
const kindOf = ({ id }) => id.replace(/(Above|Below)(2?)$/, '$2');

// These teachers are a little freer here than Fux is in fifth species. Returns the mark as it counts now, or null.
function freer(m) {
  // Fux, p. 76, keeps eighth notes from the first and third quarter. Beethoven fills the second half of a bar with four of them.
  if (m.id === 'eighthsPlace' && m.bar % CELLS === CELLS / 2) return { ...m, level: 'weak' };
  // A dissonance that turns back: Albrechtsberger has it in the first bar of his model (p. 125).
  if (m.id === 'dissonanceBack') return { ...m, id: 'neighbour', level: 'weak' };
  // From the third up to the sixth by step, over an F: A B C D. Swapped, both notes in the middle are dissonant (Albrechtsberger, p. 125).
  if (m.id === 'dissonanceRow' && [4, 5].includes(m.interval.simple)) return null;
  // Kirnberger only forbids the fifth at the beginning, and Beethoven begins one of his with a sixth (p. 129).
  if (/^start/.test(m.id) && m.interval.kind === 'imperfect') return { ...m, id: 'swapBegin', level: 'weak' };
  return m;
}

// What both versions say about one note. The second one only adds what isn't wrong in the first.
// before: the notes just before this one.
export function bothWays(here, there, before) {
  const first = here.map(freer).filter(Boolean), known = new Set(first.map((m) => kindOf(m) + m.bar));
  const added = there.map(freer).filter((m) => m && !IDLE.includes(m.id) && !known.has(kindOf(m) + m.bar)).map((m) => {
    const id = OWN[m.id] ?? m.id;
    return { ...m, id, level: WEAK.includes(id) ? 'weak' : m.level };
  });
  // F sharp beside G sharp, long before the close: Beethoven, p. 129, bar 14.
  const raised = before.some((n) => n.name.startsWith('G#'));
  return [...first, ...added].map((m) => (m.id === 'foreignNoteA' && raised ? { ...m, id: 'swapSharp', level: 'weak' } : m));
}

// The three staves, as Prout and Bellermann print them: the cantus firmus in the middle, the line on its own side, and the same
// line an octave away on the other side, with the intervals in both spaces.
// own: { notes, slots, clef, low, high, room } for the line. usual: the notes that the clefs and heights go by.
// labelOf(i, n): the interval of note n in place i with the cantus, or null. wrong(i): is the swapped note wrong there?
// red(i): is the step into this place wrong?
export function swapPicture(ex, { line, slots, ties, own, usual, close = false, labelOf, wrong, red = () => false }) {
  const heights = (notes) => { const steps = notes.map((n) => n.step); return { low: Math.min(...steps), high: Math.max(...steps) }; };
  const moved = line.map((n) => n && ex.move(n)), there = usual.map(ex.move);
  const mine = { notes: line, slots, from: 0, ...own };
  const cantus = { notes: ex.cantus, clef: bestClef(ex.cantus), ...heights(ex.cantus) };
  const other = { notes: moved, slots, ties, clef: bestClef(there), ...heights([...there, ...moved.filter(Boolean)]), classes: moved.map((_, i) => (wrong(i) ? 'wrong' : 'given')) };
  if (!close) Object.assign(other, heights([...there, ...ex.swapped.range.map(note)]));
  const row = (notes, above) => ({
    slots, labels: notes.map((n, i) => n && labelOf(i, n)),
    motions: ex.cantus.map((n, bar) => {
      const i = slots.findIndex((s) => s.bar === bar && !s.at);
      if (!bar || i < 1 || !notes[i] || !notes[i - 1] || !labelOf(i, notes[i])) return null;
      const line = Math.sign(notes[i].midi - notes[i - 1].midi), given = Math.sign(n.midi - ex.cantus[bar - 1].midi);
      return { upper: above ? line : given, lower: above ? given : line, wrong: red(i) };
    }),
  });
  const rows = [row(line, ex.above), row(moved, !ex.above)];
  return ex.above ? { staves: [mine, cantus, other], rows } : { staves: [other, cantus, mine], rows: rows.reverse() };
}
