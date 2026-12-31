// How a finished piece of "Your work" is shown and played: what makeExample in js/example.js wants to know about it.

import { note } from './music.js';
import { cellOf, rhythmOf, tiesOf, withCuts, REST } from './rhythm.js';
import { makeExercise as inTwoVoices, fromRow } from './florid.js';
import { makeExercise as inMoreVoices } from './trio.js';
import { fromRow as fromRows } from './trio5.js';
import { exercisesOf } from './works.js';

const SLOTS = { 2: 'rest', 3: 4, 4: 'held' }; // the species in two voices with notes of the same length
const nameOf = (n) => n?.name ?? null;
const rowOf = (w) => withCuts(w.line.map((name) => (name === REST.name ? REST : name && note(name))), w.cuts);

export function pictureOf(w) {
  if (w.kind === 'cantus') return { notes: w.cantus };
  const e = exercisesOf(w)[1];
  if (e.voices) return inMore(w, e);
  const two = { cantus: e.cantus, below: w.position === 'below' };
  if (e.species !== 5) return { ...two, notes: w.line, slots: SLOTS[e.species] };
  const { slots, line } = fromRow(inTwoVoices(e), rowOf(w));
  return { ...two, notes: line.map(nameOf), rhythm: rhythmOf(slots), start: cellOf(slots[0]), tied: tiesOf(slots, line) };
}

function inMore(w, e) {
  const ex = inMoreVoices(e), { slots, line } = e.trio === 5 ? fromRows(ex, rowOf(w)) : { slots: ex.slots, line: w.line.map(note) };
  const mine = (voice) => slots.flatMap((slot, i) => (slot.voice === voice ? i : [])), at = mine(ex.moving);
  const voices = Object.fromEntries(ex.names.map((name, voice) => [name, name === e.firmus ? e.voices[name] : mine(voice).map((i) => nameOf(line[i]))]));
  if (e.trio !== 5) return { voices, trio: e.trio, moving: e.moving };
  const places = at.map((i) => slots[i]), ties = tiesOf(places, at.map((i) => line[i]));
  return { voices, trio: 5, moving: e.moving, rhythm: rhythmOf(places), start: cellOf(places[0]),
    tied: ex.names.flatMap((name, voice) => (voice === ex.moving ? ties : voices[name].map(() => false))) };
}
