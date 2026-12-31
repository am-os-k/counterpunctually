// How a finished piece of "Your work" is shown and played: what makeExample in js/example.js wants to know about it.

import { note } from './music.js';
import { cellOf, rhythmOf, tiesOf, withCuts, REST } from './rhythm.js';
import { makeExercise as inTwoVoices, fromRow } from './florid.js';
import { makeExercise as inMoreVoices, withPlaces } from './trio.js';
import { makeExercise as makeFree } from './free.js';
import { makeExercise as makeImitation, fromRow as fromVoices } from './free-voices.js';
import { isImitation } from './practice.js';
import { fromRow as fromRows } from './trio5.js';
import { exercisesOf } from './works.js';

const SLOTS = { 2: 'rest', 3: 4, 4: 'held' }; // the species in two voices with notes of the same length
const nameOf = (n) => n?.name ?? null;
const rowOf = (w) => withCuts(w.line.map((name) => (name === REST.name ? REST : name && note(name))), w.cuts);

// Two voices without a cantus firmus look like the others: the one in whole notes stands where the cantus firmus would.
function inTwo(w, e) {
  const ex = makeFree({ ...e, bars: w.bars, ended: true }), { slots, line } = e.trio === 5 ? fromRows(ex, rowOf(w)) : { slots: ex.slots, line: w.line.map(note) };
  const fast = Math.max(0, ex.moving), of = (voice) => slots.flatMap((slot, i) => (slot.voice === voice ? i : [])), at = of(fast);
  const two = { cantus: of(1 - fast).map((i) => nameOf(line[i])), below: fast === 1, notes: at.map((i) => nameOf(line[i])) };
  if (e.trio !== 5) return { ...two, slots: SLOTS[e.trio] };
  const places = at.map((i) => slots[i]);
  return { ...two, rhythm: rhythmOf(places), start: cellOf(places[0]), tied: tiesOf(places, at.map((i) => line[i])) };
}

export function pictureOf(w) {
  if (w.kind === 'cantus') return { notes: w.cantus };
  const e = exercisesOf(w).at(-1);
  if (isImitation(w.kind)) return imitated(w, e);
  if (w.free) return e.names.length === 2 ? inTwo(w, e) : inMore(w, e);
  if (e.voices) return inMore(w, e);
  const two = { cantus: e.cantus, below: w.position === 'below' };
  if (e.species !== 5) return { ...two, notes: w.line, slots: SLOTS[e.species] };
  const { slots, line } = fromRow(inTwoVoices(e), rowOf(w));
  return { ...two, notes: line.map(nameOf), rhythm: rhythmOf(slots), start: cellOf(slots[0]), tied: tiesOf(slots, line) };
}

function imitated(w, e) {
  const open = makeImitation({ ...e, bars: w.bars, ended: true }), { slots, line } = fromVoices(open, rowOf(w)), ex = withPlaces(open, slots);
  return { imitated: { ...ex, answer: line, voices: ex.names.map((_, v) => line.slice(ex.starts[v], ex.starts[v] + ex.tracks[v].length)) }, voices: Object.fromEntries(ex.names.map((name) => [name, ''])) };
}
function inMore(w, e) {
  const ex = w.free ? makeFree({ ...e, bars: w.bars, ended: true }) : inMoreVoices(e), { slots, line } = e.trio === 5 ? fromRows(ex, rowOf(w)) : { slots: ex.slots, line: w.line.map(note) };
  const mine = (voice) => slots.flatMap((slot, i) => (slot.voice === voice ? i : [])), at = mine(ex.moving);
  const voices = Object.fromEntries(ex.names.map((name, voice) => [name, name === e.firmus ? e.voices[name] : mine(voice).map((i) => nameOf(line[i]))]));
  if (e.trio !== 5) return { voices, trio: e.trio, moving: e.moving };
  const places = at.map((i) => slots[i]), ties = tiesOf(places, at.map((i) => line[i]));
  return { voices, trio: 5, moving: e.moving, rhythm: rhythmOf(places), start: cellOf(places[0]),
    tied: ex.names.flatMap((name, voice) => (voice === ex.moving ? ties : voices[name].map(() => false))) };
}
