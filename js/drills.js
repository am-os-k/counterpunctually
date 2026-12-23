// Spot the mistake: a finished line with mistakes in it.
// You find the bar, say what is wrong, and then repair the line.

import { note } from './music.js';
import { makeExercise, check } from './species1.js';

// data comes from content/exercises/species1-drills.json: a line by Fux with some bars changed.
export function makeDrill(data, exercises) {
  const base = exercises.find((e) => e.id === data.from);
  const ex = makeExercise({ ...base, id: data.id });
  const draft = ex.answer.map((n, i) => (data.changes[i + 1] ? note(data.changes[i + 1]) : n));
  return { ...data, ex, draft, mistakes: check(ex, draft).mistakes, found: [], asking: null, wrong: [], fine: null, missed: false, shown: false };
}

export const allFound = (drill) => drill.found.length === drill.mistakes.length;

// "The mistake is in this bar." A mistake between two bars counts in both of them.
export function guessBar(drill, bar) {
  const here = (list) => list.find((m) => m.bar === bar) ?? list.find((m) => m.from === bar);
  const open = here(drill.mistakes.filter((m) => !drill.found.includes(m)));
  drill.wrong = [];
  drill.asking = open ?? null;
  drill.fine = open ? null : here(drill.found) ? 'already' : bar;
  if (typeof drill.fine === 'number') drill.missed = true;
}

// "This is what is wrong with it." Returns whether that was right.
export function guessReason(drill, id) {
  if (id !== drill.asking.id) {
    drill.wrong.push(id);
    drill.missed = true;
    return false;
  }
  drill.found.push(drill.asking);
  drill.asking = null;
  return true;
}

// "Show me": gives away the next mistake.
export function showNext(drill) {
  drill.shown = true;
  drill.asking = drill.asking ?? drill.mistakes.find((m) => !drill.found.includes(m));
  const mistake = drill.asking;
  guessReason(drill, mistake.id);
  drill.fine = null;
  return mistake;
}
