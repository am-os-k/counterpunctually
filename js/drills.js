// Spot the mistake: a finished line with mistakes in it.
// You find the bar, say what is wrong, and then repair the line.

import { note, interval } from './music.js';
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
import * as harmony from './harmony.js';
import * as melody from './melody.js';
import { rangeAround } from './melody.js';
import { slotsFrom } from './rhythm.js';
import { touches, trueReasons, nearMiss } from './reasons.js';

// data: { id, changes, choices } and the correct line it starts from, either
// "from" (an exercise by Fux) or "notes" (one of his melodies).
// In fifth species a changed "rhythm" comes with the whole "line". "better" is a correct line where Fux's own has the fault.
// With three or four voices the changes say which one: { "middle 3": "C4" }, and "middle 3b", "middle 3c" for the notes after the first one in that bar.
// In fifth species "middle 3b" is the second note of that bar, and where the rhythm changes too, "florid" has that whole voice:
// { rhythm, notes }.
// In imitation "voices" has a voice as it is with the mistakes, in place of the one in the piece "from".
// In a chorale the names say which note of the voice: "third 5" is the fifth note of that voice.
// "right" is a whole short exercise of its own.
// A "right" line by an old teacher may break a rule of ours that he let pass. What it breaks, in the same place, is no
// mistake here.
// "counts" lists remarks that count as mistakes in this drill.
// "list" has the mistakes that an old teacher counts himself in his faulty "line", where "right" has his better one:
// { reason, bars, notes }, both counted from 1. "notes" are the ones that make the mistake. "struck" lists the notes that are
// played again where they would be held. His rules aren't quite ours, so what he does in his better line is never a mistake here.
export function makeDrill(data, exercises) {
  const source = data.right ?? exercises.find((e) => e.id === data.from);
  if (source?.imitation) return imitationDrill(data, source);
  if (source?.figures) return choraleDrill(data, source);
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
  const allMarks = (line, slots) => check(ex.trio ? trio.withPlaces(ex, slots) : { ...ex, slots }, line);
  const where = (m, slots) => `${m.id} ${m.bar === null ? '' : slots?.[m.bar]?.bar ?? m.bar}`;
  const passed = new Set(data.right ? allMarks(ex.answer, ex.slots).mistakes.map((m) => where(m, ex.slots)) : []);
  const claims = claimed(data.claims, ex, draft, nameOf);
  const mistakesIn = (line, slots = ex.slots) => {
    const { mistakes, weak } = allMarks(line, slots);
    return [...claims.filter((m) => m.places.every((i) => line[i]?.name === draft[i].name)), ...mistakes.filter((m) => !passed.has(where(m, slots))), ...weak.filter((m) => data.counts?.includes(m.id))];
  };
  const { mistakes, weak } = allMarks(draft, slots);
  const marks = [...claims, ...mistakes.filter((m) => !passed.has(where(m, slots))), ...weak];
  return { ...data, ex, draft, slots, mistakesIn, mistakes: mistakesIn(draft, slots), marks, ...atStart() };
}

// Mistakes that the old teacher found and our rules let through: { id, voices, notes }. The notes are yours, the ones that
// make it. It is gone once one of them has changed. "voices" are the two, and the last note names the bar where they arrive.
function claimed(claims = [], ex, draft, nameOf) {
  const names = [...draft.keys()].map(nameOf);
  return claims.map(({ id, voices, notes }) => {
    const places = notes.map((name) => names.indexOf(name)), bar = ex.slots[places.at(-1)].bar;
    const [upper, lower] = voices.map((name) => {
      const voice = ex.names.indexOf(name);
      return ex.own.includes(voice) ? draft[names.indexOf(`${name} ${bar + 1}`)] : ex.voices[voice][bar];
    });
    return { id, level: 'mistake', places, bars: places, from: places[0], bar: places.at(-1), voices: voices.map((v) => ex.names.indexOf(v)), interval: interval(lower, upper) };
  });
}

const atStart = () => ({ found: [], asking: null, said: [], wrong: [], near: null, also: [], fine: null, missed: false, shown: false });

// All voices can be repaired, whichever of them has the mistake. What an old teacher does in his own better version,
// in the same bar, is no mistake here either.
function imitationDrill(data, source) {
  const piece = { ...source, id: data.id, write: undefined, whole: true, ...(source.canon && { canon: { ...source.canon, loose: data.loose } }) }; // in a canon the copy is only yours when the mistake is in it
  const right = imitation.makeExercise(piece);
  const { answer: draft, slots, ranges } = imitation.makeExercise({ ...piece, voices: { ...source.voices, ...data.voices } });
  const ex = { ...right, ranges: Object.fromEntries(right.own.map((v) => [v, rangeAround([...right.ranges[v], ...ranges[v]].map(note))])) };
  const allMarks = (line, now) => imitation.check(trio.withPlaces(ex, now), line);
  const where = (m, now) => `${m.id} ${now[m.bar]?.bar}`;
  const passed = new Set(data.right ? allMarks(right.answer, right.slots).mistakes.map((m) => where(m, right.slots)) : []);
  const ours = (mistakes, now) => mistakes.filter((m) => !passed.has(where(m, now)));
  const mistakesIn = (line, now = slots) => {
    const { mistakes, weak } = allMarks(line, now);
    return [...ours(mistakes, now), ...weak.filter((m) => data.counts?.includes(m.id))];
  };
  const { mistakes, weak } = allMarks(draft, slots);
  return { ...data, ex, draft, slots, mistakesIn, mistakes: mistakesIn(draft), marks: [...ours(mistakes, slots), ...weak], ...atStart() };
}

