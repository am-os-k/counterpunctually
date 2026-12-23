// Spot the mistake: a finished line with mistakes in it.
// You find the bar, say what is wrong, and then repair the line.

import { note } from './music.js';
import * as species1 from './species1.js';
import * as melody from './melody.js';

// data: { id, changes, choices } and the correct line it starts from, either
// "from" (an exercise by Fux) or "notes" (one of his melodies).
// "counts" lists remarks that count as mistakes in this drill.
export function makeDrill(data, exercises) {
  const { check, make } = data.notes
    ? { check: melody.check, make: melody.makeMelody }
    : { check: species1.check, make: species1.makeExercise };
  const ex = make(data.notes ? { id: data.id, notes: data.notes } : { ...exercises.find((e) => e.id === data.from), id: data.id });
  const draft = ex.answer.map((n, i) => (data.changes[i + 1] ? note(data.changes[i + 1]) : n));
  const mistakesIn = (line) => {
    const { mistakes, weak } = check(ex, line);
    return [...mistakes, ...weak.filter((m) => data.counts?.includes(m.id))];
  };
  return { ...data, ex, draft, mistakesIn, mistakes: mistakesIn(draft), found: [], asking: null, wrong: [], fine: null, missed: false, shown: false };
}

export const allFound = (drill) => drill.found.length === drill.mistakes.length;

// "The mistake is in this bar." A mistake between bars counts in each of them.
export function guessBar(drill, bar) {
  const here = (list) => list.find((m) => m.bar === bar) ?? list.find((m) => m.from === bar || m.bars?.includes(bar));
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
