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
import * as quartet from './quartet.js';
import * as quartet2 from './quartet2.js';
import * as imitation from './imitation.js';
import * as melody from './melody.js';
import { rangeAround } from './melody.js';
import { slotsFrom } from './rhythm.js';

// data: { id, changes, choices } and the correct line it starts from, either
// "from" (an exercise by Fux) or "notes" (one of his melodies).
// In fifth species a changed "rhythm" comes with the whole "line". "better" is a correct line where Fux's own has the fault.
// With three or four voices the changes say which one: { "middle 3": "C4" }, and "middle 3b", "middle 3c" for the notes after the first one in that bar.
// In fifth species "middle 3b" is the second note of that bar, and where the rhythm changes too, "florid" has that whole voice:
// { rhythm, notes }.
// In imitation "voices" has a voice as it is with the mistakes, in place of the one in the piece "from".
// "right" is a whole short exercise of its own.
// "counts" lists remarks that count as mistakes in this drill.
// "list" has the mistakes that an old teacher counts himself in his faulty "line", where "right" has his better one:
// { reason, bars, notes }, both counted from 1. "notes" are the ones that make the mistake. "struck" lists the notes that are
// played again where they would be held. His rules aren't quite ours, so what he does in his better line is never a mistake here.
export function makeDrill(data, exercises) {
  const source = data.right ?? exercises.find((e) => e.id === data.from);
  if (source?.imitation) return imitationDrill(data, source);
  const rules = source?.voices ? [...('fourth' in source.voices ? [quartet, quartet2] : [trio, trio2]), trio3, trio4, trio5][(source.trio ?? 1) - 1] : data.species === 5 ? florid : data.species >= 2 ? shorter : species1;
  const { check, make } = data.notes
    ? { check: melody.check, make: melody.makeMelody }
    : { check: rules.check, make: source?.voices ? trio.makeExercise : rules.makeExercise };
  const ex = make(data.notes ? { id: data.id, notes: data.notes } : { ...source, ...data.better, id: data.id });
  const placeIn = ({ voice, bar, at, length }, i) => (ex.trio === 5 ? i - ex.slots.findIndex((s) => s.voice === voice && s.bar === bar) : at / length);
  const nameOf = (i) => (ex.trio ? `${ex.names[ex.slots[i].voice]} ${ex.slots[i].bar + 1}${['', 'b', 'c', 'd', 'e', 'f'][placeIn(ex.slots[i], i)]}` : i + 1);
  let draft = data.line?.map(note) ?? ex.answer.map((n, i) => (data.changes[nameOf(i)] ? note(data.changes[nameOf(i)]) : n));
  let slots = data.rhythm ? slotsFrom(data.rhythm, data.start) : ex.slots;
  if (data.florid) {
    const before = ex.slots.filter((s) => s.voice < ex.moving).length, after = before + ex.tracks[ex.moving].length;
    draft = [...draft.slice(0, before), ...data.florid.notes.map(note), ...draft.slice(after)];
    slots = [...slots.slice(0, before), ...slotsFrom(data.florid.rhythm).map((s) => ({ ...s, voice: ex.moving })), ...slots.slice(after)];
  }
  if (data.list) return listedDrill(data, ex, draft.map((n, i) => (data.struck?.includes(i + 1) ? { ...n, again: true } : n)), slots, check);
  const mistakesIn = (line, slots = ex.slots) => {
    const { mistakes, weak } = check(ex.trio ? trio.withPlaces(ex, slots) : { ...ex, slots }, line);
    return [...mistakes, ...weak.filter((m) => data.counts?.includes(m.id))];
  };
  return { ...data, ex, draft, slots, mistakesIn, mistakes: mistakesIn(draft, slots), ...atStart() };
}

const atStart = () => ({ found: [], asking: null, wrong: [], fine: null, missed: false, shown: false });