// Bach's own version, in his rhythm, with other notes in the two middle voices, or in the ones that "write" lists.
// "only" leaves the tune and the bass by themselves.
function choraleDrill(data, source) {
  const ex = harmony.makeExercise({ ...source, id: data.id, write: data.write ?? ['second', 'third'], ...(data.only && { only: data.only }), versions: undefined, whole: true });
  const draft = ex.answer.map((n, i) => {
    const { voice } = ex.slots[i], changed = data.changes[`${ex.names[voice]} ${i - ex.starts[voice] + 1}`];
    return changed ? note(changed) : n;
  });
  const mistakesIn = (line) => {
    const { mistakes, weak } = harmony.check(ex, line);
    return [...mistakes, ...weak.filter((m) => data.counts?.includes(m.id))];
  };
  const { mistakes, weak } = harmony.check(ex, draft, true); // everything that is true
  return { ...data, ex, draft, slots: ex.slots, mistakesIn, mistakes: mistakesIn(draft), marks: [...mistakes, ...weak], ...atStart() };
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

// The exercise from the beginning, or as it is once you have repaired it: every mistake found.
// "given" when you had it shown to you.
export const restart = (drill) => Object.assign(drill, atStart());
export const asFinished = (drill, given) => Object.assign(drill, atStart(), { found: [...drill.mistakes], shown: given });

export const allFound = (drill) => !drill.asking && drill.found.length === drill.mistakes.length;

// "The mistake is in this bar." A mistake between bars counts in each of them.
export function guessBar(drill, bar) {
  const { slots } = drill; // with several notes in a bar, any of them will do
  const same = (i) => (slots && i != null ? slots[i].bar === slots[bar].bar : i === bar);
  const here = (list) => list.find((m) => same(m.bar)) ?? list.find((m) => same(m.from) || same(m.to) || m.bars?.some(same));
  const open = here(drill.mistakes.filter((m) => !drill.found.includes(m)));
  drill.wrong = [];
  drill.said = [];
  drill.near = null;
  drill.also = [];
  drill.askedAt = bar;
  drill.asking = open ?? null;
  // What you found here before still holds, so you don't have to name it again.
  const stillOpen = openHere(drill).map((m) => m.id);
  if (open) drill.said = [...new Set(drill.found.filter((m) => touches(drill, m)).map((m) => m.id))].filter((id) => !stillOpen.includes(id));
  drill.fine = open ? null : here(drill.found) ? 'already' : bar;
  if (typeof drill.fine === 'number') drill.missed = true;
}

// What is worth another look in a bar without a mistake. You may well have chosen the bar for that.
export function remarksIn(drill, bar) {
  const barOf = (i) => drill.slots?.[i]?.bar ?? i;
  const faulty = drill.mistakes.map((m) => barOf(m.bar)); // a remark that comes from a mistake would give it away
  return (drill.marks ?? []).filter((m) => m.level === 'weak' && m.id !== 'twoPeaks' && m.bar !== null && barOf(m.bar) === barOf(bar)
    && ![m.bar, m.from, ...(m.bars ?? [])].some((i) => i !== undefined && faulty.includes(barOf(i))));
}

// The reasons that are true in the bar you chose. In a line with a teacher's own list, those are his mistakes there.
function reasonsHere(drill) {
  if (!drill.list) return trueReasons(drill);
  return [...new Set(openHere(drill).map((m) => m.id))];
}
// The mistakes in this bar that you haven't found yet.
const openHere = (drill) => drill.mistakes.filter((m) => !drill.found.includes(m) && (m === drill.asking || touches(drill, m)));

// "This is what is wrong with it." Returns whether that was right.
// More than one reason can be true. Then "said" has the ones you named, and "asking" stays until you have them all.
export function guessReason(drill, id) {
  const reasons = reasonsHere(drill);
  drill.near = null;
  if (!reasons.includes(id)) {
    drill.wrong.push(id);
    drill.near = (!drill.list && nearMiss(drill, id)) || ['drillNotThat', {}];
    drill.missed = true;
    return false;
  }
  drill.said.push(id);
  const named = openHere(drill).filter((m) => m.id === id);
  if (named.length) drill.found.push(named.includes(drill.asking) ? drill.asking : named[0]);
  if (reasons.every((reason) => drill.said.includes(reason))) drill.asking = null;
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
  // The other reasons that are true in this bar are given away too.
  if (drill.asking && !drill.list) drill.also = trueReasons(drill).filter((id) => id !== drill.asking.id && !drill.said.includes(id));
  const here = drill.asking && openHere(drill)[0]; // none left if you only miss a second reason for the same mistake
  const mistake = here || drill.asking || drill.mistakes.find((m) => !drill.found.includes(m));
  if (!drill.found.includes(mistake)) drill.found.push(mistake);
  drill.asking = null;
  drill.fine = null;
  return mistake;
}
