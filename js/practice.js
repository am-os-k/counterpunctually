// Further practice: every melody of the collection, to write against in every species and with every number of voices.
//
// These exercises have no answer. An answer in this course is always one by an old teacher, and where none has come
// down to us there is only your own line and what the checker says about it.
//
// Progress is saved under the ids made here, so they never change. Neither may the voice that moves: it depends on the
// place of the melody in content/exercises/melodies.json, so new melodies come at the end of that list.

import { note, fromStep } from './music.js';
import { TWO, VOICES, FOUR } from './trio.js';
import { OPEN, namesOf } from './open-piece.js';
import { cellsIn } from './rhythm.js';

// The kinds of exercise, with the name that a page of melodies uses for them ("write") and the beginning of their ids.
export const KINDS = {
  1: { start: '' },
  2: { start: 'second-', species: 2, rest: true },
  3: { start: 'third-', species: 3 },
  4: { start: 'fourth-', species: 4, rest: true },
  5: { start: 'fifth-', species: 5 },
  swap: { start: 'swap-', species: 5, swap: 1 },
  trio: { start: 'trio-', names: VOICES },
  trio2: { start: 'trio2-', names: VOICES, trio: 2, rest: true },
  trio3: { start: 'trio3-', names: VOICES, trio: 3, rest: true },
  trio4: { start: 'trio4-', names: VOICES, trio: 4, rest: true },
  trio5: { start: 'trio5-', names: VOICES, trio: 5 },
  quartet: { start: 'quartet-', names: FOUR },
  quartet2: { start: 'quartet2-', names: FOUR, trio: 2, rest: true },
  quartet3: { start: 'quartet3-', names: FOUR, trio: 3, rest: true },
  quartet4: { start: 'quartet4-', names: FOUR, trio: 4, rest: true },
  quartet5: { start: 'quartet5-', names: FOUR, trio: 5 },
};

// Where a voice feels at home, as a key number.
const HOME = { upper: 69, middle: 62, lower: 53, first: 71, second: 65, third: 59, fourth: 51 };

const byOctaves = (notes, octaves) => (octaves ? notes.map(note).map((n) => fromStep(n.step + 7 * octaves, n.alter).name) : notes);

// The melody in the octave that suits the voice.
function forVoice(notes, voice) {
  const all = notes.map((name) => note(name).midi);
  return byOctaves(notes, Math.round((HOME[voice] - (Math.min(...all) + Math.max(...all)) / 2) / 12));
}
// A very low melody goes up an octave, so that there is room below it, and a line above it isn't deep in the bass.
const LOWEST = { above: note('G2').step, below: note('C3').step };
const forLine = (notes, position) => byOctaves(notes, Math.min(...notes.map((name) => note(name).step)) < LOWEST[position] ? 1 : 0);

const letters = (notes) => notes.map((name) => name.replace(/\d/, '')).join();
export const givenIn = (e) => (e.voices ? e.voices[e.firmus] : e.cantus);
// Does this exercise have this melody, in any octave?
export const isAgainst = ({ id, notes }, e) => (e.of ? e.of === id : letters(givenIn(e)) === letters(notes));
// "above" and "below", or the voice that the melody is in
export const placeOf = (e) => e.firmus ?? e.position;
export const placesFor = (kind) => KINDS[kind].names ?? ['above', 'below'];

// The exercises of one kind, for every melody in every place where no old teacher has an answer. "known" are his.
export function practice(kind, melodies, known) {
  const { start, names, trio } = KINDS[kind];
  return melodies.flatMap((melody, number) => placesFor(kind).flatMap((place, i) => {
    if (known.some((e) => placeOf(e) === place && isAgainst(melody, e))) return [];
    const { notes, moving = {}, id: of, ...about } = melody;
    const write = names?.filter((name) => name !== place);
    return [{ id: `${start}${of}-${place}`, of, ...about, ...lineTo(kind, notes, place, trio && (moving[`${kind}-${place}`] ?? write[((melody.turn ?? number) + i) % write.length])) }];
  }));
}
// What there is to write against this melody in this place. moving: the voice with more than one note in a bar, if there is one.
export function lineTo(kind, notes, place, moving) {
  const { start, names, ...more } = KINDS[kind];
  if (!names) return { ...more, position: place, cantus: forLine(notes, place) };
  return { ...more, firmus: place, write: names.filter((name) => name !== place), voices: { [place]: forVoice(notes, place) }, ...(moving && { moving }) };
}
// A piece without a cantus firmus: every voice is yours. From second species on "moving" has more than one note in a bar.
// An imitation, a canon and a fugue have no cantus firmus at all, and all their voices have a rhythm of their own: see js/open-piece.js.
export const isImitation = (kind) => Object.hasOwn(OPEN, kind);
export const voicesOf = (kind) => (isImitation(kind) ? namesOf(kind) : KINDS[kind].names ?? TWO);
export const speciesOf = (kind) => (isImitation(kind) ? 5 : KINDS[kind].species ?? KINDS[kind].trio ?? 1);
export const freely = (kind, { moving, leads, after, at }) => (isImitation(kind) ? { open: true, imitation: true, kind, ...(leads && { leads, after, at }) } : { open: true, names: voicesOf(kind), trio: speciesOf(kind), rest: Boolean(KINDS[kind].rest), ...(moving && { moving }) });
export const placesFreely = (kind, bars) => (isImitation(kind) ? voicesOf(kind).length * cellsIn(bars) : placesIn(kind, bars) + bars);
export const movesIn = (kind) => Boolean(KINDS[kind]?.trio);
// How many places a whole line of this kind has as it is stored: in fifth species one for each eighth note, and in more voices all of yours in a row.
export function placesIn(kind, bars) {
  const { species, trio, names, rest } = KINDS[kind], each = { 2: 2, 3: 4, 4: 2, 5: 8 }[species ?? trio];
  return (each ? each * (bars - 1) + (rest ? 0 : 1) : bars) + (names ? (names.length - 2) * bars : 0);
}
