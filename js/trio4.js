// The rules of fourth species in three voices: half notes that are held over the bar line, against two whole notes.
//
// As in two voices, a note is held over by writing the same note again after the bar line. In the first half of a
// bar it may then be a dissonance, which steps down to a consonance. The chord that counts is the one in the second
// half. The words are in content/en/trio4.json, and some in trio2.json and species4.json.

import { interval, inKey } from './music.js';
import { motion } from './species1.js';
import { placeOf, chordAt, chordKind, bassOf, barMarks, moveMarks, leapMarks, isHeld, leadsHome } from './trio.js';
import { rulesOf } from './trio-line.js';

export { isHeld };

const CLASH = ['trioFourth', 'trioDissonance', 'trioClash'];
const lastBar = (ex) => ex.cantus.length - 1;
const slotOf = (ex, k) => ex.tracks[ex.moving][k];
const placeAt = (ex, k) => ex.starts[ex.moving] + k;
const isStrong = (ex, k) => slotOf(ex, k).at === 0;
const isLast = (ex, k) => slotOf(ex, k).bar === lastBar(ex);
const isClose = (ex, k) => !isStrong(ex, k) && slotOf(ex, k).bar === lastBar(ex) - 1;
const endsHere = (ex, k) => !ex.part && isClose(ex, k); // with ex.part it is only a part of a piece

// The dissonances that the moving voice makes with the other two.
function clashes(ex, chord, bar, at) {
  // At the close the leading note may be the lowest: then a diminished fifth stands above it.
  const closeFifth = bar === lastBar(ex) - 1 && at === 0.5 && ex.moving === 2 && leadsHome(ex, chord[2]);
  return barMarks(ex, bar, chord, at).filter((m) => CLASH.includes(m.id) && m.voices.includes(ex.moving) && !(closeFifth && m.interval.simple === 5 && m.interval.quality === 'd'));
}
const seen = new WeakMap(); // the same chords come back many times
function clashesAt(ex, k, chord) {
  if (!seen.has(chord)) seen.set(chord, chord.every(Boolean) ? clashes(ex, chord, slotOf(ex, k).bar, slotOf(ex, k).at) : []);
  return seen.get(chord);
}
const clashAt = (ex, k, chord) => clashesAt(ex, k, chord)[0] ?? null;
// A fourth above the lowest voice, and nothing worse.
const onlyFourth = (ex, k, chord) => clashesAt(ex, k, chord).length > 0 && clashesAt(ex, k, chord).every((m) => m.id === 'trioFourth');

export const isPassing = (ex, bar, chord, at) => at > 0 && bar < lastBar(ex) && clashes(ex, chord, bar, at).length > 0;
// Is the note in the first half of this bar a dissonance? Then it can only be held.
export const isSuspended = (ex, bar, chord) => clashes(ex, chord, bar, 0).length > 0;
export const isFourth = (ex, bar, chord, at) => { const all = clashes(ex, chord, bar, at); return all.length > 0 && all.every((m) => m.id === 'trioFourth'); };

// ------------------------------------------------------------- one note

function noteMarks(ex, k, chord) {
  const { bar, at } = slotOf(ex, k);
  return barMarks(ex, bar, chord, at).filter((m) => {
    if (m.id === 'trioBare') return false; // see wholeMarks
    if (m.id === 'trioClose') return isClose(ex, k);
    // Whether a dissonance of the moving voice is right depends on the notes around it: see stepMarks and turnMarks.
    if (CLASH.includes(m.id) && m.voices.includes(ex.moving)) return (k === 0 || endsHere(ex, k) || isLast(ex, k)) && clashes(ex, chord, bar, at).some((c) => c.id === m.id);
    if (k === 0 || at === 0) return true;
    return m.voices.includes(ex.moving) && !['trioUnison', 'trioCrossing', 'trioApart', 'trioStart'].includes(m.id);
  });
}

// ----------------------------------------------- from one note to the next

function stepMarks(ex, k, from, to) {
  const v = ex.moving, { bar, at } = slotOf(ex, k), place = placeAt(ex, k);
  const marks = at === 0 ? moveMarks(ex, bar, from, to) : [];
  if (!from[v] || !to[v]) return marks;
  const add = (id, level, more = {}) => marks.push({ id, level, bar: place, from: place - 1, places: [place, place - 1], voices: [v], ...more });
  const same = from[v].midi === to[v].midi;
  if (at > 0 || isLast(ex, k)) {
    if (at > 0) marks.push(...leapMarks(ex, v, from[v], to[v]).map((m) => ({ bar: place, from: place - 1, places: [place, place - 1], ...m })));
    if (same && !(at === 0 && ex.part)) add('repeated2', 'mistake');
    return marks;
  }
  const clash = clashAt(ex, k, to);
  if (same) return marks; // one long note: see turnMarks
  if (clash) add('notHeld4', 'mistake', { interval: clash.interval, voices: clash.voices });
  else if (!ex.part && bar === lastBar(ex) - 1) add('trio4Close', 'mistake');
  else if (!ex.part && canHold(ex, k, from, to)) add('couldHold', 'weak');
  return marks;
}

// Would it have been right to hold the note before over into place k?
function canHold(ex, k, from, to) {
  if (![from, to].every((chord) => chord.every(Boolean)) || clashAt(ex, k - 1, from)) return false;
  const withNote = (n) => to.map((old, v) => (v === ex.moving ? n : old));
  const held = withNote(from[ex.moving]);
  if (!clashAt(ex, k, held)) return true;
  return !isSeventhBelow(ex, k, held) && !clashAt(ex, k + 1, withNote(inKey(ex.signature, from[ex.moving].step - 1)));
}

