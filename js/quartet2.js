// The rules of second species in four voices: one voice has two notes in a bar, the other three have one.
//
// They are the rules of second species in three voices, with the chords of quartet.js. At the close Fux gives the moving
// voice a whole note in the last bar but one when nothing else is possible (pp. 122-123).
// The words are in content/en/trio2.json and content/en/quartet2.json.

import { interval } from './music.js';
import { motion } from './species1.js';
import { placeOf, chordAt, chordKind, leapMarks, leadsHome, lastBar } from './trio.js';
import { barMarks, moveMarks, isAbout, isClash, LOWEST, others } from './chords.js';
import { rulesOf } from './trio-line.js';

const slotOf = (ex, k) => ex.tracks[ex.moving][k];
const placeAt = (ex, k) => ex.starts[ex.moving] + k;
const isEnd = (ex, k) => slotOf(ex, k + 1)?.bar === lastBar(ex); // the last note before the last bar
const inClosingBar = (ex, k) => slotOf(ex, k).bar === lastBar(ex) - 1;

// The dissonances that the moving voice makes with the other three.
function clashes(ex, chord, bar, at) {
  // At the close the leading note may be the lowest: then a diminished fifth stands above it.
  const closeFifth = bar === lastBar(ex) - 1 && at === 0.5 && ex.moving === LOWEST(ex) && leadsHome(ex, chord[ex.moving]);
  return barMarks(ex, bar, chord, at).filter((m) => isClash(m) && m.voices.includes(ex.moving) && !(closeFifth && m.interval.simple === 5 && m.interval.quality === 'd'));
}
const seen = new WeakMap(); // the same chords come back many times
function clashAt(ex, k, chord) {
  if (!seen.has(chord)) seen.set(chord, chord[ex.moving] ? clashes(ex, chord, slotOf(ex, k).bar, slotOf(ex, k).at)[0] ?? null : null);
  return seen.get(chord);
}
export const isPassing = (ex, bar, chord, at) => at > 0 && bar < lastBar(ex) && clashes(ex, chord, bar, at).length > 0;

function noteMarks(ex, k, chord) {
  const { bar, at } = slotOf(ex, k);
  return barMarks(ex, bar, chord, at).filter((m) => {
    if (isAbout(m, 'NoThird', 'Thin')) return false; // see wholeMarks
    if (isAbout(m, 'Close')) return isEnd(ex, k);
    // Whether a dissonance is right depends on the notes around it: see stepMarks and turnMarks.
    if (isClash(m) && m.voices.includes(ex.moving)) return (at === 0 ? !inClosingBar(ex, k) || isEnd(ex, k) : k === 0 || isEnd(ex, k)) && clashes(ex, chord, bar, at).some((c) => c.id === m.id);
    if (k === 0 || at === 0) return true;
    return m.voices.includes(ex.moving) && !isAbout(m, 'Unison', 'Crossing', 'Apart', 'Start');
  });
}

function stepMarks(ex, k, from, to) {
  const v = ex.moving, { bar, at } = slotOf(ex, k), place = placeAt(ex, k);
  const marks = at === 0 ? moveMarks(ex, bar, from, to) : [];
  if (!from[v] || !to[v]) return marks;
  const add = (id, more = {}) => marks.push({ id, level: 'mistake', bar: place, from: place - 1, places: [place, place - 1], voices: [v], ...more });
  const same = from[v].midi === to[v].midi;
  if (at > 0) {
    marks.push(...leapMarks(ex, v, from[v], to[v]).map((m) => ({ bar: place, from: place - 1, places: [place, place - 1], ...m })));
    if (same) add('repeated2');
    return marks;
  }
  const clash = inClosingBar(ex, k) && !isEnd(ex, k) ? clashAt(ex, k, to) : null;
  if (clash && !same) add(clash.id, { interval: clash.interval, voices: clash.voices });
  // Only the close may be held over.
  if (same && slotOf(ex, k - 1).length < 1 && (!inClosingBar(ex, k) || clashAt(ex, k - 1, from))) add('trioHeldEarly');
  return marks;
}

function turnMarks(ex, k, A, B, C) {
  const v = ex.moving, [a, b, c] = [A[v], B[v], C[v]];
  const into = b.step - a.step, out = c.step - b.step;
  const here = placeAt(ex, k), marks = [];
  const add = (id, level, places, more = {}) => marks.push({ id, level, bar: places[0], from: places.at(-1), places, voices: [v], ...more });
  if (slotOf(ex, k - 1).at === 0) {
    // b is the first note of its bar, held over from a at the close.
    if (slotOf(ex, k).at && a.midi === b.midi && clashAt(ex, k - 1, B) && (out !== -1 || clashAt(ex, k, C))) add('trioResolve', 'mistake', [here, here - 1]);
    return marks;
  }
  const clash = isEnd(ex, k - 1) ? null : clashAt(ex, k - 1, B);
  if (clash && b.midi !== c.midi) {
    const more = { interval: clash.interval, voices: clash.voices, from: here - 2 };
    if (Math.abs(into) !== 1 || Math.abs(out) !== 1) add('trioPassLeap', 'mistake', [here - 1, here - 2, here], more);
    else if (into !== out) add('trioPassBack', 'mistake', [here - 1, here - 2, here], more);
  }
  // From one strong half to the next, unless a fourth or more lies between.
  if (b.midi !== c.midi && Math.abs(into) < 3) for (const other of others(ex)) {
    if (!A[other] || !C[other]) continue;
    const before = interval(A[other], a), after = interval(C[other], c);
    if (after.kind !== 'perfect' || before.kind !== 'perfect' || before.simple !== after.simple || !['similar', 'parallel'].includes(motion(A[other], C[other], a, c))) continue;
    const saved = after.simple === 5 && Math.abs(into) === 2;
    add(saved ? 'trioThirdLeap' : 'trioBeats', saved ? 'weak' : 'mistake', [here, here - 1, here - 2], { interval: after, voices: [other, v].sort() });
  }
  return marks;
}

function wholeMarks(ex, line) {
  const marks = [];
  for (let bar = 1; bar < lastBar(ex) - 1; bar++) {
    const chords = [0, 0.5].map((at) => chordAt(ex, line, bar, at));
    if (chords.every((chord) => chord.every(Boolean) && chordKind(chord) === 'bare')) marks.push({ id: 'quartetBare', level: 'weak', bar: placeOf(ex, ex.moving, bar), places: ex.own.map((v) => placeOf(ex, v, bar)), voices: ex.own });
  }
  return marks;
}

export const rules = { noteMarks, stepMarks, turnMarks, wholeMarks };
export const { check, openAt, judge, search } = rulesOf(rules);
