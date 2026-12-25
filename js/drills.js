// Spot the mistake: a finished line with mistakes in it.
// You find the bar, say what is wrong, and then repair the line.

import { note } from './music.js';
import * as species1 from './species1.js';
import * as shorter from './shorter.js';
import * as florid from './florid.js';
import * as trio from './trio.js';
import * as trio2 from './trio2.js';
import * as trio3 from './trio3.js';
import * as trio4 from './trio4.js';
import * as trio5 from './trio5.js';
import * as melody from './melody.js';
import { slotsFrom } from './rhythm.js';

// data: { id, changes, choices } and the correct line it starts from, either
// "from" (an exercise by Fux) or "notes" (one of his melodies).
// In fifth species a changed "rhythm" comes with the whole "line". "better" is a correct line where Fux's own has the fault.
// In three voices the changes say which voice: { "middle 3": "C4" }, and "middle 3b", "middle 3c" for the notes after the first one in that bar.
// In fifth species "middle 3b" is the second note of that bar, and where the rhythm changes too, "florid" has that whole voice:
// { rhythm, notes }.
// "right" is a whole short exercise of its own.
// "counts" lists remarks that count as mistakes in this drill.
export function makeDrill(data, exercises) {
  const source = data.right ?? exercises.find((e) => e.id === data.from);
  const rules = source?.voices ? [trio, trio2, trio3, trio4, trio5][(source.trio ?? 1) - 1] : data.species === 5 ? florid : data.species >= 2 ? shorter : species1;
  const { check, make } = data.notes
    ? { check: melody.check, make: melody.makeMelody }
    : { check: rules.check, make: source?.voices ? trio.makeExercise : rules.makeExercise };
  const ex = make(data.notes ? { id: data.id, notes: data.notes } : { ...source, ...data.better, id: data.id });
  const placeIn = ({ voice, bar, at, length }, i) => (ex.trio === 5 ? i - ex.slots.findIndex((s) => s.voice === voice && s.bar === bar) : at / length);
  const nameOf = (i) => (ex.trio ? `${trio.VOICES[ex.slots[i].voice]} ${ex.slots[i].bar + 1}${['', 'b', 'c', 'd', 'e', 'f'][placeIn(ex.slots[i], i)]}` : i + 1);
  let draft = data.line?.map(note) ?? ex.answer.map((n, i) => (data.changes[nameOf(i)] ? note(data.changes[nameOf(i)]) : n));
  let slots = data.rhythm ? slotsFrom(data.rhythm) : ex.slots;
  if (data.florid) {
    const before = ex.slots.filter((s) => s.voice < ex.moving).length, after = before + ex.tracks[ex.moving].length;
    draft = [...draft.slice(0, before), ...data.florid.notes.map(note), ...draft.slice(after)];
    slots = [...slots.slice(0, before), ...slotsFrom(data.florid.rhythm).map((s) => ({ ...s, voice: ex.moving })), ...slots.slice(after)];
  }
  const mistakesIn = (line, slots = ex.slots) => {
    const { mistakes, weak } = check(ex.trio ? trio.withPlaces(ex, slots) : { ...ex, slots }, line);
    return [...mistakes, ...weak.filter((m) => data.counts?.includes(m.id))];
  };
  return { ...data, ex, draft, slots, mistakesIn, mistakes: mistakesIn(draft, slots), found: [], asking: null, wrong: [], fine: null, missed: false, shown: false };
}

export const allFound = (drill) => drill.found.length === drill.mistakes.length;

// "The mistake is in this bar." A mistake between bars counts in each of them.
export function guessBar(drill, bar) {
  const { slots } = drill; // with several notes in a bar, any of them will do
  const same = (i) => (slots && i != null ? slots[i].bar === slots[bar].bar : i === bar);
  const here = (list) => list.find((m) => same(m.bar)) ?? list.find((m) => same(m.from) || m.bars?.some(same));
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
