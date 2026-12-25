// The rules of third species in three voices: four quarter notes against two whole notes.
//
// The first quarter makes a chord, and from one bar into the next the rules of first species hold. The other three
// are free as long as they are consonant with both voices. A dissonance is in passing, or part of a cambiata.
// The words are in content/en/trio3.json, and some in species3.json.

import { interval } from './music.js';
import { isRaisedLeadingNote, motion } from './species1.js';
import { isSixthRaised } from './shorter.js';
import { placeOf, chordAt, chordKind, leapMarks, leadsHome, FOUR } from './trio.js';
import { barMarks, moveMarks, isAbout, isClash, LOWEST, others } from './chords.js';
import { rulesOf } from './trio-line.js';

const lastBar = (ex) => ex.cantus.length - 1;
const slotOf = (ex, k) => ex.tracks[ex.moving][k];
const placeAt = (ex, k) => ex.starts[ex.moving] + k;
const inClosingBar = (ex, k) => !ex.part && slotOf(ex, k).bar === lastBar(ex) - 1;
const isClose = (ex, k) => slotOf(ex, k).at === 0.75 && slotOf(ex, k).bar === lastBar(ex) - 1;
// Then its note has to fit the close. With four voices the others can make the close, and it may be in passing (Fux, p. 130).
const endsHere = (ex, k) => !ex.part && isClose(ex, k) && ex.names !== FOUR; // with ex.part it is only a part of a piece

// The dissonances that the moving voice makes with the other two.
function clashes(ex, chord, bar, at) {
  // At the close the leading note may be the lowest: then a diminished fifth stands above it.
  const closeFifth = bar === lastBar(ex) - 1 && at === 0.75 && ex.moving === LOWEST(ex) && leadsHome(ex, chord[ex.moving]);
  return barMarks(ex, bar, chord, at).filter((m) => isClash(m) && m.voices.includes(ex.moving) && !(closeFifth && m.interval.simple === 5 && m.interval.quality === 'd'));
}
export const isPassing = (ex, bar, chord, at) => at > 0 && bar < lastBar(ex) && clashes(ex, chord, bar, at).length > 0;
const seen = new WeakMap(); // the same chords come back many times
function clashAt(ex, k, chord) {
  if (!seen.has(chord)) seen.set(chord, clashes(ex, chord, slotOf(ex, k).bar, slotOf(ex, k).at)[0] ?? null);
  return seen.get(chord);
}

// ------------------------------------------------------------- one note

function noteMarks(ex, k, chord) {
  const { bar, at } = slotOf(ex, k);
  const first = k === 0 || at === 0;
  return barMarks(ex, bar, chord, at).filter((m) => {
    if (isAbout(m, 'Bare', 'NoThird', 'Thin')) return false; // see wholeMarks
    if (isAbout(m, 'Close')) return isClose(ex, k);
    // On the way up to the leading note of Aeolian the note before it is raised as well.
    if (m.id.startsWith('foreignNote') && inClosingBar(ex, k) && at > 0 && isSixthRaised(ex, chord[m.voices[0]])) return false;
    if (first) return true;
    if (!m.voices.includes(ex.moving)) return false; // said at the first note
    if (isClash(m)) return endsHere(ex, k) && clashes(ex, chord, bar, at).some((c) => c.id === m.id); // see turnMarks
    return !isAbout(m, 'Unison', 'Crossing', 'Apart', 'Start');
  });
}

// ----------------------------------------------- from one note to the next

function stepMarks(ex, k, from, to) {
  const v = ex.moving, { bar, at } = slotOf(ex, k), place = placeAt(ex, k);
  const marks = at === 0 ? moveMarks(ex, bar, from, to) : [];
  if (!from[v] || !to[v]) return marks;
  if (at > 0) marks.push(...leapMarks(ex, v, from[v], to[v]).map((m) => ({ bar: place, from: place - 1, places: [place, place - 1], ...m })));
  if (from[v].midi === to[v].midi && slotOf(ex, k - 1).length < 1) marks.push({ id: 'repeated2', level: 'mistake', bar: place, from: place - 1, places: [place, place - 1], voices: [v] });
  if (isSixthRaised(ex, from[v]) && !isRaisedLeadingNote(ex, to[v])) marks.push({ id: 'leadingNoteUp', level: 'mistake', bar: place, from: place - 1, places: [place, place - 1], voices: [v] });
  // Before its last note the line may still circle around the leading note.
  return marks.filter((m) => !(m.id === 'leadingNoteUp' && m.voices[0] === v && inClosingBar(ex, k) && at > 0 && isRaisedLeadingNote(ex, from[v])))
    .map((m) => (m.id === 'leadingNoteUp' && m.voices[0] === v && !isClose(ex, k - 1) && isRaisedLeadingNote(ex, from[v]) ? { ...m, level: 'weak' } : m));
}