// Both voices can be repaired, whichever of them has the mistake.
function imitationDrill(data, source) {
  const piece = { ...source, id: data.id, write: undefined, whole: true };
  const right = imitation.makeExercise(piece);
  const { answer: draft, slots, ranges } = imitation.makeExercise({ ...piece, voices: { ...source.voices, ...data.voices } });
  const ex = { ...right, ranges: Object.fromEntries(right.own.map((v) => [v, rangeAround([...right.ranges[v], ...ranges[v]].map(note))])) };
  const mistakesIn = (line, now = slots) => {
    const { mistakes, weak } = imitation.check(trio.withPlaces(ex, now), line);
    return [...mistakes, ...weak.filter((m) => data.counts?.includes(m.id))];
  };
  return { ...data, ex, draft, slots, mistakesIn, mistakes: mistakesIn(draft), ...atStart() };
}

function listedDrill(data, right, draft, slots, check) {
  // You write in the places of the faulty line. The better one can have other places.
  const ex = { ...right, slots, answerSlots: right.slots, range: rangeAround([...right.answer, ...draft]) };
  const placeOf = (i, slots) => slots?.[i] ?? { bar: i, at: 0, length: 1 };
  const all = [...draft.keys()];
  const mistakes = data.list.map(({ reason, bars, notes }, number) => ({
    id: reason, level: 'mistake', number, inBars: bars, places: notes.map((n) => n - 1), bar: notes.find((n) => bars.includes(placeOf(n - 1, slots).bar + 1)) - 1,
    bars: all.filter((i) => bars.includes(placeOf(i, slots).bar + 1)),
  }));
  // One of his mistakes is still there when none of its notes has changed.
  const nameOf = (line, slots) => (i) => { const { bar, at, length } = placeOf(i, slots); return [bar, at, length, line[i].name, line[i].again].join(); };
  const before = nameOf(draft, slots);
  const mistakesIn = (line, slotsNow = slots) => {
    const now = new Set([...line.keys()].map(nameOf(line, slotsNow)));
    const still = mistakes.filter((m) => m.places.every((i) => now.has(before(i))));
    const known = new Set(still.flatMap((m) => m.inBars));
    const others = check({ ...ex, slots: slotsNow }, line).mistakes.filter((m) => !allowed.has(m.id) && !known.has(placeOf(m.bar, slotsNow).bar + 1));
    return [...still, ...others];
  };
  const allowed = new Set(check(right, right.answer).mistakes.map((m) => m.id));
  return { ...data, ex, draft, slots, mistakesIn, mistakes, ...atStart() };
}

export const allFound = (drill) => drill.found.length === drill.mistakes.length;

// "The mistake is in this bar." A mistake between bars counts in each of them.
export function guessBar(drill, bar) {
  const { slots } = drill; // with several notes in a bar, any of them will do
  const same = (i) => (slots && i != null ? slots[i].bar === slots[bar].bar : i === bar);
  const here = (list) => list.find((m) => same(m.bar)) ?? list.find((m) => same(m.from) || m.bars?.some(same));
  const open = here(drill.mistakes.filter((m) => !drill.found.includes(m)));
  drill.wrong = [];
  drill.askedAt = bar;
  drill.asking = open ?? null;
  drill.fine = open ? null : here(drill.found) ? 'already' : bar;
  if (typeof drill.fine === 'number') drill.missed = true;
}

// "This is what is wrong with it." Returns whether that was right.
export function guessReason(drill, id) {
  // With two mistakes in one bar, either answer is right.
  const { slots, askedAt } = drill;
  const there = (m) => m.bars?.some((i) => (slots ? slots[i].bar === slots[askedAt]?.bar : i === askedAt));
  if (drill.list) drill.asking = drill.mistakes.find((m) => m.id === id && !drill.found.includes(m) && there(m)) ?? drill.asking;
  if (id !== drill.asking.id) {
    drill.wrong.push(id);
    drill.missed = true;
    return false;
  }
  drill.found.push(drill.asking);
  drill.asking = null;
  return true;
}

// "Show all mistakes": you give up looking.
export function showAll(drill) {
  drill.shown = true;
  drill.found = [...drill.mistakes];
  drill.asking = drill.fine = null;
}

// "Show me": gives away the next mistake.
export function showNext(drill) {
  drill.shown = true;
  drill.asking = drill.asking ?? drill.mistakes.find((m) => !drill.found.includes(m));
  const mistake = drill.asking;
  drill.found.push(mistake);
  drill.asking = null;
  drill.fine = null;
  return mistake;
}