// A held seventh under another voice would step down into an octave.
const isSeventhBelow = (ex, k, chord) => clashesAt(ex, k, chord).find((m) => {
  const other = m.voices.find((x) => x !== ex.moving);
  return m.interval.simple === 7 && chord[ex.moving].midi < chord[other].midi;
});

// ------------------------------------------------------ three notes in a row

function turnMarks(ex, k, A, B, C) {
  const v = ex.moving, [a, b, c] = [A[v], B[v], C[v]];
  const into = b.step - a.step, out = c.step - b.step;
  const here = placeAt(ex, k), marks = [];
  const add = (id, level, places, more = {}) => marks.push({ id, level, bar: places[0], from: places.at(-1), places, voices: [v], ...more });
  const clash = clashAt(ex, k - 1, B);
  const more = clash && { interval: clash.interval, voices: clash.voices };

  // b stands in the second half of a bar, and c after the bar line.
  if (!isStrong(ex, k - 1)) {
    if (clash && !endsHere(ex, k - 1)) {
      if (b.midi === c.midi) {
        // The fourth that prepares itself: it comes by step while the lowest voice stays (Fux, p. 106; Bellermann, p. 220).
        const [low, next] = [bassOf(B), bassOf(C)];
        if (!(onlyFourth(ex, k - 1, B) && Math.abs(into) === 1 && low !== b && low.midi === next.midi)) add('unprepared4', 'mistake', [here - 1, here], { ...more, from: here - 1 });
      } else if (Math.abs(into) !== 1 || Math.abs(out) !== 1) add('trioPassLeap', 'mistake', [here - 1, here - 2, here], { ...more, from: here - 2 });
      else if (into !== out) add('trioPassBack', 'mistake', [here - 1, here - 2, here], { ...more, from: here - 2 });
    }
    // From one first half to the next, unless a fourth or more lies between.
    if (b.midi !== c.midi && Math.abs(into) < 3) {
      for (const other of [0, 1, 2]) {
        if (other === v || !A[other] || !C[other]) continue;
        const before = interval(A[other], a), after = interval(C[other], c);
        const how = motion(A[other], C[other], a, c);
        if (after.kind !== 'perfect' || before.kind !== 'perfect' || before.simple !== after.simple || !['similar', 'parallel'].includes(how)) continue;
        const saved = after.simple === 5 && Math.abs(into) === 2;
        add(saved ? 'trioThirdLeap' : 'trioBeats', saved ? 'weak' : 'mistake', [here, here - 1, here - 2], { interval: after, voices: [other, v].sort() });
      }
    }
    return marks;
  }

  // b is held over from a, and c is the second half of the bar.
  if (a.midi !== b.midi || !clash) return marks;
  const seventh = isSeventhBelow(ex, k - 1, B);
  if (seventh) add('trio4Seventh', 'mistake', [here - 1, here - 2, here], { interval: seventh.interval, voices: seventh.voices });
  else if (out !== -1 || (clashAt(ex, k, C) && !onlyFourth(ex, k, C))) add('resolution4', 'mistake', [here, here - 1, here - 2], more);
  // Without the holding over, two octaves would follow each other.
  for (const other of [0, 1, 2]) {
    if (other === v || !A[other] || !C[other]) continue;
    const before = interval(A[other], a), now = interval(B[other], b), after = interval(C[other], c);
    if (now.kind === 'dissonant' && before.simple === 1 && after.simple === 1) add('heldParallel4', 'mistake', [here, here - 1, here - 2], { interval: after, voices: [other, v].sort() });
  }
  return marks;
}

function wholeMarks(ex, line) {
  const marks = [], v = ex.moving;
  for (let bar = 1; bar < lastBar(ex) - (ex.part ? 0 : 1); bar++) {
    const [strong, weak] = [0, 0.5].map((at) => chordAt(ex, line, bar, at));
    if (![strong, weak].every((chord) => chord.every(Boolean))) continue;
    const places = ex.own.map((o) => placeOf(ex, o, bar)), at = placeOf(ex, v, bar);
    if ([strong, weak].every((chord) => chordKind(chord) === 'bare')) marks.push({ id: 'trioBare', level: 'weak', bar: at, places, voices: ex.own });
    // The note that the dissonance steps to should not be there already, except in the lowest voice (Schenker, p. 98).
    const bass = bassOf(strong), third = [0, 1, 2].find((x) => x !== v && strong[x] !== bass);
    if (!isHeld(ex, line, at)) continue;
    const doubled = [0, 1, 2].find((x) => x !== v && strong[x] !== bass && strong[x].step % 7 === weak[v].step % 7);
    if (doubled !== undefined && clashes(ex, strong, bar, 0).length) marks.push({ id: 'trio4Double', level: 'weak', bar: at, places, voices: [doubled, v].sort() });
    // The held ninth sounds empty with a fifth beside it (Bellermann, p. 216).
    if (bass !== strong[v] && interval(bass, strong[v]).simple === 2 && interval(bass, strong[third]).simple === 5) marks.push({ id: 'trio4Ninth', level: 'weak', bar: at, places, voices: ex.own });
  }
  return marks;
}

export const rules = { noteMarks, stepMarks, turnMarks, wholeMarks };
export const { check, openAt, judge, search } = rulesOf(rules);
