// Your own melodies: a cantus firmus that you wrote in the first subject, to use in every species.
//
// A melody is kept under its notes, like "melody.d4f4e4d4", so the same melody is never there twice, and what you write
// against it stays with these notes when you change the exercise you wrote it in. Its exercises come from practice.js.

import { store, allEntries, isMelody } from './store.js';
import { note, fromStep } from './music.js';
import { raises } from './species1.js';
import { makeExercise, openNotes } from './shorter.js';
import { FOUR } from './trio.js';

const START = 'melody.';
const nameOf = (notes) => notes.join('').toLowerCase();
const notesIn = (name) => name.match(/[a-g]b?\d/g).map((n) => n[0].toUpperCase() + n.slice(1));

const made = (name) => {
  const notes = notesIn(name);
  // "turn" chooses the voice that moves in more voices. It is part of the exercise, so it may only depend on the notes.
  return { id: 'mine-' + name, mine: true, turn: notes.length, final: notes.at(-1)[0], notes };
};

// In the order in which you added them.
export const myMelodies = () => (typeof localStorage === 'undefined' ? [] : Object.entries(allEntries())
  .filter(([key, { value }]) => key.startsWith(START) && value)
  .sort(([, a], [, b]) => a.changed - b.changed)
  .map(([key]) => made(key.slice(START.length))));

export const canKeep = (notes) => isMelody(nameOf(notes));
export const addMelody = (notes) => store.set('melody.' + nameOf(notes), true);
export const removeMelody = ({ notes }) => store.remove(START + nameOf(notes)); // the lines against it stay, for when it comes back

// Against some endings no line can close. The old melodies don't have them, but yours can. Returns why, or null.
// These two are the only ones that a search through some thousands of melodies found: see tests/mine.test.js.
export function noClose(e) {
  const notes = (e.voices ? e.voices[e.firmus] : e.cantus).map(note);
  const before = notes.at(-3), home = notes.at(-1);
  const above = (((before.step - home.step) % 7) + 7) % 7;
  // First species in two and three voices: the raised note of the close would follow the same note without its sharp.
  if (!e.species && !e.trio && !FOUR.includes(e.firmus) && raises(e) && above === 6) return { id: 'noCloseRaised', values: { note: before, raised: fromStep(before.step, before.alter + 1) } };
  // Fourth species above: the note to hold over would begin as a fourth. Sometimes there is room to do it below the melody.
  if (e.species === 4 && e.position === 'above' && above === 4) {
    const ex = makeExercise(e);
    if (!openNotes(ex, ex.slots.map(() => null))[0].length) return { id: 'noCloseHeld', values: { note: before, home } };
  }
  return null;
}