// ------------------------------------------------------ three notes in a row

function turnMarks(ex, k, A, B, C) {
  const v = ex.moving, [a, b, c] = [A[v], B[v], C[v]];
  const into = b.step - a.step, out = c.step - b.step;
  const here = placeAt(ex, k), marks = [];
  const add = (id, level, places, more = {}) => marks.push({ id, level, bar: places[0], from: places.at(-1), places, voices: [v], ...more });
  const { at } = slotOf(ex, k), middle = slotOf(ex, k - 1);

  // The cambiata: the second of four notes steps down to a dissonance, leaps a third down to a consonance,
  // and then the line steps up again (Fux, p. 65).
  const dissonance = middle.at > 0 && !endsHere(ex, k - 1) ? clashAt(ex, k - 1, B) : null;
  if (dissonance) {
    const more = { interval: dissonance.interval, voices: dissonance.voices, from: here - 2 };
    const cambiata = into === -1 && out === -2 && !clashAt(ex, k, C);
    // Fux begins it with the second quarter. Bellermann also allows it from the fourth into the next bar (p. 163).
    if (cambiata && middle.at === 0.75) add('trio3Late', 'weak', [here - 1, here - 2, here], more);
    else if (!cambiata || middle.at === 0.5) {
      if (Math.abs(into) !== 1 || Math.abs(out) !== 1) add('trio3Leap', 'mistake', [here - 1, here - 2, here], more);
      // When the lowest voice of four runs down a scale, Fux lets two of them pass (p. 130).
      else if (at > 0 && clashAt(ex, k, C)) ex.names === FOUR && v === LOWEST(ex) && into === out ? add('quartet3Run', 'weak', [here - 1, here - 2, here], more) : add('trio3Row', 'mistake', [here - 1, here - 2, here], more);
      else if (into !== out) add('trio3Back', 'weak', [here - 1, here - 2, here], more);
    }
  }
  if ([0.25, 0.75].includes(slotOf(ex, k - 2).at) && into === -2 && out !== 1 && clashAt(ex, k - 2, A)) add('cambiataTurn', 'mistake', [here, here - 1, here - 2]);

  // The ear may still connect the third quarter with the next first one, unless a fourth or more lies between.
  if (at === 0 && Math.abs(into) < 3 && Math.abs(out) < 3) {
    for (const other of others(ex)) {
      if (!A[other] || !C[other]) continue;
      const before = interval(A[other], a), after = interval(C[other], c);
      const how = motion(A[other], C[other], a, c);
      if (after.kind === 'perfect' && before.kind === 'perfect' && before.simple === after.simple && ['similar', 'parallel'].includes(how)) add('trio3Near', 'weak', [here, here - 1, here - 2], { interval: after, voices: [other, v].sort() });
    }
  }
  return marks;
}

// If the first quarter has no third or sixth, the second or third should bring it (Fux, p. 99).
function wholeMarks(ex, line) {
  const marks = [];
  for (let bar = 1; bar < lastBar(ex) - 1; bar++) {
    const chords = [0, 0.25, 0.5].map((at) => chordAt(ex, line, bar, at));
    const places = ex.own.map((v) => placeOf(ex, v, bar));
    if (chords.every((chord) => chord.every(Boolean) && chordKind(chord) === 'bare')) marks.push({ id: ex.names === FOUR ? 'quartetBare' : 'trioBare', level: 'weak', bar: placeOf(ex, ex.moving, bar), places, voices: ex.own });
  }
  return marks;
}

export const rules = { noteMarks, stepMarks, turnMarks, wholeMarks };
export const { check, openAt, judge, search } = rulesOf(rules);
